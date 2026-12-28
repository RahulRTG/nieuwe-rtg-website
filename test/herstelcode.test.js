/* De code van de telefoon bij een wachtwoordherstel (server/routes/auth/herstelcode.js):
   nakijken en tellen in een stap. De hele weg over HTTP staat in test/herstel2fa.test.js, en
   de telling op een echte PostgreSQL in test/weigering-blijft.pg.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const klok = require('../server/lib/klok');

const hash = c => 'h:' + c;
/* De collectietransactie: een voor een, met de stand van dat moment. */
function maak(kast) {
  const namen = []; let beurt = Promise.resolve();
  const bewerkCollectie = (naam, werk) => { namen.push(naam); return beurt = beurt.then(() => werk(kast)); };
  return { kast, namen, weiger: require('../server/routes/auth/herstelcode')({ bewerkCollectie, codeHash: hash }) };
}
const poging = (extra) => ({ hash: hash('123456'), tot: klok.nu() + 60000, pogingen: 0, ...extra });

test('de goede code mag door en telt niet als fout, ook met spaties eromheen', async () => {
  const o = maak({ 7: poging() });
  assert.equal(await o.weiger(7, '123456'), null);
  assert.equal(await o.weiger(7, ' 123456 '), null);
  assert.equal(o.kast[7].pogingen, 0);
  assert.deepEqual(o.namen, ['herstel2fa', 'herstel2fa']);
});

test('een foute of ontbrekende code telt, en na vijf is de poging weg', async () => {
  const o = maak({ 7: poging(), 8: poging() });
  for (const [i, code] of ['000000', undefined, '', '111111'].entries()) {
    const nee = await o.weiger(7, code);
    assert.equal(nee.status, 403); assert.match(nee.error, /Onjuiste code/);
    assert.equal(o.kast[7].pogingen, i + 1);
  }
  const vijfde = await o.weiger(7, '222222');
  assert.equal(vijfde.status, 403); assert.match(vijfde.error, /Te veel foute codes/);
  assert.equal(7 in o.kast, false, 'de vijfde fout sluit de poging');
  const na = await o.weiger(7, '123456');
  assert.equal(na.status, 400); assert.match(na.error, /nieuwe herstel-link/, 'ook de goede code komt er niet meer door');
  assert.equal(o.kast[8].pogingen, 0, 'de poging van een ander blijft onaangeroerd');
});

test('twintig gokken tegelijk: de goede code zit er als zesde bij en komt er niet meer door', async () => {
  const o = maak({ 7: poging() });
  const uit = await Promise.all(Array.from({ length: 20 }, (_, i) => o.weiger(7, i === 5 ? '123456' : 'fout' + i)));
  assert.equal(uit.filter(u => u === null).length, 0, 'na vijf fouten hoort niemand er meer door te komen');
  assert.equal(uit.filter(u => u.status === 403).length, 5);
  assert.equal(uit.filter(u => u.status === 400).length, 15);
});

test('verlopen of onbekend is een 400; zonder telefoon is de link het bewijs', async () => {
  const o = maak({ 7: poging({ tot: klok.nu() - 1 }), 9: { zonderCode: true, tot: klok.nu() + 60000, pogingen: 0 } });
  assert.equal((await o.weiger(7, '123456')).status, 400);
  assert.equal((await o.weiger(4, '123456')).status, 400);
  assert.equal(await o.weiger(9, 'wat dan ook'), null);
  assert.equal(o.kast[9].pogingen, 0);
});
