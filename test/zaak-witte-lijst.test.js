/* WAT EEN ZAAK VAN EEN VERVANGENDE AANVRAAG TE ZIEN KRIJGT.

   Verschuift een reis, dan vraagt RTG een andere kamer of tafel aan
   (kern/verblijf/vervang.js, kern/ervaring/tafel-vervang.js). Die nieuwe
   aanvraag draagt wat RTG nodig heeft om na een nee door te zoeken: het maximum
   van de gast, wie er al nee zei en welke boeking hij vervangt. Een hotel dat dat
   maximum ziet, weet wat het kan vragen; een restaurant dat leest wie er nee zei,
   weet dat het derde keus is; en de klantsleutel hoort nooit bij een zaak.

   Hier krijgt een zaak eerst een nee-geschiedenis en daarna elke handeling die
   zij heeft: beslissen, inchecken, uitchecken, no-show, de tafelplanning, een
   tafel toewijzen, de komst, een andere tijd, doorzetten, het dossier en de
   Zaakdoos. Geen enkel antwoord mag meer dragen dan haar eigen bord.

   DE AANVRAAG ZELF HOUDT ZIJN VELDEN, en ook dat staat hier: wie ze van de rij
   veegt in plaats van uit het antwoord, maakt het doorzoeken na een nee stuk.

   Draai los: node --test test/zaak-witte-lijst.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');
const { kloonVoorZaak } = require('../server/kern/zaakdoos/kloon');
const { maakZaakRegister } = require('../server/kern/zaakcommand/register');
const { dossier } = require('../server/kern/command/object');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const S = { key: 'user-lid-77', tier: 'rtg' };
const VAN_RTG = ['vervangMax', 'vervangGeweigerd', 'vervangt', 'customerKey'];

/* De keuring van een antwoord aan een zaak: geen van de velden, en ook de waarden
   zelf nergens (een lijst met veldnamen mist een veld dat straks anders heet). Een
   bedrag telt alleen als los getal: in een willekeurig nummer kan 30300 ook staan. */
function keur(wat, antwoord, waarden) {
  assert.ok(antwoord && !antwoord.error, wat + ': ' + JSON.stringify(antwoord));
  const plat = JSON.stringify(antwoord);
  for (const veld of VAN_RTG) assert.ok(!plat.includes('"' + veld + '"'), wat + ' geeft ' + veld + ' aan de zaak: ' + plat.slice(0, 400));
  for (const [naam, waarde] of Object.entries(waarden || {})) {
    assert.ok(waarde, naam + ' is leeg; dan keurt deze regel niets');
    const staatErin = typeof waarde === 'number' ? new RegExp('\\b' + waarde + '\\b').test(plat) : plat.includes(waarde);
    assert.ok(!staatErin, wat + ' geeft ' + naam + ' aan de zaak: ' + plat.slice(0, 400));
  }
  return antwoord;
}

/* Twee huizen verder: A zegt nee, B krijgt de vraag. */
function hotels() {
  const huis = (code, price) => ({ code, name: 'Huis ' + code, type: 'hotel', city: 'Porto',
    rooms: [{ id: 'r', name: 'Kamer', price, available: true }], doors: [{ id: 'deur-' + code, name: 'Kamer' }] });
  const zaken = [huis('A', 101), huis('B', 95), huis('C', 90)], live = [];
  const db = { data: { verblijven: [], suppliers: zaken, posSales: {} } }, stil = () => {};
  const v = require('../server/kern/verblijf')({ db, save: stil, crypto, schoon: (x, n) => String(x || '').slice(0, n),
    findSupplier: c => zaken.find(s => s.code === c), notify: stil, sseToCustomer: stil,
    notifySupplier: (code, m) => live.push([code, m]), sseToSupplier: (code, e, d) => live.push([code, e, d]) });
  const zaak = code => zaken.find(z => z.code === code);
  const oud = v.verblijfBoek(S, 'Zwaluw', { supplierCode: 'A', roomId: 'r', aankomst: dag(5), vertrek: dag(8), notitie: 'allergie' }).verblijf;
  v.verblijfBeslis(zaak('A'), oud.id, 'bevestig');
  const o = v.verblijfHerstel.opties(S.key, oud.id, dag(6), dag(9))[0];
  assert.equal(v.verblijfHerstel.vraag(S, { kenmerk: oud.id, keuze: o.keuze, totaal: o.totaal, van: o.van, tot: o.tot }).ok, true);
  const open = () => db.data.verblijven.find(x => x.vervangt === oud.id && x.status === 'aangevraagd');
  // 3 nachten van 101 euro: het maximum in centen; 'A:r' is de kamer die nee zei
  const weg = { 'het maximum': 30300, 'wie al nee zei': 'A:r', 'het oude boekingsnummer': oud.id, 'de klantsleutel': S.key };
  return { v, db, zaak, oud, open, live, weg };
}

test('een hotel ziet op elke handeling precies haar eigen bord, en nooit het maximum of wie al nee zei', async () => {
  const w = hotels(), eerst = w.open();
  assert.equal(eerst.supplierCode, 'A');
  keur('het nee van A', w.v.verblijfBeslis(w.zaak('A'), eerst.id, 'weiger'), w.weg);

  const n = w.open(), B = w.zaak('B');
  assert.deepEqual([n.supplierCode, n.vervangMax, n.vervangGeweigerd, n.vervangt], ['B', 30300, ['A:r'], w.oud.id],
    'RTG houdt op de aanvraag wat het nodig heeft om door te zoeken');
  const bord = keur('het receptiebord', w.v.receptie(B), w.weg).aanvragen[0];
  assert.equal(bord.codenaam, 'Zwaluw');
  const zelfde = (wat, r) => { assert.deepEqual(Object.keys(r.verblijf), Object.keys(bord), wat + ' geeft dezelfde velden als het bord'); return r.verblijf; };

  assert.equal(zelfde('beslissen', keur('beslissen', w.v.verblijfBeslis(B, n.id, 'bevestig'), w.weg)).status, 'bevestigd');
  assert.equal(w.oud.status, 'geannuleerd', 'na het ja vervalt de oude kamer nog steeds');
  const inn = zelfde('inchecken', keur('inchecken', w.v.verblijfCheckin(B, n.id, 'Balie'), w.weg));
  assert.deepEqual([inn.status, inn.deurId, inn.openLast], ['ingecheckt', 'deur-B', 285], 'de balie ziet welke deur open mag en wat er op de kamer staat');
  // uitchecken wacht sinds de zakelijke verblijven op de factuur, dus het antwoord is een belofte
  assert.equal((await w.v.verblijfCheckout(B, n.id)).openLast, 285, 'eerst de rekening');
  for (const s of w.db.data.posSales.B) s.settled = true;
  assert.equal(zelfde('uitchecken', keur('uitchecken', await w.v.verblijfCheckout(B, n.id), w.weg)).status, 'uitgecheckt');

  const x = hotels(); x.v.verblijfBeslis(x.zaak('A'), x.open().id, 'weiger');
  const weg = x.open(); x.v.verblijfBeslis(x.zaak('B'), weg.id, 'bevestig'); weg.aankomst = dag(-1);
  assert.equal(zelfde('no-show', keur('no-show', x.v.verblijfNoShow(x.zaak('B'), weg.id), x.weg)).status, 'no-show');
  for (const bericht of [...w.live, ...x.live]) keur('een live-bericht', bericht, { 'wie al nee zei': 'A:r', 'de klantsleutel': S.key });
});

/* Drie restaurants in dezelfde plaats, of (met `data`) de kopie van een zaak op haar Zaakdoos. */
function eten(data) {
  const huis = code => ({ code, name: 'Eet ' + code, type: 'restaurant', city: 'Porto',
    tables: [{ name: 'T1', seats: 4, status: 'vrij' }, { name: 'T2', seats: 4, status: 'vrij' }] });
  const db = { data: data || { suppliers: [huis('ETEN-A'), huis('ETEN-B'), huis('ETEN-C')], reserveringen: [], posSales: {} } };
  const zaken = db.data.suppliers, live = [], stil = () => {}, nu = () => new Date().toISOString();
  const ctx = { db, save: stil, crypto, findSupplier: c => zaken.find(s => s.code === c), notify: stil, sseToCustomer: stil, sseToOffice: stil,
    notifySupplier: (code, m) => live.push([code, m]), sseToSupplier: (code, e, d) => live.push([code, e, d]),
    id: () => crypto.randomBytes(4).toString('hex'), nu, vandaag: () => dag(0), reserveringen: () => db.data.reserveringen };
  const t = require('../server/kern/ervaring/tafels')(ctx), u = require('../server/kern/ervaring/tafeluitzondering')(ctx);
  const zaak = code => zaken.find(z => z.code === code), manager = { name: 'Chef', staffId: 'S-1', manager: true };
  const beslis = (code, id, actie) => t.beslisReservering(zaak(code), id, actie, { request: { id: 'REQ-' + id }, actor: manager });
  /* Een vaste tafel bij A, de reis een dag later, en A zegt nee: B is aan zet. */
  function vervanger(tijd) {
    const oud = t.reserveerTafel(S, 'Zwaluw', { supplierCode: 'ETEN-A', datum: dag(5), tijd, personen: 2, notitie: 'bij het raam' }).reservering;
    beslis('ETEN-A', oud.id, 'bevestig');
    assert.equal(t.tafelHerstel.vraag(S, { kenmerk: oud.id, keuze: 'ETEN-A', van: dag(6) }).ok, true);
    const open = () => db.data.reserveringen.find(x => x.vervangt === oud.id && x.status === 'aangevraagd');
    const weg = { 'het oude boekingsnummer': oud.id, 'de klantsleutel': S.key };
    const nee = keur('het nee van A', beslis('ETEN-A', open().id, 'weiger'), weg);
    assert.equal(nee.reservering.status, 'geweigerd');
    const n = open();
    assert.deepEqual([n.supplierCode, n.vervangGeweigerd, n.vervangt], ['ETEN-B', ['ETEN-A'], oud.id], 'RTG houdt op de aanvraag wat het nodig heeft');
    return { oud, n, open, weg: Object.assign({ 'wie al nee zei': 'ETEN-A' }, weg) };
  }
  return { db, t, u, zaak, manager, beslis, vervanger, live };
}

test('een restaurant ziet in de tafelplanning en op elke handeling de aanvraag, en niet wat RTG erbij bewaart', () => {
  const w = eten(), B = w.zaak('ETEN-B'), { oud, n, open, weg } = w.vervanger('20:00');

  const plan = keur('de tafelplanning', w.t.tafelplanning(B, dag(6)), weg);
  assert.deepEqual(plan.reserveringen.map(r => [r.id, r.customerCodename, r.tijd, r.personen, r.status]), [[n.id, 'Zwaluw', '20:00', 2, 'aangevraagd']]);
  const door = keur('doorzetten', w.u.doorzetten(B, { name: 'Loper' }, n.id, { reden: 'de zaal is bijna vol' }), weg);
  assert.equal(door.reservering.doorgezet.reden, 'de zaal is bijna vol', 'wat de zaak er zelf op zette ziet ze wel');
  keur('nog eens doorzetten', w.u.doorzetten(B, { name: 'Loper' }, n.id, { reden: 'weer' }), weg);
  assert.equal(keur('beslissen', w.beslis('ETEN-B', n.id, 'bevestig'), weg).reservering.status, 'bevestigd');
  assert.equal(oud.status, 'geannuleerd', 'na het ja vervalt de oude tafel nog steeds');
  assert.equal(keur('een tafel toewijzen', w.t.reserveringTafel(B, n.id, 'T1'), weg).reservering.tafel, 'T1');
  assert.equal(keur('de komst', w.t.reserveringKomst(B, n.id, 'aangekomen'), weg).reservering.status, 'aangekomen');
  assert.equal(keur('het vertrek', w.t.reserveringKomst(B, n.id, 'vertrokken'), weg).reservering.status, 'afgerond');
  assert.equal(keur('een walk-in', w.t.walkIn(B, 'T2', 3, 'Loper'), weg).reservering.personen, 3);

  // ook B zegt nee: C hoort niet dat ze het derde adres is, ook niet via het dossier in Zaak Command
  const later = w.vervanger('18:00'); w.beslis('ETEN-B', later.n.id, 'weiger');
  const c = later.open(), C = w.zaak('ETEN-C'), nooit = Object.assign({ 'ook B zei nee': 'ETEN-B' }, later.weg);
  assert.deepEqual([c.supplierCode, c.vervangGeweigerd], ['ETEN-C', ['ETEN-A', 'ETEN-B']]);
  keur('het dossier', dossier(maakZaakRegister('ETEN-C', () => C, { leiding: true }), w.db, 'reservering', c.id, { journaal: { overObject: () => [] } }), nooit);

  // de kopie op de Zaakdoos draagt hetzelfde, en valt de lijn weg dan werkt de zaak daar gewoon op door
  const kloon = keur('de Zaakdoos', kloonVoorZaak(w.db.data, 'ETEN-C').data, nooit), doos = eten(kloon);
  assert.deepEqual(kloon.reserveringen.map(r => [r.id, r.customerCodename]), [[c.id, 'Zwaluw']]);
  assert.equal(doos.beslis('ETEN-C', c.id, 'bevestig').reservering.status, 'bevestigd');
  assert.equal(doos.t.reserveringTafel(doos.zaak('ETEN-C'), c.id, 'T1').reservering.tafel, 'T1');
  assert.equal(doos.t.reserveringKomst(doos.zaak('ETEN-C'), c.id, 'aangekomen').reservering.status, 'aangekomen');

  const bod = keur('een andere tijd', w.u.tegenvoorstel(C, w.manager, c.id, { tijd: '19:15' }), nooit).reservering;
  assert.deepEqual([bod.gevraagdeTijd, bod.tijd, bod.tegenvoorstel.tijd], ['18:00', '19:15', '19:15']);
  const antwoord = w.u.tegenvoorstelAntwoord(S.key, c.id, true).reservering;
  assert.deepEqual([antwoord.status, antwoord.vervangt], ['bevestigd', later.oud.id], 'het lid zelf krijgt zijn eigen reservering heel');
  for (const bericht of w.live) keur('een live-bericht', bericht, { 'de klantsleutel': S.key });
});

test('over HTTP: een nee, een vervanger, en geen enkele zaakroute geeft meer dan het bord', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-witte-lijst-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
    body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (...a) => { const r = await post(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
  const inlog = async code => { const m = (await goed('/api/supplier/roster', { code })).staff.find(x => x.role === 'manager'); return (await goed('/api/supplier/login', { code, staffId: m.id, pin: '1234' })).token; };
  try {
    const u = String(Date.now()).slice(-8), mail = 'wl' + u + '@x.nl', ops = await inlog('LUCHT');
    const lid = (await goed('/api/auth/register', { name: 'Reiziger', email: mail, phone: '06' + u, password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', pasApp: 'rtg' })).token;
    maakBetaaldRtgTestaccount(TMP, mail);
    const vluchten = [];
    for (const [nummer, d] of [['RT901', 5], ['RT902', 6]]) {
      const v = (await goed('/api/lucht/vlucht/maak', { nummer, soort: 'vertrek', bestemming: 'Ibiza', datum: dag(d), tijd: '15:00' }, ops)).vlucht;   // waar ook het hotel en het restaurant staan
      await goed('/api/lucht/verkoop/zet', { id: v.id, stoelen: 10, prijs: 12900 }, ops); vluchten.push(v);
    }
    await goed('/api/onboarding/paspoort', { nummer: 'NX1234567', vervaldatum: '2036-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1990-05-05' }, lid);
    const kenmerk = (await goed('/api/member/vluchten/bord', {}, lid)).vluchten.find(x => x.id === vluchten[0].id).verkoop.kenmerk;
    const order = (await goed('/api/member/vluchten/order/maak', { id: vluchten[0].id, aantal: 1, prijs: 12900, kenmerk, idem: 'wl-1' }, lid)).order;
    const kamer = (await goed('/api/verblijf', { supplierCode: 'HOSHI', roomId: 'r1', aankomst: dag(5), vertrek: dag(7), personen: 2 }, lid)).verblijf;
    const tafel = (await goed('/api/reserveer', { supplierCode: 'KIKUNOI', datum: dag(5), tijd: '20:00', personen: 2 }, lid)).reservering;
    const hotel = await inlog('HOSHI'), eet = await inlog('KIKUNOI');
    keur('de eerste kamer', await goed('/api/supplier/verblijf/beslis', { id: kamer.id, actie: 'bevestig' }, hotel), { 'de klantsleutel': kamer.customerKey });
    keur('de eerste tafel', await goed('/api/supplier/reservering/beslis', { id: tafel.id, action: 'bevestig' }, eet), { 'de klantsleutel': tafel.customerKey });

    // de vlucht een dag later: het lid gaat akkoord en RTG vraagt de kamer en de tafel aan
    const wissel = { id: order.id, soort: 'verplaats', vluchtId: vluchten[1].id }, v = (await goed('/api/member/vluchten/order/voorstel', wissel, lid)).voorstel;
    const vervang = v.gevolgen.regels.map(r => r.vervang).filter(Boolean); assert.equal(vervang.length, 2, JSON.stringify(v.gevolgen));
    const na = await goed('/api/member/vluchten/order/wijzig', Object.assign({ versie: v.versie, verschil: v.verschil, bijkomend: v.gevolgen.bijkomend, kenmerk: v.kenmerk, vervang, idem: 'wl-2' }, wissel), lid);
    assert.deepEqual(na.vervangen.mislukt, []);
    const weg = { 'het oude kamernummer': kamer.id, 'het oude tafelnummer': tafel.id, 'de klantsleutel': kamer.customerKey };

    // de kamer: nee, nee, en dan een ander huis dat ja zegt en incheckt
    const nieuw = async () => (await goed('/api/verblijf/mijn', {}, lid)).verblijven.find(x => x.status === 'aangevraagd');
    let n = await nieuw(), keren = 0, max = n.vervangMax;
    assert.ok(max >= 156000, 'het maximum staat op de aanvraag');
    while (n.supplierCode === 'HOSHI' && keren++ < 5) { keur('weigeren', await goed('/api/supplier/verblijf/beslis', { id: n.id, actie: 'weiger' }, hotel), Object.assign({ 'het maximum': max }, weg)); n = await nieuw(); }
    assert.ok(keren >= 1 && n.vervangGeweigerd.length === keren, 'de vervanger draagt wie er al nee zei');
    const balie = await inlog(n.supplierCode), geheim = Object.assign({ 'het maximum': max, 'wie al nee zei': 'HOSHI:' }, weg);
    keur('het receptiebord', await goed('/api/supplier/receptie', {}, balie), geheim);
    keur('beslissen', await goed('/api/supplier/verblijf/beslis', { id: n.id, actie: 'bevestig' }, balie), geheim);
    const inn = keur('inchecken', await goed('/api/supplier/verblijf/checkin', { id: n.id }, balie), geheim);
    assert.equal(inn.verblijf.status, 'ingecheckt');

    // de tafel: het bord van de zaak (daar staat ook de oude tafel zelf nog op), de planning, het dossier en de handelingen
    const t = (await goed('/api/reserveringen/mijn', {}, lid)).reserveringen.find(x => x.status === 'aangevraagd');
    assert.equal(t.vervangt, tafel.id);
    const bord = keur('het bord van de zaak', (await goed('/api/supplier/state', {}, eet)).state.reserveringen);
    assert.equal(keur('de aanvraag op het bord', bord.find(r => r.id === t.id), weg).customerCodename, t.customerCodename);
    keur('de tafelplanning', await goed('/api/supplier/tafelplan', { datum: dag(6) }, eet), weg);
    keur('het dossier', (await goed('/api/supplier/command/object', { type: 'reservering', id: t.id }, eet)).feiten, weg);
    keur('doorzetten', await goed('/api/supplier/reservering/doorzetten', { id: t.id, reden: 'te vol' }, eet), weg);
    keur('beslissen', await goed('/api/supplier/reservering/beslis', { id: t.id, action: 'bevestig' }, eet), weg);
    const vrij = (await goed('/api/supplier/state', {}, eet)).state.tables[0].name;
    keur('een tafel toewijzen', await goed('/api/supplier/reservering/tafel', { id: t.id, tafel: vrij }, eet), weg);
    keur('de komst', await goed('/api/supplier/reservering/komst', { id: t.id, actie: 'aangekomen' }, eet), weg);
  } finally { await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});
