/* EEN BON DIE OPEN BLEEF, KRIJGT ALSNOG ZIJN UITKOMST (server/kern/retail/openbonnen.js). Het antwoord van een betaling
   viel weg en de klant kwam niet terug: elke vijf minuten vraagt een ronde de betaling zelf wat er gebeurd is. De keten is
   echt, van de route tot het grootboek en de factuur (./lib/winkelkassa.js); gekeken wordt naar de database. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const winkel = require('./lib/winkelkassa');
require('../server/kern/retail/openbonnen'); require('../server/kern/pay/kas-claim'); require('../server/kern/pay/kas-bezit');

const MIN = 60000;
/* Een bon die open bleef: `geboekt` zegt of het geld al bewogen had toen het antwoord wegviel. */
async function openBon(t, { geboekt = true, wie = 'Kobalt', drager = 'code', klantKey = 'user-9' } = {}) {
  const k = await winkel(t), code = await k[drager](wie);
  if (geboekt) k.stuk.crash = true; else k.stuk.tussen = () => { throw new Error('verbinding weg'); };
  const r = await k.koop(code, { klantKey });
  k.stuk.tussen = null;
  assert.deepEqual([r.status, k.open(), k.geld().length, k.facturen()], [503, 1, geboekt ? 1 : 0, []]);
  return { k, code, id: k.bonnen()[0].id };
}

for (const drager of ['code', 'qr']) test('betaald met een ' + drager + ': de ronde sluit de bon af, met wie er betaalde en de factuur erbij', async t => {
  const { k, id } = await openBon(t, { drager });
  await k.later(11 * MIN); await k.ronde();
  const [bon] = k.bonnen();
  assert.deepEqual([bon.id, bon.betaler, bon.betaling, k.voorraad()], [id, 'Kobalt', undefined, 4]);
  assert.deepEqual([k.geld(), k.facturen()], [[['lid:Kobalt', 4000]], [[id, 40, 'Kobalt']]]);
  const voor = k.motor.commits.length; await k.ronde();   // en daarna is er niets meer te doen
  assert.deepEqual([k.motor.commits.length - voor, k.facturen().length], [0, 1]);
});

test('niets geboekt: de bon draait terug, en de klant betaalt niet alsnog', async t => {
  const { k, code, id } = await openBon(t, { geboekt: false });
  await k.later(11 * MIN); await k.ronde();
  const [tegen, bon] = k.bonnen();
  assert.deepEqual([tegen.vanBon, bon.geannuleerd.grond, k.voorraad(), k.klant()], [id, 'betaling-mislukt', 5, []]);
  assert.deepEqual([k.geld(), k.facturen(), k.bewaard('retailApart')[0].status], [[], [], 'apart']);
  assert.equal((await k.koop(code)).status, 404, 'zijn code is dan allang verlopen, en betaalt ook geen nieuwe verkoop');
  assert.deepEqual(k.geld(), []);
});

test('binnen tien minuten blijft de ronde eraf: tot dan kan de klant zelf nog terugkomen', async t => {
  const { k } = await openBon(t);
  await k.later(9 * MIN); await k.ronde();
  assert.deepEqual([k.open(), k.facturen()], [1, []]);
});

test('na een dag raakt de ronde hem niet meer aan: dan beslist een mens', async t => {
  const { k } = await openBon(t);
  await k.later(24 * 60 * MIN); await k.ronde();
  assert.equal(k.open(), 1);
});

test('weet het grootboek het zelf nog niet, dan blijft de bon open tot de volgende ronde', async t => {
  const { k } = await openBon(t);
  await k.later(11 * MIN);
  k.stuk.tussen = () => { throw new Error('verbinding weg'); };
  await k.ronde();
  assert.deepEqual([k.open(), k.voorraad(), k.facturen()], [1, 4, []]);
  k.stuk.tussen = null; k.kas.klok.t += 2 * MIN;
  await k.ronde();
  assert.deepEqual([k.open(), k.bonnen()[0].betaler, k.facturen().length], [0, 'Kobalt', 1]);
});

test('komt de klant terug terwijl de ronde bezig is, dan blijft het een betaling en een factuur', async t => {
  const { k, code } = await openBon(t);
  await k.later(11 * MIN);
  k.motor.traag = 20;
  const [, r] = await Promise.all([k.ronde(), k.koop(code)]);
  assert.ok([200, 409].includes(r.status), JSON.stringify(r.body));
  k.kas.klok.t += 2 * MIN; k.motor.traag = 0; await k.ronde();
  assert.deepEqual([k.open(), k.geld().length, k.facturen().length, k.voorraad()], [0, 1, 1, 4]);
});

test('sluit de klant de bon zelf af terwijl de ronde het uitzoekt, dan komt er geen tweede factuur', async t => {
  const { k, code } = await openBon(t);
  await k.later(11 * MIN);
  let r; k.ogen.naloop = async (a, echt) => { const u = await echt(); r = await k.koop(code); return u; };
  await k.ronde();
  assert.deepEqual([r.status, k.open(), k.geld().length, k.facturen().length, k.voorraad()], [200, 0, 1, 1, 4]);
});

test('een bon die hoger in de lijst terugkwam, houdt de andere open bonnen niet uit beeld', async t => {
  const { k, id } = await openBon(t);
  const uur = 60 * MIN, at = ms => new Date(Date.now() - ms).toISOString();
  await k.later(11 * MIN);
  await k.zet(d => { d.posSales.MODE.unshift({ id: 'terug', total: 1, items: [], at: at(30 * uur) }); });
  await k.ronde();
  assert.equal(k.bonnen().find(b => b.id === id).betaler, 'Kobalt');
});

test('gewone bonnen, en winkels zonder bonnen, laat de ronde met rust', async t => {
  const k = await winkel(t);
  await k.koop(undefined, { method: 'contant' }); await k.koop(await k.code());
  await k.later(30 * MIN);
  const voor = [k.motor.commits.length, JSON.stringify(k.bonnen())];
  await k.ronde();
  assert.deepEqual([k.motor.commits.length, JSON.stringify(k.bonnen())], voor);
});
