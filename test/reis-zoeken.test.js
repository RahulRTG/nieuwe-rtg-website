/* ZOEKEN MET OVERSTAPPEN, NAGEREKEND (kern/luchthaven/verbinding-zoek.js en wat
   eromheen beslist). De zoeker snoeit: hij bewaart niet elke route. Wat hier
   bewezen wordt:
   - snoeien kost geen kwaliteit: in honderden willekeurige werelden wijst hij
     dezelfde goedkoopste, snelste, comfortabelste en betrouwbaarste route aan
     als uitputtend zoeken, en nooit een route die niet kan;
   - zoeken schrijft niets;
   - een terugreis past bij de heenreis die het lid koos;
   - wat een rit of kaartje doet als de vlucht anders wordt, met de marges van
     het plan (kern/mobiliteit/heelreis-besluit.js);
   - "haal ik het" en "wat zijn mijn rechten" liegen niet bij een gemiste overstap;
   - de deuren: geen verzonnen dag op het bord, geen andere plek na de verkoop.
   Draai los: node --test test/reis-zoeken.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakLuchthaven } = require('../server/kern/luchthaven');
const V = require('../server/kern/luchthaven/verbinding');
const Z = require('../server/kern/luchthaven/verbinding-zoek');
const B = require('../server/kern/luchthaven/verbinding-beeld');
const { besluit } = require('../server/kern/mobiliteit/heelreis-besluit');
const { merk } = require('../server/kern/mobiliteit/heelreis-plan');
const { opTijd, rechten } = require('../server/kern/luchthaven/reisinfo-overstap');
const { weegTerug } = require('../server/kern/luchthaven/gevolgen-terug');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const S = key => ({ key });
const plek = (label, meer) => Object.assign({ label, lat: 40, lng: 1 }, meer);
let teller = 0;

function wereld() {
  const db = { data: {} };
  let rij = Promise.resolve();
  const bewerkCollectie = (naam, fn) => (rij = rij.catch(() => {}).then(async () => { await null; const k = structuredClone(db.data[naam] || {}), uit = fn(k); db.data[naam] = k; return uit; }));
  const { lucht } = maakLuchthaven({ db, save() {}, bewerkCollectie, crypto, visumtaakVan: () => null,
    kern: () => ({ reiswereld: { komend: () => ({ komend: [], stil: [] }) }, ervaringLid: { agendaVoor: () => ({ dagen: [] }) }, agenda: { lijst: () => [] }, reiswijzer: () => ({ status: 404 }), notify() {},
      mobiliteitReis: { heelGevolg: () => ({ regels: [], bijkomend: 0 }), heelVolg: async () => ({ verzet: 0, mislukt: [] }) } }) });
  const goed = r => { assert.ok(r.ok, JSON.stringify(r)); return r; };
  const weg = async (nummer, naar, d, tijd, minuten, m = {}) => { const v = goed(lucht.vluchtMaak('t', { nummer, bestemming: naar, datum: dag(d), tijd })).vlucht;
    goed(await lucht.verkoopZet('t', v.id, Object.assign({ stoelen: 50, prijs: 10000, aankomst: plek(naar, { minuten }) }, m))); return v.id; };
  const tussen = async (nummer, van, naar, d, tijd, minuten, m = {}) => goed(await lucht.eldersMaak('t', Object.assign({ nummer, bestemming: naar, datum: dag(d), tijd, stoelen: 50, prijs: 10000,
    vertrek: plek(van, { plaats: van }), aankomst: plek(naar, { minuten }) }, m))).vluchtId;
  const thuis = async (nummer, van, d, tijd, minuten) => { const v = goed(lucht.vluchtMaak('t', { nummer, soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(d), tijd })).vlucht;
    goed(await lucht.verkoopZet('t', v.id, { stoelen: 50, prijs: 10000, vertrek: plek(van, { plaats: van, minuten }) })); return v.id; };
  const maak = (key, id, prijs) => lucht.orderMaak(S(key), 'C ' + key, { id, aantal: 1, prijs, idem: 'zk-' + (++teller) });
  return { db, lucht, goed, weg, tussen, thuis, maak, zoek: b => lucht.reisZoek(S('z'), b) };
}

/* Een vaste toevalsbron, zodat een gezakte wereld opnieuw te draaien is. */
function toeval(zaad) { let z = zaad; return n => { z = (z + 0x6D2B79F5) | 0; let t = Math.imul(z ^ (z >>> 15), 1 | z); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; }; }

test('snoeien kost geen kwaliteit: dezelfde vier beste routes als uitputtend zoeken, en nooit een route die niet kan', () => {
  const veld = { goedkoopst: 'prijs', snelst: 'duur', comfortabelst: 'comfort', betrouwbaarst: 'risico' };
  let werelden = 0, meeste = 0;
  for (let zaad = 1; zaad <= 45; zaad++) {
    const r = toeval(zaad * 7919), P = ['P1', 'P2', 'P3', 'P4', 'P5'], l = { vluchten: [], boekingen: [], orders: [] };
    for (let i = 0, n = 60 + r(50); i < n; i++) {
      const van = r(3) ? P[r(5)] : V.VELD, naar = P[r(5)]; if (van === naar) continue;
      l.vluchten.push({ id: 'v' + i, nummer: 'N' + i, soort: van === V.VELD ? 'vertrek' : 'elders', status: 'gepland', bestemming: naar, datum: '2099-03-1' + r(3), tijd: String(r(24)).padStart(2, '0') + ':' + ['00', '20', '40'][r(3)],
        verkoop: { stoelen: 9, prijs: (1 + r(20)) * 1000, airline: ['A', 'B', 'C'][r(3)], samen: r(4) ? null : 'S', minOverstap: r(5) ? 0 : r(4) * 60,
          aankomst: { label: naar + (r(5) ? '' : ' Zuid'), lat: 1, lng: 1 + (r(5) ? 0 : 9), minuten: 60 + r(8) * 30 }, vertrek: { plaats: van, label: van + (r(5) ? '' : ' Zuid'), lat: 1, lng: 1 } } });
    }
    const stukken = l.vluchten.map(V.stuk), alles = [];
    (function loop(rij) {
      const x = rij[rij.length - 1];
      if (rij.length && x.naar === 'P5') { alles.push({ id: rij.map(q => q.id).join('+'), vluchten: rij.map(q => q.v), stukken: rij.slice() }); return; }
      if (rij.length >= V.MAX_VLUCHTEN || alles.length > 20000) return;
      for (const y of stukken) if (!rij.length ? y.van === V.VELD : V.norm(y.van) === V.norm(x.naar)) { const c = rij.concat(y); if (V.klopt({ stukken: c })) loop(c); }
    })([]);
    if (!alles.length || alles.length > 20000) continue;
    werelden++; meeste = Math.max(meeste, alles.length);
    const gevonden = Z.zoek(l, { van: V.VELD, naar: 'P5', past: () => true });
    for (const g of gevonden) assert.ok(alles.some(a => a.id === g.id), 'wereld ' + zaad + ': ' + g.id + ' kan niet');
    const kA = B.keuzes(alles), kG = B.keuzes(gevonden), maat = (rij, id) => B.maten(rij.find(x => x.id === id));
    for (const k in veld) if (kA[k]) assert.equal(kG[k] && maat(gevonden, kG[k])[veld[k]], maat(alles, kA[k])[veld[k]], 'wereld ' + zaad + ': ' + k);
  }
  assert.ok(werelden >= 25 && meeste >= 50, 'de werelden moeten iets te kiezen geven: ' + werelden + ' werelden, hoogstens ' + meeste + ' routes');
});

test('zoeken schrijft niets, en een terugreis past bij de heenreis die het lid koos', async () => {
  const w = wereld(), vroeg = await w.weg('H1', 'Porto', 5, '08:00', 120), laat = await w.weg('H2', 'Porto', 5, '18:00', 120);
  const t1 = await w.thuis('T1', 'Porto', 5, '14:00', 120), t2 = await w.thuis('T2', 'Porto', 5, '23:30', 120), voor = JSON.stringify(w.db.data);
  const los = await w.zoek({ naar: 'Porto', datum: dag(5), terugDatum: dag(5) });
  assert.deepEqual(los.terug.routes.map(x => x.id), [t1, t2], 'zonder keuze: alles van die dag');
  assert.deepEqual((await w.zoek({ naar: 'Porto', datum: dag(5), terugDatum: dag(5), heenId: vroeg })).terug.routes.map(x => x.id), [t1, t2]);
  assert.deepEqual((await w.zoek({ naar: 'Porto', datum: dag(5), terugDatum: dag(5), heenId: laat })).terug.routes.map(x => x.id), [t2], 'wat vertrekt voor u er bent valt af');
  assert.equal((await w.zoek({ naar: 'Porto', datum: dag(5), terugDatum: dag(5), heenId: 'bestaat-niet' })).status, 404);
  assert.equal(JSON.stringify(w.db.data), voor, 'zoeken laat geen spoor na');
  assert.match((await w.maak('x', laat, 10000, {})).order.id, /^or_/);
  w.goed(await w.lucht.orderMaak(S('h'), 'C h', { id: vroeg, aantal: 1, prijs: 10000, idem: 'zk-hr', bron: 'heelreis:hr12ab' })); w.goed(await w.lucht.orderMaak(S('v'), 'C v', { id: vroeg, aantal: 1, prijs: 10000, idem: 'zk-vals', bron: 'kantoor' }));
  assert.deepEqual(w.db.data.luchthaven.orders.map(o => o.bron || null).sort(), ['heelreis:hr12ab', null, null].sort(), 'alleen een hele reis staat als bron op een order');
  assert.equal((await w.lucht.orderMaak(S('y'), 'C y', { id: laat, terugId: t1, aantal: 1, prijs: 20000, idem: 'zk-terug' })).status, 409, 'een terugreis voor de aankomst boekt niet');
});

test('de deuren van het boeken: een lus, een te korte overstap, te lang wachten en losse vluchten', async () => {
  const w = wereld(), a = await w.weg('A', 'Lyon', 5, '08:00', 60), kort = await w.tussen('B', 'Lyon', 'Rome', 5, '09:30', 60), ruim = await w.tussen('C', 'Lyon', 'Rome', 5, '11:30', 60);
  const dagLater = await w.tussen('D', 'Lyon', 'Rome', 6, '10:00', 60), lus = await w.tussen('E', 'Rome', 'Lyon', 5, '15:00', 60), elders = await w.tussen('F', 'Wenen', 'Rome', 5, '13:00', 60);
  const weiger = async id => { const r = await w.maak('k' + (++teller), id, 20000); assert.ok(r.error && r.status >= 400, id + ' hoort niet te boeken'); };
  await weiger(a + '+' + kort); await weiger(a + '+' + dagLater); await weiger(a + '+' + elders); await weiger(a + '+' + ruim + '+' + lus);
  assert.equal(w.db.data.luchthaven.boekingen.length, 0, 'een geweigerde reis laat geen plaats achter');
  const routes = (await w.zoek({ naar: 'Rome', datum: dag(5) })).heen.routes.map(x => x.id);
  assert.deepEqual(routes, [a + '+' + ruim], 'zoeken biedt alleen aan wat ook te boeken is');
  assert.equal(w.goed(await w.maak('x', a + '+' + ruim, 20000)).order.totaal, 20000);
});

test('de deuren van de verkoop: een bestaande dag op het bord, en na de eerste plaats geen andere plek', async () => {
  const w = wereld(), maak = b => w.lucht.vluchtMaak('t', Object.assign({ nummer: 'X1', bestemming: 'Porto', tijd: '10:00' }, b));
  assert.equal(maak({ datum: '2099-02-31' }).status, 400); assert.equal(maak({ datum: dag(-1) }).status, 400); assert.equal(maak({ datum: dag(3), tijd: '25:00' }).status, 400);
  const id = await w.weg('X2', 'Porto', 5, '10:00', 120); w.goed(await w.maak('x', id, 10000));
  const zet = m => w.lucht.verkoopZet('t', id, Object.assign({ stoelen: 50, prijs: 10000, aankomst: plek('Porto', { minuten: 120 }) }, m));
  assert.equal((await zet({ aankomst: plek('Lissabon', { minuten: 120 }) })).status, 409, 'een andere stad na de verkoop');
  assert.equal((await zet({ aankomst: plek('Porto', { minuten: 300 }) })).status, 409, 'een andere reisduur na de verkoop');
  assert.equal((await zet({ prijs: 12000 })).ok, true, 'de prijs voor nieuwe kopers mag wel');
});

test('een rit bij een andere vlucht: op naam gevonden, met de marge van het plan, en eerlijk als het niet meer kan', () => {
  const uur = n => new Date(Date.UTC(2099, 2, 10, 0, 0) + n * 3600000).toISOString();
  const w1 = { plaats: 'Londen', van: { label: 'Heathrow' }, naar: { label: 'Gatwick' }, landt: uur(10), vertrekt: uur(14) };
  const rit = { kant: 'over-0', wissel: merk(w1), anker: uur(10), vertrekAt: uur(10.5), minuten: 60 }, r = { vertrekAt: uur(6), aankomstAt: uur(18) };
  assert.equal(besluit(r, rit, { wissels: [w1] }).doe, 'blijft');
  const later = Object.assign({}, w1, { landt: uur(11), vertrekt: uur(15) });
  assert.deepEqual([besluit(r, rit, { wissels: [later] }).doe, besluit(r, rit, { wissels: [later] }).at], ['schuif', uur(11.5)]);
  const parijs = { plaats: 'Parijs', van: { label: 'CDG' }, naar: { label: 'Orly' }, landt: uur(9), vertrekt: uur(13) };
  assert.equal(besluit(r, rit, { wissels: [parijs, later] }).at, uur(11.5), 'op naam: de volgorde van de overstappen doet er niet toe');
  assert.match(besluit(r, rit, { wissels: [parijs] }).uitleg, /zit niet meer in uw reis/); assert.equal(besluit(r, rit, { wissels: [parijs] }).doe, 'weg');
  const krap = Object.assign({}, w1, { landt: uur(12.5), vertrekt: uur(14) });
  assert.deepEqual([besluit(r, rit, { wissels: [krap] }).doe, /haalt u uw volgende vertrek niet/.test(besluit(r, rit, { wissels: [krap] }).uitleg)], ['zelf', true], 'een rit die te laat aankomt schuift niet mee');
  const na = { kant: 'na', landing: 'Porto', vertrekAt: uur(18.5), minuten: 30 };
  assert.equal(besluit(r, na, { vertrekAt: uur(6), aankomstAt: uur(20), aankomst: { label: 'Porto' } }).at, uur(20.5));
  assert.match(besluit(r, na, { vertrekAt: uur(6), aankomstAt: uur(20), aankomst: { label: 'Braga' } }).uitleg, /U landt nu op Braga en niet op Porto/);
  assert.equal(besluit(r, na, { vertrekAt: uur(6), aankomstAt: null }).doe, 'zelf', 'zonder aankomsttijd raden we niet');
  assert.equal(besluit(r, na, null).doe, 'weg');
});

test('haal ik het, en wat zijn mijn rechten: een gemiste overstap heet niet krap, en een trein is geen vlucht', () => {
  const a = (id, vraag, stand, antwoord, bron, doe) => ({ id, stand, antwoord, bron, doe: doe || '' }), t = { extra: 0 };
  const mis = { plaats: 'Lyon', minuten: -20, minimaal: 120, teKort: true, krap: true, beschermd: false }, krap = { plaats: 'Lyon', minuten: 90, minimaal: 120, krap: true, teKort: false, beschermd: false };
  const open = [{ id: 'a', open: true, wachtMinuten: 12 }];
  for (const security of [open, []]) {
    const uit = opTijd({ a, t, security, overstap: mis }); assert.match(uit.antwoord, /haalt de overstap in Lyon waarschijnlijk niet/); assert.doesNotMatch(uit.antwoord, /-20|krap/); assert.match(uit.doe, /andere verbinding/);
    assert.match(opTijd({ a, t, security, overstap: krap }).doe, /krap/, 'krap staat erbij, met of zonder wachttijd');
  }
  assert.match(opTijd({ a, t, security: [], voor: mis }).antwoord, /haalt de overstap/, 'ook op het stuk dat u dreigt te missen');
  assert.equal(opTijd({ a, t, weg: true, security: open }).antwoord, 'Deze vlucht gaat niet door.');
  const vlucht = { soort: 'vertrek' };
  assert.match(rechten({ a, v: vlucht, t }).antwoord, /niets te vragen/); assert.equal(rechten({ a, v: vlucht, t }).stand, 'zeker');
  assert.match(rechten({ a, v: vlucht, t, voor: mis }).antwoord, /zelfstandig.*betaalt u in de regel zelf/); assert.match(rechten({ a, v: vlucht, t, voor: Object.assign({}, mis, { beschermd: true }) }).antwoord, /kosteloos/);
  assert.match(rechten({ a, v: { soort: 'elders', wijze: 'trein' }, t, weg: true }).antwoord, /andere regels dan voor een vlucht/);
  const ver = rechten({ a, v: { soort: 'elders' }, t: { extra: 200 } }); assert.match(ver.antwoord, /^Als de EU-regels voor deze vlucht gelden/); assert.equal(rechten({ a, v: { soort: 'elders' }, t }).stand, 'verwachting');
});

test('een andere terugreis: alleen het verblijf van deze reis telt, ook bij een nachtvlucht', () => {
  const oud = { datum: '2099-03-10', tijd: '14:00', vertrekAt: '2099-03-10T13:00:00.000Z' }, later = { datum: '2099-03-12', tijd: '14:00', vertrekAt: '2099-03-12T13:00:00.000Z' };
  const hotel = (van, tot) => ({ soort: 'verblijf', van, tot });
  assert.match(weegTerug(hotel('2099-03-05', '2099-03-10'), oud, later).uitleg, /2 nachten langer/);
  assert.equal(weegTerug(hotel('2099-03-11', '2099-03-14'), oud, later).uitkomst, 'klopt', 'een verblijf van een volgende reis');
  const nacht = { datum: '2099-03-10', tijd: '00:40', vertrekAt: '2099-03-09T23:40:00.000Z' };
  assert.match(weegTerug(hotel('2099-03-05', '2099-03-09'), nacht, later).uitleg, /3 nachten langer/, 'wie na middernacht vliegt, checkte de dag ervoor uit');
  assert.equal(weegTerug(hotel('2099-03-05', '2099-03-09'), oud, later).uitkomst, 'klopt');
  assert.equal(weegTerug({ soort: 'reservering', van: '2099-03-11', tijd: '19:00' }, oud, later).uitkomst, 'nakijken', 'waar het is weten we niet, dus geen stellig nee');
});
