/* EEN BETALING DIE WEET BIJ WELKE BON ZIJ HOORT (server/kern/pay/kas-bezit.js, kas-claim.js, kasinnen.js), op de wereld
   van test/lib/kaswereld.js. De kassa zegt erbij voor welke bon een code betaalt; daarna heeft "is deze verkoop
   betaald?" altijd een antwoord. Van de route tot de factuur: winkelvloer-betaalcode.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const kaswereld = require('./lib/kaswereld');
const { LEASE_MS } = require('../server/kern/pay/kas-bezit');
require('../server/kern/pay/kas-claim'); require('../server/kern/pay/kas-boek');
const maakInnen = require('../server/kern/pay/kasinnen');

const Z = 'WINKEL', BON = 'bon-1', TWEE = { bon: 'bon-2', idem: 'bon-2' };   // twee verkopen met dezelfde code
const DELEN = [{ rek: 'budget:X', centen: 300 }, { rek: 'lid:A', centen: 400, eigen: true }];
const rij = (w, i = 0) => Object.values(w.data.payKasToegang)[i];
const geboekt = w => w.regels('kassa').length;
async function opzet(wereld) {
  const w = kaswereld(wereld), k = await w.kassa.kasCode({ codenaam: 'A', maxCenten: 5000 });
  if (wereld) w.saldi()['budget:X'] = 300;
  const int = (extra = {}) => w.kassa.kasInt({ supplierCode: Z, code: k.code, centen: 700, idem: BON, bon: BON, ...extra });
  return { w, code: k.code, int, later: () => { w.klok.t += LEASE_MS + 1000; }, vanBon: (bon = BON, supplierCode = Z) => w.kassa.kasVanBon({ supplierCode, bon }),
    naloop: (bon = BON, supplierCode = Z) => w.kassa.kasNaloop({ supplierCode, bon }) };
}
// na de boeking viel het antwoord weg: de claim blijft staan
async function hangt(wereld) { const o = await opzet(wereld); o.w.stuk.crash = true; assert.equal((await o.int()).status, 503); return o; }
/* Een poging die blijft hangen op `plek` (`opladen`: voor er iets vaststaat, `tussen`: vlak voor de boeking), tot `door()`. */
async function traag(o, plek, extra) {
  let door; const staat = new Promise(ja => { o.w.stuk[plek] = () => { o.w.stuk[plek] = null; ja(); return new Promise(r => { door = r; }); }; });
  const poging = o.int(extra);
  await Promise.race([staat, poging]); assert.ok(door, 'de poging loopt nog');
  return () => { door(); return poging; };
}

test('de bon vraagt de betaling wat er gebeurd is: niets, bezig, of betaald', async () => {
  const o = await opzet();
  assert.deepEqual(await o.vanBon(), {}, 'er is nog niets voor geboekt');
  o.w.stuk.crash = true; await o.int();
  assert.deepEqual(await o.vanBon(), { bezig: true, van: 'A' });
  o.later(); await o.int();
  const u = await o.vanBon();
  assert.deepEqual([u.ok, u.van, u.centen], [true, 'A', 700]);
  assert.deepEqual([await o.vanBon('bon-2'), await o.vanBon(BON, 'ANDER')], [{}, {}], 'een andere bon, of een andere zaak, hoort er niets over');
});

test('het bonnummer gaat voor de code: met een nieuwe code maakt de klant dezelfde betaling af', async () => {
  const o = await hangt(); o.later();
  const nieuw = await o.w.kassa.kasCode({ codenaam: 'A', maxCenten: 5000 });
  const r = await o.int({ code: nieuw.code });
  assert.deepEqual([r.ok, r.van, r.centen, geboekt(o.w)], [true, 'A', 700, 1]);
  assert.ok(o.w.kassa.kasStand(nieuw.code), 'en de nieuwe code blijft van hem');
  const nog = await o.int({ code: nieuw.code });   // ook als zij al klaar is
  assert.deepEqual([nog.ok, nog.herhaald, geboekt(o.w)], [true, true, 1]);
});

test('zonder code gaat alleen een betaling verder die er al is', async () => {
  const o = await hangt(); o.later();
  assert.equal((await o.int({ code: undefined, bon: 'bon-2', idem: 'bon-2' })).status, 404);
  assert.equal((await o.int({ code: undefined })).ok, true);
  assert.equal(geboekt(o.w), 1);
});

for (const plek of ['opladen', 'tussen']) test('wie ingehaald wordt bij `' + plek + '`, hoort de uitkomst en niet "ongeldig"', async () => {
  const o = await opzet(), verder = await traag(o, plek);
  o.later();
  const tweede = await o.int(), eerste = await verder();
  assert.deepEqual([tweede.ok, eerste.ok, eerste.herhaald, eerste.van, geboekt(o.w)], [true, true, true, 'A', 1]);
  assert.equal(o.w.saldi()['partner:' + Z], 700 - 17, 'en de kosten zijn een keer geboekt');
});

for (const klaar of [false, true]) test('een trage poging raakt de volgende verkoop met dezelfde code niet aan: die ' + (klaar ? 'is al betaald' : 'loopt nog'), async () => {
  const o = await opzet(), verder = await traag(o, 'opladen');
  o.later(); o.w.stuk.opladen = { status: 402, error: 'Onvoldoende saldo.' };
  assert.equal((await o.int()).status, 402);   // de tweede poging is geweigerd: de code gaat terug, en betaalt iets anders
  o.w.stuk.opladen = null; o.w.stuk.crash = !klaar;
  assert.equal((await o.int(TWEE)).status, klaar ? undefined : 503);
  const r = await verder();
  assert.deepEqual([r.ok, r.status, geboekt(o.w), await o.vanBon()], [undefined, 404, 1, {}]);
});

test('zolang een betaling loopt, blijft een ander eraf; wie haar overneemt, heeft haar weer een minuut', async () => {
  const o = await hangt();
  assert.deepEqual([(await o.int()).code, (await o.int(TWEE)).status, (await o.int(TWEE)).code], ['KASCODE_BEZIG', 404, undefined]);
  o.later();
  const verder = await traag(o, 'tussen');
  assert.equal((await o.int()).code, 'KASCODE_BEZIG');
  assert.deepEqual([(await verder()).ok, geboekt(o.w)], [true, 1]);
});

test('maakt een andere verkoop de betaling af, dan is die andere daar niet mee betaald', async () => {
  const o = await hangt(); o.later();
  const r = await o.int(TWEE);
  assert.deepEqual([r.ok, r.status, (await o.vanBon()).ok, geboekt(o.w)], [undefined, 404, true, 1]);
  const m = await hangt(); m.later();   // en ook niet als hij onderweg wordt ingehaald
  const verder = await traag(m, 'tussen', TWEE); m.later();
  assert.equal((await m.int()).ok, true);
  const u = await verder();
  assert.deepEqual([u.ok, u.status, geboekt(m.w)], [undefined, 404, 1]);
});

test('uit welke potjes het komt, ligt vast voor er geld beweegt; en half geboekt is nog niet klaar', async () => {
  const o = await hangt({ delen: DELEN });   // het eerste potje is geboekt, en het antwoord viel weg
  o.w.stuk.samen = { status: 402, error: 'Onvoldoende saldo.' };   // nu zou het niet meer passen
  o.later();
  let n = 0; o.w.stuk.tussen = () => { if (++n === 3) throw new Error('verbinding weg'); };   // kijken, potje een, potje twee
  assert.deepEqual([await o.naloop(), rij(o.w).stand], [{ bezig: true }, 'claimend']);
  o.w.stuk.tussen = null; o.later();
  assert.equal((await o.naloop()).ok, true);
  assert.deepEqual([o.w.saldi()['budget:X'], o.w.saldi()['lid:A'], o.w.saldi()['partner:' + Z], o.w.data.betaaldienstFees.length], [0, 20000 - 400, 700 - 17, 1]);
});

test('stelden twee pogingen het anders samen, dan geldt wat er het eerst vastlag', async () => {
  const o = await opzet({ delen: DELEN }), verder = await traag(o, 'opladen');
  o.later();
  o.w.stuk.samen = { ok: true, delen: [{ rek: 'lid:A', centen: 700, eigen: true }] }; o.w.stuk.crash = true;
  assert.equal((await o.int()).status, 503);
  assert.deepEqual([(await verder()).ok, geboekt(o.w), o.w.saldi()['budget:X'], o.w.saldi()['lid:A']], [true, 1, 300, 20000 - 700]);
});

test('kan het bedrag niet worden samengesteld of bijgeladen, dan gaat de code terug naar het lid', async () => {
  for (const [plek, nee] of [['samen', { status: 403, error: 'grens' }], ['opladen', { status: 402, error: 'Onvoldoende saldo.' }]]) {
    const o = await opzet({ delen: [{ rek: 'lid:A', centen: 700, eigen: true }] });
    o.w.stuk[plek] = nee;
    assert.deepEqual([(await o.int()).status, rij(o.w).stand, geboekt(o.w)], [nee.status, 'open', 0]);
    o.w.stuk[plek] = null;
    assert.equal((await o.int()).ok, true);
  }
});

test('wie een gebruikte code nog eens probeert, hoort alleen bij de zaak waar dat was voor welke bon', async () => {
  const nee = { status: 404, error: 'Deze betaalcode is niet (meer) geldig.' };
  const o = await hangt(), kijk = (supplierCode = Z) => o.w.kassa.kasKijk({ supplierCode, code: o.code, centen: 900 });
  assert.deepEqual([await kijk(), await kijk('ANDER')], [{ ...nee, bon: BON }, nee], 'ook zolang nog niet vaststaat of er betaald is');
  o.later(); await o.int();
  assert.deepEqual([await kijk(), await kijk('ANDER'), await o.int(TWEE)], [{ ...nee, bon: BON }, nee, nee]);

  const zonder = await opzet(); await zonder.int({ bon: undefined });
  assert.deepEqual(await zonder.w.kassa.kasKijk({ supplierCode: Z, code: zonder.code, centen: 900 }), nee, 'de gewone kassa noemt geen bon');
});

test('kijken verandert niets, en zegt van wie de code is of waarom het niet kan', async () => {
  const o = await opzet(), voor = JSON.stringify(o.w.data.payKasToegang);
  const kijk = (centen, code = o.code) => o.w.kassa.kasKijk({ supplierCode: Z, code, centen });
  assert.deepEqual(await kijk(700), { ok: true, van: 'A' });
  assert.deepEqual([(await kijk(5001)).status, (await kijk(700, 'KC-WEG')).status], [402, 404]);
  assert.equal(JSON.stringify(o.w.data.payKasToegang), voor);
  o.w.klok.t += 300001;
  assert.equal((await kijk(700)).status, 404, 'verlopen is verlopen');
});

test('staat opladen dicht, dan gaat de code terug: later betaalt zij niet alsnog een teruggedraaide verkoop', async () => {
  const o = await opzet();
  o.w.stuk.opladen = { status: 503, error: 'Nu even niet.', capability: 'geld.opwaarderen' };
  assert.equal((await o.int()).status, 503);
  assert.deepEqual([rij(o.w).stand, await o.vanBon()], ['open', {}]);
  // de bank is niet gebeld omdat er geen plek is voor het bewijs (kern/betaalwaarheid/bewijsruimte.js): ook dan hangt er niets
  const { CODE, weigering } = require('../server/kern/betaalwaarheid/bewijsruimte');
  o.w.stuk.opladen = weigering({ code: CODE }, 'BW-1');
  assert.equal((await o.int()).status, 503);
  assert.deepEqual([rij(o.w).stand, await o.vanBon()], ['open', {}]);
  // een storing zonder die reden zegt niets over het geld: dan blijft de betaling staan
  o.w.stuk.opladen = { status: 503, error: 'De bank antwoordt niet.' };
  assert.equal((await o.int()).status, 503);
  assert.deepEqual([rij(o.w).stand, (await o.vanBon()).bezig], ['claimend', true]);
});

test('de naloop: geboekt wordt afgemaakt, niet geboekt gaat terug, en weet het grootboek het niet dan wacht hij', async () => {
  const wel = await hangt();
  assert.deepEqual(await wel.naloop(), { bezig: true }, 'zolang de eerste poging nog kan lopen, blijft hij eraf');
  wel.later();
  const u = await wel.naloop();
  assert.deepEqual([u.ok, u.van, rij(wel.w).stand, geboekt(wel.w)], [true, 'A', 'betaald', 1]);
  assert.deepEqual([(await wel.naloop()).ok, geboekt(wel.w)], [true, 1], 'een tweede keer zegt hetzelfde');

  const niet = await opzet();
  niet.w.stuk.tussen = () => { throw new Error('verbinding weg'); };
  assert.equal((await niet.int()).status, 503);
  assert.ok(rij(niet.w).claim.delen, 'hij stond op het punt te boeken');
  niet.later();
  assert.deepEqual([await niet.naloop(), rij(niet.w).stand], [{ bezig: true }, 'claimend'], 'het grootboek zegt het nog niet');
  niet.w.stuk.tussen = null; niet.later();
  assert.deepEqual([await niet.naloop(), rij(niet.w).stand, geboekt(niet.w)], [{}, 'open', 0], 'en de klant betaalt niet alsnog');
  assert.deepEqual(await niet.naloop('bon-9'), {}, 'een bon zonder betaling');
});

test('de naloop maakt een terugboeking af die al begonnen was', async () => {
  const w = kaswereld({ delen: DELEN });
  w.saldi()['budget:X'] = 300; Object.assign(w.stuk, { weiger: { status: 403, error: 'grens' }, weigerRek: 'lid:A' });
  const k = await w.kassa.kasCode({ codenaam: 'A', maxCenten: 5000 });
  let n = 0; w.stuk.tussen = () => { if (++n === 3) throw new Error('verbinding weg'); };   // de derde vraag is de terugboeking
  assert.equal((await w.kassa.kasInt({ supplierCode: Z, code: k.code, centen: 700, idem: BON, bon: BON })).status, 503);
  assert.deepEqual([w.saldi()['budget:X'], rij(w).stand], [0, 'claimend']);
  w.stuk.tussen = null; w.klok.t += LEASE_MS + 1000;
  assert.deepEqual(await w.kassa.kasNaloop({ supplierCode: Z, bon: BON }), {});
  assert.deepEqual([w.saldi()['budget:X'], rij(w).stand, w.saldi()['partner:' + Z]], [300, 'open', 0]);
});

test('een code betaalt een bedrag: ligt er intussen een ander mandje, dan is dat niet betaald', async () => {
  const o = await hangt(); o.later();
  const innen = maakInnen({ pay: o.w.kassa });
  const r = await innen({ supplierCode: Z, code: o.code, centen: 900, idem: BON });
  assert.deepEqual([r.status, r.code, geboekt(o.w)], [409, 'KASCODE_ANDERE_VERKOOP', 1]);
  assert.match(r.error, /al € 7,00 betaald, voor een eerdere verkoop\. Deze verkoop is niet betaald/);
  assert.equal((await innen({ supplierCode: Z, code: o.code, centen: 700, idem: BON })).ok, true);
});

test('vooraf kijken kan bij allebei de dragers, en een code voor iets anders is hier niets waard', async () => {
  const o = await opzet(), gezien = [];
  const kern = { pay: o.w.kassa, linkCapAanvaard() {}, linkCapKijk: async (wie, token) => { gezien.push([wie, token]); return kern.kaart; } };
  const kijk = code => maakInnen(kern).kijk({ supplierCode: Z, code, centen: 700 });
  assert.deepEqual(await kijk(o.code), { ok: true, van: 'A' });
  kern.kaart = { status: 200, mag: true, kaart: { van: 'Lid B', handeling: 'geld.kassa' } };
  assert.deepEqual(await kijk('RTG1.abc'), { ok: true, van: 'Lid B' });
  assert.deepEqual(gezien, [[{ soort: 'supplier', code: Z }, 'RTG1.abc']]);
  kern.kaart = { status: 200, mag: true, kaart: { van: 'Lid B', handeling: 'iets.anders' } };
  assert.equal((await kijk('RTG1.abc')).status, 403);
  kern.kaart = { status: 200, mag: false, kaart: { van: 'Lid B', handeling: 'geld.kassa' } };
  assert.equal((await kijk('RTG1.abc')).status, 403);
  kern.kaart = { status: 404, error: 'Deze code is niet (meer) geldig.' };
  assert.equal((await kijk('RTG1.abc')).status, 404);
});
