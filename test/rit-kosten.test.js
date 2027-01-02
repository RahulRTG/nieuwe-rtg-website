/* WAT TE LAAT ANNULEREN OF NIET KOMEN OPDAGEN KOST, over echte routes: de vervoerder stelt
   het in, de reiziger ziet het voor hij boekt, en daarna elke uitkomst: gratis op tijd,
   betaald met RTG Pay, ingehouden bij een app-rit, op de maandfactuur, en terug.
   Besluit 30 december 2026. Draai los: node --test test/rit-kosten.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakBetaaldRtgTestaccount, keurLidGoed } = require('./helper');
const lusFixture = require('./lib/lus-fixture');
const A = require('../server/kern/mobiliteit/ritafspraak');

let f, lid, ander, taxi, baas;
const VAN = { lat: 38.908, lng: 1.432, label: 'Marina Botafoch' };
const PAPIEREN = { kenteken: '2099-01-01', verzekering: '2099-01-01', apk: '2099-01-01', taxivergunning: '2099-01-01', boordcomputer: '2099-01-01' };
const lijf = { ritsoort: 'direct', categorie: 'taxi', van: VAN, naar: { zaak: 'KIKUNOI' }, stad: 'Ibiza', vervoerder: 'MKKX' };
const AF = { annuleerCenten: 500, noshowCenten: 800, termijnMin: 60 };
const saldo = async () => (await f.ok('/api/pay/overzicht', {}, lid.token)).saldo;
const mijn = async ref => (await f.ok('/api/mob/mijn', {}, lid.token)).ritten.find(r => r.ref === ref);
const lidPost = async re => (await f.ok('/api/notifications', {}, lid.token)).notifications.filter(n => re.test(n.body));
const zaakPost = async re => ((await f.ok('/api/supplier/state', {}, taxi)).state.notifications || []).filter(n => re.test(n.body));
const stap = (ref, status) => f.post('/api/staff/mob/status', { ref, status }, taxi);
const stel = (annuleren, noshow, termijnMin) => f.post('/api/supplier/mob/ritkosten', { zet: true, annuleren, noshow, termijnMin }, taxi);
async function rit(meer, tot = []) {
  const o = (await f.ok('/api/mob/vraag', { ...lijf, ritkosten: AF, ...meer }, lid.token)).opdracht;
  await f.ok('/api/supplier/mob/toewijzen', { ref: o.ref }, taxi);
  for (const s of tot) assert.equal((await stap(o.ref, s)).status, 200, s);
  return o;
}
async function appRit(tot = []) {
  const r = (await f.ok('/api/ride/request', { supplierCode: 'MKKX', toCode: 'KIKUNOI', ritkosten: AF }, lid.token)).ride;
  await f.ok('/api/ride/pay', { ref: r.ref }, lid.token);
  for (const s of ['geaccepteerd', ...tot]) await f.ok('/api/supplier/ride/status', { ref: r.ref, status: s }, taxi);
  return r;
}
test.before(async () => {
  f = await lusFixture('ritkosten');
  lid = await f.lid('Rit Lid'); ander = await f.lid('Ander Lid');
  maakBetaaldRtgTestaccount(f.map, lid.email); maakBetaaldRtgTestaccount(f.map, ander.email);
  taxi = await f.manager('MKKX'); baas = await f.manager('HOSHI');
  for (let i = 1; i < 7; i++) await f.ok('/api/supplier/mob/voertuig', { categorie: 'taxi', naam: 'Wagen ' + i, loc: { lat: 38.909, lng: 1.433 }, papieren: PAPIEREN }, taxi);
  await keurLidGoed(f.base, lid.token, lid.codenaam, '1990-01-01');
  await f.ok('/api/pay/oplaad', { centen: 90000, idem: 'ritkosten-op' }, lid.token);
});
test.after(() => f && f.klaar());

test('de regels: nooit kosten voor de termijn, als de vervoerder te laat is, bij een zorgrit of zonder afspraak', () => {
  const T = m => new Date(Date.UTC(2027, 0, 5, 12) + m * 60000).toISOString(), nu = Date.UTC(2027, 0, 5, 12);
  const o = { status: 'geaccepteerd', geaccepteerdAt: T(-60), vertrekWens: T(30), ritAfspraak: AF };
  assert.equal(A.annuleerCenten(o, nu), 500);
  for (const [x, waarom] of [[{ vertrekWens: T(61) }, 'voor de termijn'], [{ geaccepteerdAt: T(-4) }, 'net aangenomen'], [{ status: 'aangeboden' }, 'nog geen chauffeur'],
    [{ vertrekWens: T(-5) }, 'chauffeur te laat'], [{ vertrekWens: null, geaccepteerdAt: T(-31) }, 'rit voor nu, na een half uur nog niemand'], [{ ritAfspraak: undefined }, 'geen afspraak'], [{ ritAfspraak: { ...AF, hooguit: true } }, 'nog geen vervoerder']])
    assert.equal(A.annuleerCenten({ ...o, ...x }, nu), 0, waarom);
  const er = { ...o, status: 'aangekomen', vertrekWens: T(-1), aangekomenAt: T(-6) };
  assert.equal(A.noShow(er, nu).centen, 800);
  assert.equal(A.noShow({ ...er, aangekomenAt: T(3) }, nu + 9 * 60000).centen, 0, 'te laat aangekomen');
  assert.equal(A.noShow({ ...er, aangekomenAt: T(-2) }, nu).wachtTot, nu + 3 * 60000);
  assert.equal(A.noShow({ ...er, vertrekWens: T(10) }, nu).wachtTot, nu + 10 * 60000, 'te vroeg vertrekken telt niet');
  assert.ok(A.zorgrit('medisch') && A.zorgrit('school') && !A.zorgrit('direct'));
  assert.deepEqual(A.krapste({ ...AF, hooguit: true }, { annuleerCenten: 900, noshowCenten: 300, termijnMin: 30 }), { annuleerCenten: 500, noshowCenten: 300, termijnMin: 30 });
  assert.equal(A.afspraakVan({ settings: { ritKosten: AF } }, 300).noshowCenten, 300, 'nooit meer dan de rit');
});

test('instellen, tonen en instemmen; een latere wijziging raakt een geboekte rit niet', async () => {
  assert.equal((await f.post('/api/mob/vraag', lijf, lid.token)).status, 200, 'zonder instelling geen vraag');
  for (const _ of [1, 2]) assert.equal((await stel('5', '8', 60)).status, 200);
  assert.equal((await stel('9999', '8', 60)).status, 400);
  const nee = await f.post('/api/mob/vraag', lijf, lid.token);
  assert.deepEqual([nee.status, nee.body.code, nee.body.ritkosten], [409, 'BEVESTIG_RITKOSTEN', AF]);
  assert.match(nee.body.error, /Daarna kost het €\s5,00.*kost dat €\s8,00.*Zegt de vervoerder zelf af of is hij te laat, dan betaalt u niets/);
  assert.equal((await f.post('/api/mob/vraag', { ...lijf, ritkosten: { ...AF, noshowCenten: 1 } }, lid.token)).status, 409, 'minder dan het bedrag is geen akkoord');
  const o = await rit();
  await stel('20', '30', 600);
  assert.match((await mijn(o.ref)).ritkosten.voorwaarden, /5,00.*8,00/);
  await stel('5', '8', 60);
  assert.equal((await f.ok('/api/mob/annuleer', { ref: o.ref }, lid.token)).kosten, 0, 'binnen vijf minuten gratis');
});

test('zegt de vervoerder af, dan kost het niets; een rit op de markt toont het hoogste en legt de laagste vast', async () => {
  const o = await rit();
  await f.ok('/api/supplier/mob/zegaf', { ref: o.ref, reden: 'Wagen stuk' }, taxi);
  assert.equal((await mijn(o.ref)).ritkosten.centen, 0);
  const vrij = await f.post('/api/mob/vraag', { ...lijf, vervoerder: undefined }, lid.token);
  assert.deepEqual([vrij.status, vrij.body.ritkosten.hooguit], [409, true]); assert.match(vrij.body.error, /hooguit €\s5,00/);
  const m = (await f.ok('/api/mob/vraag', { ...lijf, vervoerder: undefined, ritkosten: vrij.body.ritkosten }, lid.token)).opdracht;
  await stel('4', '20', 60);
  await f.ok('/api/supplier/mob/toewijzen', { ref: m.ref }, taxi);
  assert.match((await mijn(m.ref)).ritkosten.voorwaarden, /4,00.*8,00/, 'zijn eigen bedrag, nooit boven wat is getoond');
  await stel('5', '8', 60);
  await f.ok('/api/mob/annuleer', { ref: m.ref }, lid.token);
});

let laat, zakelijk, appLaat, appWeg, weg;
test('te laat: eerst het bedrag, dan een keer betalen met RTG Pay; op rekening komt het op de maandfactuur', async () => {
  laat = await rit(); appLaat = await appRit();
  const org = (await f.ok('/api/supplier/state', {}, baas)).state.supplier;
  const inv = (await f.ok('/api/supplier/staff/invite', { name: 'Rit Lid', role: 'staff', func: 'Sales' }, baas)).invite;
  await f.ok('/api/supplier/staff/join', { bedrijf: org.name, kassacode: inv.kassacode, login: lid.email, password: 'geheim123', pin: '4321' });
  zakelijk = await rit({ namensOrganisatie: 'HOSHI', betaler: 'organisatie' });
  await f.herstart({ RTG_KLOK: '+10m' });
  const voor = await saldo();
  const nee = await f.post('/api/mob/annuleer', { ref: laat.ref }, lid.token);
  assert.deepEqual([nee.status, nee.body.code, nee.body.centen], [409, 'BEVESTIG_RITKOSTEN', 500]);
  assert.equal((await mijn(laat.ref)).status, 'geaccepteerd', 'zonder ja verandert er niets');
  assert.equal((await f.post('/api/mob/annuleer', { ref: laat.ref, centen: 500 }, ander.token)).status, 403);
  const twee = await Promise.all([1, 2].map(() => f.post('/api/mob/annuleer', { ref: laat.ref, centen: 500 }, lid.token)));
  assert.deepEqual(twee.map(r => r.status).sort(), [200, 409]);
  assert.equal(twee.find(r => r.status === 200).body.betaald, true);
  assert.equal(await saldo(), voor - 500);
  assert.equal((await mijn(laat.ref)).ritkosten.stand, 'betaald');

  assert.equal((await f.ok('/api/mob/annuleer', { ref: zakelijk.ref, centen: 500 }, lid.token)).kosten, 500);
  assert.equal(await saldo(), voor - 500, 'de werknemer betaalt niets');
  const open = (await f.ok('/api/supplier/mob/rekening', {}, taxi)).open;
  assert.deepEqual([open.length, open[0].centen], [1, 500]);
  const fac = await f.ok('/api/supplier/mob/rekening/factuur', { organisatie: 'HOSHI', maand: open[0].maand }, taxi);
  assert.match(JSON.stringify(fac.factuur), /Te laat geannuleerd/);
  assert.equal((await f.ok('/api/supplier/mob/rekening', {}, taxi)).open.length, 0);
  assert.equal((await f.post('/api/supplier/mob/ritkosten/vervalt', { ref: zakelijk.ref, reden: 'x' }, taxi)).status, 409, 'staat al op een factuur');
});

test('een app-rit is vooraf betaald: de kosten blijven bij de vervoerder en de rest gaat terug, een keer', async () => {
  const voor = await saldo();
  const nee = await f.post('/api/annuleer', { soort: 'ride', ref: appLaat.ref }, lid.token);
  assert.deepEqual([nee.status, nee.body.centen], [409, 500]);
  const ja = await f.ok('/api/annuleer', { soort: 'ride', ref: appLaat.ref, centen: 500 }, lid.token);
  assert.equal(await saldo(), voor + appLaat.quote * 100 - 500); assert.equal(ja.terugbetaald, appLaat.quote - 5);
  assert.equal((await f.post('/api/annuleer', { soort: 'ride', ref: appLaat.ref, centen: 500 }, lid.token)).status, 409);
  const weer = await f.post('/api/ride/pay', { ref: appLaat.ref }, lid.token);
  assert.equal(weer.status, 409); assert.match(weer.body.error, /geannuleerd/, 'een teruggestorte rit is niet "Al betaald."');
  const regel = (await f.ok('/api/office/timeline', { q: appLaat.ref }, f.een)).items[0];
  assert.deepEqual([regel.paid, regel.teruggestort], [true, true], 'de betaling blijft staan, met de teruggave ernaast');
  assert.equal((await zaakPost(/U houdt €\s5,00/)).length, 1);
  const lijst = (await f.ok('/api/supplier/mob/ritkosten', {}, taxi)).ingehouden;
  assert.deepEqual(lijst.map(x => [x.ref, x.centen]), [[appLaat.ref, 500]]);
  assert.equal((await f.post('/api/supplier/mob/ritkosten/vervalt', { ref: appLaat.ref, reden: 'Coulance' }, baas)).status, 404, 'een andere zaak');
  for (const _ of [1, 2]) await f.ok('/api/supplier/mob/ritkosten/vervalt', { ref: appLaat.ref, reden: 'Coulance' }, taxi);
  assert.equal(await saldo(), voor + appLaat.quote * 100, 'alles terug, een keer');
});

test('niet gekomen: pas na vijf minuten wachten; de reiziger hoort het, betaalt of klaagt, en de vervoerder kan het laten vallen', async () => {
  await f.herstart();
  weg = await rit(null, ['onderweg', 'aangekomen']); appWeg = await appRit(['onderweg', 'aangekomen']);
  const later = await rit(null, ['onderweg', 'aangekomen']);
  assert.equal((await stap(weg.ref, 'no-show')).body.code, 'NOG_WACHTEN');
  assert.equal((await f.post('/api/supplier/ride/status', { ref: appWeg.ref, status: 'niet-gekomen' }, taxi)).body.code, 'NOG_WACHTEN');
  await f.herstart({ RTG_KLOK: '+8m' });
  const voor = await saldo();
  assert.equal((await stap(weg.ref, 'no-show')).status, 200);
  assert.equal(await saldo(), voor, 'er gaat niets vanzelf af');
  const post = await lidPost(/zonder u vertrokken.*€\s8,00.*klacht/);
  assert.equal(post.length, 1);
  assert.equal((await mijn(weg.ref)).ritkosten.openCenten, 800);
  await f.ok('/api/service/klacht', { soort: 'rit', ref: weg.ref, tekst: 'Ik stond er wel, aan de andere kant van de straat.' }, lid.token);
  assert.equal((await f.post('/api/mob/ritkosten/betaal', { ref: weg.ref, centen: 800 }, ander.token)).status, 404);
  assert.equal((await f.post('/api/mob/ritkosten/betaal', { ref: weg.ref }, lid.token)).body.code, 'BEVESTIG_BEDRAG');
  const twee = await Promise.all([1, 2].map(() => f.post('/api/mob/ritkosten/betaal', { ref: weg.ref, centen: 800 }, lid.token)));
  assert.deepEqual(twee.map(r => r.status), [200, 200]); assert.equal(await saldo(), voor - 800);
  assert.equal((await f.post('/api/supplier/mob/ritkosten/vervalt', { ref: weg.ref }, taxi)).status, 400, 'zonder reden niet');
  for (const _ of [1, 2]) await f.ok('/api/supplier/mob/ritkosten/vervalt', { ref: weg.ref, reden: 'U stond er wel' }, taxi);
  assert.equal(await saldo(), voor); assert.equal((await mijn(weg.ref)).ritkosten.stand, 'terug');

  await stap(later.ref, 'no-show');
  await f.ok('/api/supplier/mob/ritkosten/vervalt', { ref: later.ref, reden: 'Laat maar' }, taxi);
  assert.equal((await f.post('/api/mob/ritkosten/betaal', { ref: later.ref, centen: 800 }, lid.token)).status, 409, 'vervallen is niets meer te betalen');

  for (const _ of [1, 2]) await f.ok('/api/supplier/ride/status', { ref: appWeg.ref, status: 'niet-gekomen' }, taxi);
  assert.equal(await saldo(), voor + appWeg.quote * 100 - 800, 'app-rit: de rest terug');
  assert.equal((await mijn(appWeg.opdrachtRef)).status, 'no-show');
  await f.ok('/api/service/klacht', { soort: 'ride', ref: appWeg.ref, tekst: 'De chauffeur stond bij het verkeerde hotel.' }, lid.token);
});

test('met een open bedrag kan een nieuwe rit pas na betaling, ook uit de ledenapp', async () => {
  await f.herstart();
  const mis = await rit(null, ['onderweg', 'aangekomen']);
  await f.herstart({ RTG_KLOK: '+8m' });
  assert.equal((await stap(mis.ref, 'no-show')).status, 200);
  const nee = await f.post('/api/mob/vraag', { ...lijf, ritkosten: AF }, lid.token);
  assert.deepEqual([nee.status, nee.body.code, nee.body.open.ref, nee.body.open.centen], [409, 'RITKOSTEN_OPEN', mis.ref, 800]);
  assert.match(nee.body.error, /€\s8,00 open voor niet komen opdagen.*Betaal dat eerst/);
  const voor = (await f.ok('/api/mob/mijn', {}, lid.token)).ritten.length;
  const app = await f.post('/api/ride/request', { supplierCode: 'MKKX', toCode: 'KIKUNOI', ritkosten: AF }, lid.token);
  assert.deepEqual([app.status, app.body.code], [409, 'RITKOSTEN_OPEN']);
  assert.equal((await f.ok('/api/mob/mijn', {}, lid.token)).ritten.length, voor, 'er is niets aangemaakt');
  assert.notEqual((await f.post('/api/mob/vraag', { ...lijf, ritkosten: AF }, ander.token)).body.code, 'RITKOSTEN_OPEN', 'een ander lid merkt er niets van');
  await f.ok('/api/mob/ritkosten/betaal', { ref: mis.ref, centen: 800 }, lid.token);
  await rit();
});

test('zorg- en schoolritten gaan door met een open bedrag, hooguit twee per dag', () => {
  const op = (dag, ritsoort, status = 'aangevraagd') => ({ reiziger: 'k', ritsoort, status, vertrekWens: dag + 'T09:00', gemaakt: '2027-02-01T08:00:00Z' });
  const schuld = { ref: 'R1', reiziger: 'k', vervoerder: 'Z', ritsoort: 'direct', status: 'no-show', ritKosten: { soort: 'noshow', centen: 800, stand: 'open', at: '2027-01-01T12:00:00Z' } };
  const lijst = [schuld, op('2027-02-10', 'school'), op('2027-02-10', 'medisch', 'geannuleerd')];
  let binnen = false;
  const { ritKostenOpen } = require('../server/kern/mobiliteit/ritopen')({ opslag: { lees: () => lijst }, findSupplier: () => ({ name: 'Taxi Z' }),
    ritKostenOntving: () => binnen, ritKostenBetaald: o => { o.ritKosten.stand = 'betaald'; } });
  const vraag = (ritsoort, dag, key = 'k') => ritKostenOpen(key, { ritsoort, vertrek: dag + 'T15:00' });
  assert.equal(vraag('direct', '2027-02-10').code, 'RITKOSTEN_OPEN');
  assert.equal(vraag('school', '2027-02-10'), null, 'de terugrit');
  lijst.push(op('2027-02-10', 'medisch'));
  assert.match(vraag('school', '2027-02-10').error, /hooguit 2 zorg- of schoolritten per dag/);
  assert.equal(vraag('school', '2027-02-11'), null, 'de volgende dag weer');
  assert.equal(vraag('direct', '2027-02-10', 'ander'), null);
  assert.equal(ritKostenOpen(null, {}), null, 'een telefoonboeking heeft geen reiziger');
  binnen = true;
  assert.equal(vraag('direct', '2027-02-10'), null, 'het geld was al binnen'); assert.equal(schuld.ritKosten.stand, 'betaald');
});

test('betaalt niemand: een herinnering na een week, en het bedrag blijft open staan', () => {
  const nu = Date.parse('2027-02-10T12:00:00Z'), o = { ref: 'R1', reiziger: 'k', vervoerder: 'Z', status: 'no-show', ritKosten: { soort: 'noshow', centen: 800, stand: 'open', at: new Date(nu - 8 * 864e5).toISOString() } };
  const post = [];
  const ctx = { opslag: { lees: () => [o] }, nu: () => new Date(nu).toISOString(), save() {}, reizigerHoort: (x, s, t) => post.push('lid ' + t), vervoerderHoort: (z, k, t) => post.push(z + ' ' + t), ritRoute: () => 'A naar B', schoon: String, findSupplier() {}, opdrachtMet: () => o, logActivity() {} };
  const { ritKostenRonde } = require('../server/kern/mobiliteit/ritkosten-einde')(ctx, { ontving: () => false, legRitBetaald() {}, klok: () => nu });
  assert.equal(ritKostenRonde(), 1); assert.equal(ritKostenRonde(), 0, 'een herinnering');
  o.ritKosten.at = new Date(nu - 31 * 864e5).toISOString();
  assert.equal(ritKostenRonde(), 0);
  assert.equal(o.ritKosten.stand, 'open'); assert.equal(post.length, 1); assert.match(post[0], /^lid .*Een nieuwe rit kan pas na betaling/);
});
