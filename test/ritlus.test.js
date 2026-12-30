/* DE RIT VAN AANVRAAG TOT GELD TERUG, langs de echte routes: bericht bij elke stap
   voor lid en vervoerder, betalen met RTG Pay, afzeggen, en een geannuleerde rit die
   van het bord verdwijnt. Het verlopen staat onderaan, met een klok die wij zetten. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakBetaaldRtgTestaccount, keurLidGoed } = require('./helper');
const lusFixture = require('./lib/lus-fixture');

let f, lid, ander, taxi;
const VAN = { lat: 38.908, lng: 1.432, label: 'Marina Botafoch' };
const PAPIEREN = { kenteken: '2099-01-01', verzekering: '2099-01-01', apk: '2099-01-01', taxivergunning: '2099-01-01', boordcomputer: '2099-01-01' };
const zaakMeldingen = async () => (await f.ok('/api/supplier/state', {}, taxi)).state.notifications || [];
const lidMeldingen = async () => (await f.ok('/api/notifications', {}, lid.token)).notifications;
const mijn = async ref => (await f.ok('/api/mob/mijn', {}, lid.token)).ritten.find(r => r.ref === ref);
const vraag = async (extra, t) => (await f.ok('/api/mob/vraag', { ritsoort: 'direct', categorie: 'taxi', van: VAN,
  naar: { zaak: 'KIKUNOI' }, stad: 'Ibiza', ...extra }, t || lid.token)).opdracht;
const stap = (ref, status) => f.post('/api/staff/mob/status', { ref, status }, taxi);
async function gereden() {
  const o = await vraag({ vervoerder: 'MKKX' });
  await f.ok('/api/supplier/mob/toewijzen', { ref: o.ref }, taxi);
  for (const s of ['onderweg', 'aangekomen', 'ingestapt', 'rijdt', 'voltooid']) assert.equal((await stap(o.ref, s)).status, 200, s);
  return mijn(o.ref);
}
test.before(async () => {
  f = await lusFixture('rit');
  lid = await f.lid('Rit Lid'); ander = await f.lid('Ander Lid');
  maakBetaaldRtgTestaccount(f.map, lid.email); maakBetaaldRtgTestaccount(f.map, ander.email);
  taxi = await f.manager('MKKX');
  await f.ok('/api/supplier/mob/voertuig', { categorie: 'taxi', naam: 'Wagen 1', loc: { lat: 38.909, lng: 1.433 }, papieren: PAPIEREN }, taxi);
  await keurLidGoed(f.base, lid.token, lid.codenaam, '1990-01-01');
  await f.ok('/api/pay/oplaad', { centen: 50000, idem: 'ritlus-op' }, lid.token);
});
test.after(() => f && f.klaar());

test('een vrije rit komt als bericht bij de vervoerder, zonder codenaam, en elke stap bij het lid', async () => {
  const o = await vraag();
  const m = (await zaakMeldingen())[0];
  assert.equal(m.title, 'Nieuwe rit in uw stad');
  assert.equal(m.link, '/apps/dispatch.html');
  assert.ok(!JSON.stringify(m).includes(lid.codenaam), 'een rit van niemand draagt geen codenaam');
  await f.ok('/api/supplier/mob/toewijzen', { ref: o.ref }, taxi);
  const b = (await lidMeldingen())[0];
  assert.equal(b.title, 'RTG Vervoer');
  assert.equal(b.link, '/apps/rit.html?rit=' + o.ref + '&view=chauffeur', 'het bericht opent deze rit');

  assert.equal((await f.post('/api/mob/annuleer', { ref: o.ref }, ander.token)).status, 403);
  await f.ok('/api/mob/annuleer', { ref: o.ref }, lid.token);
  assert.equal((await zaakMeldingen())[0].title, 'Rit geannuleerd');
  const n = (await zaakMeldingen()).length;
  assert.equal((await f.post('/api/mob/annuleer', { ref: o.ref }, lid.token)).status, 409);
  assert.equal((await zaakMeldingen()).length, n, 'een tweede tik geeft geen tweede bericht');
});

test('betalen na de rit: het bevestigde bedrag, een keer, met een factuur, en een keer terug', async () => {
  const o = await gereden(), saldo = async () => (await f.ok('/api/pay/overzicht', {}, lid.token)).saldo;
  assert.equal(o.betaling.openCenten, o.prijs);
  assert.equal((await f.post('/api/mob/betaal', { ref: o.ref, centen: o.prijs }, ander.token)).status, 403);
  const zonder = await f.post('/api/mob/betaal', { ref: o.ref }, lid.token);
  assert.deepEqual([zonder.status, zonder.body.code], [409, 'BEVESTIG_BEDRAG']);
  assert.equal((await f.post('/api/mob/annuleer', { ref: o.ref }, lid.token)).status, 409, 'een gereden rit annuleert u niet meer');

  const voor = await saldo();
  const twee = await Promise.all([1, 2].map(() => f.post('/api/mob/betaal', { ref: o.ref, centen: o.prijs }, lid.token)));
  assert.deepEqual(twee.map(r => r.status), [200, 200]);
  assert.equal(await saldo(), voor - o.prijs, 'twee tikken schrijven een keer af');
  const na = await mijn(o.ref);
  assert.deepEqual([na.status, na.betaling.weg], ['afgerekend', 'rtg-pay']);
  const facturen = (await f.ok('/api/facturen/mijn', {}, lid.token));
  assert.equal(JSON.stringify(facturen).split('"' + o.ref + '"').length - 1, 1, 'een factuur voor deze rit');
  assert.ok((await zaakMeldingen()).some(m => m.title === 'Rit betaald'));

  assert.equal((await f.post('/api/supplier/mob/terugbetaal', { ref: o.ref }, taxi)).status, 400, 'zonder reden geen terugbetaling');
  await f.ok('/api/supplier/mob/terugbetaal', { ref: o.ref, reden: 'Te laat gekomen' }, taxi);
  assert.equal((await f.ok('/api/supplier/mob/terugbetaal', { ref: o.ref, reden: 'Nog eens' }, taxi)).herhaald, true);
  assert.equal(await saldo(), voor, 'het geld is een keer terug');
  assert.equal((await mijn(o.ref)).betaling.terug.centen, o.prijs);
  assert.match((await lidMeldingen())[0].body, /Te laat gekomen/);
});

test('zegt de chauffeur dat er is betaald, dan zegt de stand dat RTG dat geld niet zag', async () => {
  const o = await gereden();
  assert.equal((await stap(o.ref, 'afgerekend')).status, 200);
  assert.equal((await mijn(o.ref)).betaling.weg, 'buiten-rtg');
  assert.match((await lidMeldingen())[0].body, /buiten RTG om/);
  assert.equal((await f.post('/api/supplier/mob/terugbetaal', { ref: o.ref, reden: 'Fout' }, taxi)).status, 409, 'wat RTG niet kreeg, geeft RTG niet terug');
});

test('de vervoerder zegt af met een reden, een keer', async () => {
  const o = await vraag({ vervoerder: 'MKKX' });
  assert.equal((await zaakMeldingen())[0].title, 'Nieuwe rit');
  assert.equal((await f.post('/api/supplier/mob/zegaf', { ref: o.ref }, taxi)).status, 400);
  const n = (await lidMeldingen()).length;
  for (let i = 0; i < 2; i++) await f.ok('/api/supplier/mob/zegaf', { ref: o.ref, reden: 'Wagen stuk' }, taxi);
  const na = await lidMeldingen();
  assert.equal(na.length, n + 1);
  assert.match(na[0].body, /Wagen stuk.*opnieuw aanvragen/);
  assert.equal((await mijn(o.ref)).status, 'geannuleerd');
});

test('een rit uit de ledenapp verdwijnt van het bord als het lid of de zaak hem stopt', async () => {
  const bord = async ref => { const b = await f.ok('/api/supplier/mob/dispatch', {}, taxi); return JSON.stringify([b.open, b.lopend]).includes(ref); };
  const rit = async () => (await f.ok('/api/ride/request', { supplierCode: 'MKKX', to: { lat: 38.92, lng: 1.44, label: 'Talamanca' }, dest: 'Talamanca' }, lid.token)).ride;
  const een = await rit();
  assert.ok(een.opdrachtRef, een.opdrachtReden);
  assert.equal(await bord(een.opdrachtRef), true);
  await f.ok('/api/annuleer', { soort: 'ride', ref: een.ref }, lid.token);
  assert.equal(await bord(een.opdrachtRef), false, 'het lid annuleerde in de app');

  const twee = await rit();
  await f.ok('/api/mob/annuleer', { ref: twee.opdrachtRef }, lid.token);
  assert.equal(await bord(twee.opdrachtRef), false);
  assert.equal((await f.post('/api/annuleer', { soort: 'ride', ref: twee.ref }, lid.token)).status, 409, 'ook de rit zelf is geannuleerd');

  const drie = await rit();
  assert.equal((await f.post('/api/supplier/mob/zegaf', { ref: drie.opdrachtRef, reden: 'x' }, taxi)).status, 409, 'die weigert de zaak bij Ritten, met geld terug');
  await f.ok('/api/ride/pay', { ref: drie.ref }, lid.token);
  await f.ok('/api/supplier/ride/status', { ref: drie.ref, status: 'geweigerd' }, taxi);
  assert.equal(await bord(drie.opdrachtRef), false);
});

/* ---- het verlopen ---- */
const MIN = 60000, geleden = m => new Date(Date.now() - m * MIN).toISOString();

test('wanneer een aanvraag verloopt, en welke nooit', () => {
  const { verloopMoment } = require('../server/kern/mobiliteit/verloop');
  const o = { status: 'aangevraagd', geboektDoor: 'lid', gemaakt: '2026-07-01T10:00:00.000Z', boeking: 'direct' };
  const na = extra => (verloopMoment({ ...o, ...extra }) - Date.parse(o.gemaakt)) / MIN;
  assert.equal(na(), 30);
  assert.equal(na({ vertrekWens: '2026-07-01T15:00' }), 210, 'een tijd zonder zone is een tijd in Nederland: 13:00 UTC, plus een half uur');
  assert.equal(na({ boeking: 'aanvraag' }), 3 * 24 * 60);
  assert.equal(na({ goedkeuring: { status: 'wacht' } }), 24 * 60);
  for (const x of [{ status: 'geaccepteerd' }, { uitApp: true }, { geboektDoor: 'dispatcher' }, { geboektDoor: 'pendelplanner' }])
    assert.equal(verloopMoment({ ...o, ...x }), null);
});

test('een app-rit die nooit is betaald, staat na een half uur niet meer op het bord', () => {
  const ritten = [{ ref: 'A', status: 'wacht-op-betaling', at: geleden(31) }];
  const { ritVerlopen } = require('../server/kern/mobiliteit/verloop')({ opslag: { vreemd: { appRitten: () => ritten } } });
  const o = { status: 'aangeboden', uitApp: true, appRit: 'A', geboektDoor: 'lid', gemaakt: geleden(31) };
  assert.equal(ritVerlopen(o), true);
  ritten[0].status = 'aangevraagd';
  assert.equal(ritVerlopen(o), false, 'betaald: dan blijft hij staan');
});

test('de ronde sluit een verlopen aanvraag een keer af, met bericht en uitweg', () => {
  const rit = { ref: 'R1', status: 'aangeboden', geboektDoor: 'lid', reiziger: 'user-1', vervoerder: 'TAXI', boeking: 'direct', gemaakt: geleden(31), overgeboekt: [] };
  const vers = { ...rit, ref: 'R2', gemaakt: geleden(5) }, lidPost = [], zaakPost = [], rijen = [rit, vers];
  const ctx = { nu: () => new Date().toISOString(), opslag: { lees: () => rijen, bak: () => [] }, save() {}, schoon: t => t,
    notify: (k, x) => lidPost.push([k, x]), notifySupplier: (k, x) => zaakPost.push([k, x]), sseToOffice() {}, sseToCustomer() {},
    opdrachtMet: ref => rijen.find(o => o.ref === ref), opdrachtBeeld: o => o, wachtOpAkkoord: () => false, spoorErbij() {} };
  for (const deel of ['berichten', 'verloop', 'ritgeld', 'ritkosten', 'voortgang']) Object.assign(ctx, require('../server/kern/mobiliteit/' + deel)(ctx));
  assert.equal(ctx.ritVerloopNodig(), true);
  assert.deepEqual(ctx.ritVerloopRonde(), { verlopen: 1, kosten: 0 });   // de ronde telt sinds 30 december 2026 ook openstaande ritkosten
  assert.deepEqual([rit.status, rit.verlopen.reden, vers.status], ['geannuleerd', 'geen-chauffeur', 'aangeboden']);
  assert.match(lidPost[0][1].body, /geen chauffeur.*betaalt niets.*opnieuw aanvragen/);
  assert.equal(zaakPost[0][1].title, 'Rit vervallen');
  assert.deepEqual([ctx.ritVerloopRonde().verlopen, ctx.ritVerloopNodig(), lidPost.length], [0, false, 1]);
});

test('wist het lid zijn account, dan draagt de betaalde rit geen codenaam meer', () => {
  const rit = { ref: 'R1', reiziger: 'user-1', reizigerCodenaam: 'Vos', appRit: 'A', ritPoging: { codenaam: 'Vos' }, ritBetaling: { centen: 900, codenaam: 'Vos' }, betaler: { soort: 'reiziger', key: 'user-1' } };
  const bakken = { mobOpdrachten: [rit], mobReizen: [], mobHeleReizen: [], mobKaartAankopen: {}, mobFavorieten: {} };
  require('../server/kern/mobiliteit/vergeten')({ opslag: { bak: n => bakken[n], zetBak() {} }, save() {}, nu: () => 'nu' }).mobVergeetLid('user-1');
  assert.ok(!/Vos|user-1/.test(JSON.stringify(rit)), JSON.stringify(rit));
  assert.equal(rit.ritBetaling.centen, 900, 'dat er is betaald blijft staan');
});
