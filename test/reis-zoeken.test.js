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
const melding = require('./lib/meldingstub');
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
    kern: () => ({ reiswereld: { komend: () => ({ komend: [], stil: [] }) }, ervaringLid: { agendaVoor: () => ({ dagen: [] }) }, agenda: { lijst: () => [] }, reiswijzer: () => ({ status: 404 }), notify: melding(),
      mobiliteitReis: { heelGevolg: () => ({ regels: [], bijkomend: 0 }), heelVolg: async () => ({ verzet: 0, mislukt: [] }) } }) });
  const goed = r => { assert.ok(r.ok, JSON.stringify(r)); return r; };
  const weg = async (nummer, naar, d, tijd, minuten, m = {}) => { const v = goed(lucht.vluchtMaak('t', { nummer, bestemming: naar, datum: dag(d), tijd })).vlucht;
    goed(await lucht.verkoopZet('t', v.id, Object.assign({ stoelen: 50, prijs: 10000, aankomst: plek(naar, { minuten }) }, m))); return v.id; };
  const tussen = async (nummer, van, naar, d, tijd, minuten, m = {}) => goed(await lucht.eldersMaak('t', Object.assign({ nummer, bestemming: naar, datum: dag(d), tijd, stoelen: 50, prijs: 10000,
    vertrek: plek(van, { plaats: van }), aankomst: plek(naar, { minuten }) }, m))).vluchtId;
  const thuis = async (nummer, van, d, tijd, minuten) => { const v = goed(lucht.vluchtMaak('t', { nummer, soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(d), tijd })).vlucht;
    goed(await lucht.verkoopZet('t', v.id, { stoelen: 50, prijs: 10000, vertrek: plek(van, { plaats: van, minuten }) })); return v.id; };
  /* het kenmerk zoals een zoekopdracht het op dit moment geeft */
  const kenmerk = id => { const vb = V.verbinding(db.data.luchthaven, id); return vb ? V.kenmerk(vb) : undefined; };
  const maak = (key, id, prijs) => lucht.orderMaak(S(key), 'C ' + key, { id, aantal: 1, prijs, kenmerk: kenmerk(id), idem: 'zk-' + (++teller) });
  return { db, lucht, goed, weg, tussen, thuis, maak, kenmerk, zoek: b => lucht.reisZoek(S('z'), b) };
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
  /* ook niet bij een order uit de tijd van een vlucht per order */
  w.db.data.luchthaven.orders = [{ id: 'or_oud', key: 'a', status: 'actief', versie: 1, vluchtId: vroeg, reizigers: [{ nr: 1, boekingId: 'b_oud', prijs: 10000 }], historie: [] }]; const oud = JSON.stringify(w.db.data);
  assert.equal((await w.zoek({ naar: 'Porto', datum: dag(5) })).heen.routes.length, 2); assert.equal(JSON.stringify(w.db.data), oud); w.db.data.luchthaven.orders = [];
  assert.match((await w.maak('x', laat, 10000, {})).order.id, /^or_/);
  w.goed(await w.lucht.orderMaak(S('v'), 'C v', { id: vroeg, aantal: 1, prijs: 10000, kenmerk: w.kenmerk(vroeg), idem: 'zk-vals', bron: 'heelreis:hr12ab', totaal: 1, status: 'betaald' }));
  assert.ok(w.db.data.luchthaven.orders.every(o => !('bron' in o) && !('totaal' in o) && o.status === 'actief'), 'wat een verzoek over de herkomst, het totaal of de stand zegt, telt niet');
  const teVroeg = await w.lucht.orderMaak(S('y'), 'C y', { id: laat, terug: t1, aantal: 1, prijs: 20000, kenmerk: w.kenmerk(laat), terugKenmerk: w.kenmerk(t1), idem: 'zk-terug' });
  assert.deepEqual([teVroeg.status, /voordat u bent aangekomen/.test(teVroeg.error)], [409, true], 'een terugreis voor de aankomst boekt niet');
});

test('de deuren van het boeken: een lus, een te korte overstap, te lang wachten en losse vluchten', async () => {
  const w = wereld(), a = await w.weg('A', 'Lyon', 5, '08:00', 60), kort = await w.tussen('B', 'Lyon', 'Rome', 5, '09:30', 60), ruim = await w.tussen('C', 'Lyon', 'Rome', 5, '11:30', 60);
  const dagLater = await w.tussen('D', 'Lyon', 'Rome', 6, '10:00', 60), lus = await w.tussen('E', 'Rome', 'Lyon', 5, '15:00', 60), elders = await w.tussen('F', 'Wenen', 'Rome', 5, '13:00', 60);
  const weiger = async (id, prijs = 20000) => { const r = await w.maak('k' + (++teller), id, prijs); assert.ok(r.error && r.status >= 400, id + ' hoort niet te boeken'); };
  await weiger(a + '+' + kort); await weiger(a + '+' + dagLater); await weiger(a + '+' + elders); await weiger(a + '+' + ruim + '+' + lus, 30000);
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
  const rit = { kant: 'over-0', wissel: merk(w1), anker: uur(10), vertrekAt: uur(10.5), minuten: 60 }, r = { vertrekAt: uur(6), aankomstAt: uur(18), onderdelen: [rit] };
  assert.equal(besluit(r, rit, { wissels: [w1] }).doe, 'blijft');
  const later = Object.assign({}, w1, { landt: uur(11), vertrekt: uur(15) });
  assert.deepEqual([besluit(r, rit, { wissels: [later] }).doe, besluit(r, rit, { wissels: [later] }).at], ['schuif', uur(11.5)]);
  const parijs = { plaats: 'Parijs', van: { label: 'CDG' }, naar: { label: 'Orly' }, landt: uur(9), vertrekt: uur(13) };
  assert.equal(besluit(r, rit, { wissels: [parijs, later] }).at, uur(11.5), 'op naam: de volgorde van de overstappen doet er niet toe');
  assert.match(besluit(r, rit, { wissels: [parijs] }).uitleg, /zit niet meer in uw reis/); assert.equal(besluit(r, rit, { wissels: [parijs] }).doe, 'weg');
  const krap = Object.assign({}, w1, { landt: uur(12.5), vertrekt: uur(14) });
  assert.deepEqual([besluit(r, rit, { wissels: [krap] }).doe, /haalt u uw volgende vertrek niet/.test(besluit(r, rit, { wissels: [krap] }).uitleg)], ['zelf', true], 'een rit die te laat aankomt schuift niet mee');
  /* de bus na de taxi hoort bij dezelfde overstap: haalt die het niet, dan de taxi ook niet */
  const bus = Object.assign({}, rit, { vertrekAt: uur(12), minuten: 90 }), samen = Object.assign({}, r, { onderdelen: [rit, bus] }), net = Object.assign({}, w1, { landt: uur(11), vertrekt: uur(14) });
  assert.deepEqual([besluit(r, rit, { wissels: [net] }).doe, besluit(samen, rit, { wissels: [net] }).doe], ['schuif', 'zelf']);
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
  assert.equal(weegTerug(hotel('2099-03-12', '2099-03-14'), oud, later).uitkomst, 'klopt', 'een verblijf van een volgende reis');
  assert.match(weegTerug(hotel('2099-03-11', '2099-03-14'), oud, later).uitleg, /nog niet terug: u landt 1 nacht later/, 'maar begint het voordat u weer thuis bent, dan staat dat er');
  const nacht = { datum: '2099-03-10', tijd: '00:40', vertrekAt: '2099-03-09T23:40:00.000Z' };
  assert.match(weegTerug(hotel('2099-03-05', '2099-03-09'), nacht, later).uitleg, /3 nachten langer/, 'wie na middernacht vliegt, checkte de dag ervoor uit');
  assert.equal(weegTerug(hotel('2099-03-05', '2099-03-09'), oud, later).uitkomst, 'klopt');
  assert.equal(weegTerug({ soort: 'reservering', van: '2099-03-11', tijd: '19:00' }, oud, later).uitkomst, 'nakijken', 'waar het is weten we niet, dus geen stellig nee');
});

/* Vluchten zonder server, op een vaste dag: voor grenzen die op de minuut tellen. */
const D = '2099-03-10', D2 = '2099-03-11', E = { airline: 'Een' };
const los = (id, van, naar, datum, tijd, minuten, m = {}) => ({ id, nummer: id.toUpperCase(), soort: van === V.VELD ? 'vertrek' : 'elders', status: 'gepland', bestemming: naar, datum, tijd,
  verkoop: Object.assign({ stoelen: 9, prijs: 10000, aankomst: minuten ? { label: naar, lat: 1, lng: 1, minuten } : null, vertrek: { plaats: van, label: van, lat: 1, lng: 1 } }, m) });
const wegen = vluchten => Z.zoek({ vluchten, boekingen: [], orders: [] }, { van: V.VELD, naar: 'Oslo', past: () => true });
const kies = vluchten => B.keuzes(wegen(vluchten));

test('snoeien laat staan wat ergens de beste in is: ruimte, een nacht minder, later weg, goedkoper', () => {
  const ruim = [los('f1', V.VELD, 'Parijs', D, '10:00', 60, { ...E, prijs: 5000 }), los('f2', V.VELD, 'Parijs', D, '08:00', 60, { ...E, prijs: 8000 }), los('l', 'Parijs', 'Oslo', D, '12:10', 60, E)];
  assert.equal(kies(ruim).betrouwbaarst, 'f2+l', 'meer ruimte bij de overstap');
  const nacht = [los('f1', V.VELD, 'Parijs', D, '20:00', 60, { ...E, prijs: 5000 }), los('f2', V.VELD, 'Parijs', D, '19:00', 840, { ...E, prijs: 8000 }), los('l', 'Parijs', 'Oslo', D2, '12:00', 60, E)];
  assert.equal(kies(nacht).comfortabelst, 'f2+l', 'zonder nacht op de luchthaven');
  const later = [los('f1', V.VELD, 'Parijs', D, '08:00', 60, { ...E, prijs: 5000 }), los('f2', V.VELD, 'Parijs', D, '09:30', 60, { ...E, prijs: 8000 }), los('l', 'Parijs', 'Oslo', D, '12:00', 60, E)], k = kies(later);
  assert.deepEqual([k.goedkoopst, k.snelst, k.comfortabelst], ['f1+l', 'f2+l', 'f2+l'], 'goedkoper vroeg weg, of later weg en korter onderweg');
});

test('snoeien: een plaats die later nog nodig is, en van elke maat de beste bij veel wegen', () => {
  const om = [los('v1', V.VELD, 'Lyon', D, '10:00', 60, { prijs: 1000 }), los('v2', 'Lyon', 'Parijs', D, '13:00', 60, { prijs: 1000 }), los('v3', V.VELD, 'Gent', D, '09:00', 60), los('v4', 'Gent', 'Parijs', D, '12:30', 60),
    los('v5', 'Parijs', 'Rome', D, '16:00', 60), los('v6', 'Rome', 'Lyon', D, '20:00', 60), los('v7', 'Lyon', 'Oslo', D2, '20:00', 60)];
  assert.deepEqual(wegen(om).map(x => x.id), ['v3+v4+v5+v6+v7'], 'de goedkopere weg langs Lyon kan niet nog eens langs Lyon');
  assert.deepEqual(Z.zoek({ vluchten: [los('r', V.VELD, V.VELD, D, '10:00', 60), los('d', V.VELD, 'Oslo', D2, '08:00', 60)] }, { van: V.VELD, naar: 'Oslo', past: () => true, eerst: x => x.v.datum === D }), [], 'een rondvlucht is geen eerste stuk');
  const veel = [los('g', V.VELD, 'Parijs', D, '05:00', 60, { ...E, prijs: 20000 }), los('l', 'Parijs', 'Oslo', D, '13:00', 60, E)]
    .concat(Array.from({ length: 8 }, (_, i) => los('f' + i, V.VELD, 'Parijs', D, '0' + (6 + (i >> 1)) + (i % 2 ? ':30' : ':00'), 60, { prijs: 1000 * (i + 1) }))), k = kies(veel);
  assert.deepEqual([k.goedkoopst, k.snelst, k.betrouwbaarst], ['f0+l', 'f7+l', 'g+l'], 'negen wegen naar een vlucht: de beste van elke maat blijft');
});

test('te lang telt per dag van vertrek, ook als de snelste vlucht net na middernacht gaat', () => {
  /* 00:30 bij ons is in Greenwich nog de vorige dag. Telt hij daar mee, dan heet niets te lang en
     drukken veertien te lange wegen de goedkoopste weg die we wel aanraden uit de lijst. */
  const uur = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), aanvoer = Array.from({ length: 20 }, (_, i) => los('a' + i, V.VELD, 'Lyon', D, uur(i < 14 ? 360 + i * 30 : 870 + (i - 14) * 10), 40, { ...E, prijs: 1000 + i * 100 }));
  const rij = wegen([los('snel', V.VELD, 'Oslo', D, '00:30', 120, { ...E, prijs: 90000 }), los('b', 'Lyon', 'Praag', D, '17:00', 60, E), los('c', 'Praag', 'Oslo', D, '19:30', 60, E), ...aanvoer]), k = B.keuzes(rij);
  assert.deepEqual([k.snelst, k.goedkoopst], ['snel', 'a14+b+c']); assert.equal(rij.some(x => x.id === 'a15+b+c'), true, 'en de andere die niet te lang duren staan er ook');
});

test('even veel risico: dan heet betrouwbaar wat zonder zelfstandige overstap gaat, ook al is het duurder', () => {
  const vier = ['Lyon', 'Gent', 'Rome', 'Parijs', 'Oslo'].map((naar, i, p) => los('b' + i, i ? p[i - 1] : V.VELD, naar, D, String(8 + 3 * i).padStart(2, '0') + ':00', 60, { ...E, prijs: 5000 }));
  const een = [los('z1', V.VELD, 'Bonn', D, '08:00', 60), los('z2', 'Bonn', 'Oslo', D, '20:00', 60)], rij = wegen(vier.concat(een)), m = Object.fromEntries(rij.map(vb => [vb.stukken.length, B.maten(vb)]));
  assert.deepEqual([m[5].risico, m[5].los, m[2].risico, m[2].los], [4, 0, 4, 1]); assert.equal(B.keuzes(rij).betrouwbaarst, 'b0+b1+b2+b3+b4');
});

test('zijn er te veel routes, dan valt eerst weg wat vaker overstapt en daarna wat later gaat; de rest staat op tijd', () => {
  /* 26 keer met een overstap (de laatste is de goedkoopste), en een met twee die het vroegst vertrekt en aankomt */
  const rij = []; for (let i = 0; i < 26; i++) rij.push(los('p' + i, V.VELD, 'S' + i, D, String(6 + Math.floor(i / 4)).padStart(2, '0') + ':' + ['00', '15', '30', '45'][i % 4], 60, { ...E, prijs: i === 25 ? 1000 : 9000 }), los('q' + i, 'S' + i, 'Oslo', D, String(10 + Math.floor(i / 4)).padStart(2, '0') + ':' + ['00', '15', '30', '45'][i % 4], 60, E));
  rij.push(los('d1', V.VELD, 'Lyon', D, '05:00', 60, E), los('d2', 'Lyon', 'Gent', D, '07:30', 60, E), los('d3', 'Gent', 'Oslo', D, '10:00', 45, E));
  const uit = B.lijst(wegen(rij).reverse()), nrs = uit.routes.map(x => x.id); assert.equal(uit.keuzes.goedkoopst, 'p25+q25'); assert.deepEqual([nrs.length, uit.meer], [24, 3]);
  assert.deepEqual(nrs, Array.from({ length: 23 }, (_, i) => i).concat(25).map(i => 'p' + i + '+q' + i), 'de vroegste blijven, de aanrader ook, en alles op volgorde van vertrek');
});

test('waar en wanneer het geheel aankomt, ook met de trein, en een tussenstop zonder bekende landing', () => {
  const l = { vluchten: [los('a', V.VELD, 'Parijs', D, '08:00', 60), Object.assign(los('t', 'Parijs', 'Oslo', D, '23:30', 60), { wijze: 'trein' }), los('x', V.VELD, 'Parijs', D, '08:00', 0)] }, t = B.tijden(V.verbinding(l, 'a+t'));
  assert.deepEqual([t.bestemming, t.datum, t.landt, t.aankomst], ['Oslo', D, D2, { lat: 1, lng: 1, label: 'Oslo', station: true }]); assert.deepEqual(B.tijden(V.verbinding(l, 'a')).aankomst, { lat: 1, lng: 1, label: 'Parijs' }); const x = V.verbinding(l, 'x'), tx = B.tijden(x); assert.deepEqual([tx.aankomst, tx.aankomstAt, tx.landt, B.beeld(x).minuten, B.maten(x).comfort], [null, null, D, null, 8], 'onbekend blijft onbekend');
  const open = V.verbinding(l, 'x+t'); assert.deepEqual(B.beeld(open, () => 'papier').delen.map(d => d.overstap), [null, null], 'geen landing, dan ook geen wachttijd'); assert.equal(B.beeld(V.verbinding(l, 'a+t'), () => 'papier').delen[1].overstap.papier, 'papier');
});

test('de lijst: wat weg mag en wat blijft staan', () => {
  const kort = [los('a1', V.VELD, 'Lyon', D, '08:00', 60, { ...E, prijs: 1000 }), los('a2', 'Lyon', 'Parijs', D, '10:30', 60, { ...E, prijs: 1000 }), los('a3', 'Parijs', 'Oslo', D, '13:00', 60, { ...E, prijs: 1000 }),
    los('c1', V.VELD, 'Gent', D, '07:00', 60, E), los('c2', 'Gent', 'Oslo', D, '12:00', 240, E)];
  assert.equal(kies(kort).betrouwbaarst, 'c1+c2', 'een overstap minder valt niet weg voor een snellere route met twee');
  const eind = [los('a1', V.VELD, 'Lyon', D, '10:00', 60, { ...E, prijs: 1000 }), los('a2', 'Lyon', 'Oslo', D, '17:00', 180, { ...E, prijs: 1000 }), los('b1', V.VELD, 'Gent', D, '09:00', 60, E), los('b2', 'Gent', 'Oslo', D, '11:30', 60, E)];
  assert.equal(kies(eind).snelst, 'b1+b2', 'wie eerder aankomt valt niet weg voor wie later vertrekt');
  assert.deepEqual(wegen([los('d1', V.VELD, 'Oslo', D, '09:00', 120, { prijs: 20000 }), los('d2', V.VELD, 'Oslo', D, '10:00', 60)]).map(x => x.id), ['d1', 'd2'], 'een rechtstreekse vlucht blijft altijd staan');
  const open = [los('d', V.VELD, 'Oslo', D, '10:00', 0, { prijs: 5000 }), los('b1', V.VELD, 'Gent', D, '09:00', 60, E), los('b2', 'Gent', 'Oslo', D, '11:30', 60, E)], k = kies(open);
  assert.deepEqual([wegen(open).map(x => x.id).sort(), k.goedkoopst, k.snelst], [['b1+b2', 'd'], 'd', 'b1+b2'], 'een onbekende landing verslaat niemand, en kan wel de goedkoopste zijn');
  assert.equal(kies([los('d', V.VELD, 'Oslo', D, '10:00', 0)]).snelst, null, 'zonder landing geen snelste');
  assert.deepEqual(wegen([los('d', V.VELD, 'Oslo', D, '10:00', 120, E), los('o1', V.VELD, 'Gent', D, '08:00', 60, E), los('o2', 'Gent', 'Oslo', D, '11:30', 60, E)]).map(x => x.id), ['d'], 'een omweg die in alles slechter is, is geen keuze');
});

test('waarop RTG aanraadt: bescherming, bagage, een andere luchthaven, overstappen en reistijd', () => {
  const zorg = kies([los('p1', V.VELD, 'Parijs', D, '08:00', 60, E), los('p2', 'Parijs', 'Oslo', D, '12:00', 60, E), los('u1', V.VELD, 'Gent', D, '08:30', 60, { prijs: 2000 }), los('u2', 'Gent', 'Oslo', D, '12:30', 30, { prijs: 2000 })]);
  assert.deepEqual([zorg.goedkoopst, zorg.betrouwbaarst, zorg.comfortabelst], ['u1+u2', 'p1+p2', 'p1+p2'], 'beschermd is betrouwbaarder, en de koffer gaat door');
  const ander = kies([los('w1', V.VELD, 'Londen', D, '08:00', 60, { prijs: 2000 }), los('w2', 'Londen', 'Oslo', D, '13:30', 60, { prijs: 2000, vertrek: { plaats: 'Londen', label: 'Gatwick', lat: 1, lng: 9 } }), los('z1', V.VELD, 'Parijs', D, '07:30', 60), los('z2', 'Parijs', 'Oslo', D, '13:30', 90)]);
  assert.deepEqual([ander.goedkoopst, ander.betrouwbaarst, ander.comfortabelst], ['w1+w2', 'z1+z2', 'z1+z2'], 'naar een andere luchthaven reizen is minder betrouwbaar en minder prettig');
  const recht = kies([los('d', V.VELD, 'Oslo', D, '08:00', 600), los('c1', V.VELD, 'Parijs', D, '08:00', 60, E), los('c2', 'Parijs', 'Oslo', D, '12:00', 120, E)]);
  assert.deepEqual([recht.snelst, recht.comfortabelst], ['c1+c2', 'd'], 'rechtstreeks is prettiger dan iets sneller met een overstap');
});

test('een overstap van precies een etmaal kan, en de lijst is begrensd zonder dat een aanrader eruit valt', () => {
  for (const [tijd, kan] of [['09:00', true], ['09:01', false]]) {
    const l = { vluchten: [los('f', V.VELD, 'Lyon', D, '08:00', 60), los('g', 'Lyon', 'Oslo', D2, tijd, 60)] };
    assert.deepEqual([wegen(l.vluchten).length, V.klopt(V.verbinding(l, 'f+g'))], [kan ? 1 : 0, kan], 'hoogstens 24 uur wachten: ' + tijd);
  }
  const uur = i => String(6 + Math.floor(i / 4)).padStart(2, '0') + ':' + ['00', '15', '30', '45'][i % 4];
  const over = [los('c1', V.VELD, 'Parijs', D, '15:00', 60, { ...E, prijs: 1000 }), los('c2', 'Parijs', 'Oslo', D, '18:00', 60, { ...E, prijs: 1000 })];
  const recht = B.lijst(wegen(Array.from({ length: 30 }, (_, i) => los('d' + i, V.VELD, 'Oslo', D, uur(i), 120)).concat(over)));
  assert.deepEqual([recht.routes.length, recht.meer, recht.keuzes.goedkoopst], [31, 0, 'c1+c2'], 'elke rechtstreekse vlucht staat er, en wat RTG aanraadt ook');
  const veel = Array.from({ length: 30 }, (_, i) => [los('a' + i, V.VELD, 'Stad' + i, D, uur(i), 60, { prijs: 9000 + i }), los('b' + i, 'Stad' + i, 'Oslo', D, String(Number(uur(i).slice(0, 2)) + 4).padStart(2, '0') + uur(i).slice(2), 60)]).flat();
  const uit = B.lijst(wegen(veel.concat(los('d', V.VELD, 'Oslo', D, '21:00', 150, { prijs: 90000 }), over))); assert.deepEqual([uit.routes.length, uit.meer, uit.keuzes.goedkoopst], [24, 8, 'c1+c2']);
  assert.ok(uit.routes.some(x => x.id === 'd'), 'de dure rechtstreekse vlucht valt niet uit de lijst');
  assert.deepEqual(uit.routes.map(x => x.id).filter(x => /^a/.test(x)), Array.from({ length: 22 }, (_, i) => 'a' + i + '+b' + i), 'wat niet past is wat het laatst vertrekt');
  for (const [minuten, beste] of [[60, 'e1+e2'], [61, 'd']]) assert.equal(kies([los('d', V.VELD, 'Oslo', D, '08:00', 120, { prijs: 30000 }), los('e1', V.VELD, 'Gent', D, '09:00', 60, E), los('e2', 'Gent', 'Oslo', D, '14:00', minuten, E)]).goedkoopst, beste, 'drie keer zo lang mag nog, een minuut langer niet');
  for (const id of Object.values(uit.keuzes)) assert.ok(uit.routes.some(x => x.id === id), 'wat RTG aanraadt staat in de lijst: ' + id);
});

test('wat niet meer vertrekt is niet te koop, en een lus wordt ook met de goede prijs geweigerd', async () => {
  const w = wereld(), a = await w.weg('A', 'Lyon', 5, '08:00', 60), c = await w.tussen('C', 'Lyon', 'Rome', 5, '11:30', 60), lus = await w.tussen('E', 'Rome', 'Lyon', 5, '15:00', 60);
  assert.equal((await w.maak('x', [a, c, lus].join('+'), 30000)).error, 'Deze vluchten sluiten niet op elkaar aan.', 'twee keer langs Lyon');
  const weg = await w.weg('W', 'Porto', 5, '09:00', 120), vl = w.db.data.luchthaven.vluchten.find(v => v.id === weg);
  for (const stand of [{ status: 'boarding' }, { status: 'vertrokken' }, { status: 'geannuleerd' }, { status: 'gepland', datum: dag(-1) }]) {
    Object.assign(w.db.data.luchthaven.vluchten.find(v => v.id === weg), { datum: vl.datum }, stand);
    assert.equal((await w.maak('x', weg, 10000)).status, 404, JSON.stringify(stand));
  }
  Object.assign(w.db.data.luchthaven.vluchten.find(v => v.id === weg), { datum: dag(5), status: 'gepland' });
  const kom = await w.thuis('K', 'Porto', 8, '18:00', 120); w.goed(await w.lucht.vluchtStatus('t', kom, 'geland'));
  assert.equal((await w.lucht.orderMaak(S('x'), 'C', { id: weg, terug: kom, aantal: 1, prijs: 20000, idem: 'k1' })).status, 404, 'een gelande terugvlucht');
  w.goed(await w.lucht.vluchtStatus('t', c, 'geannuleerd'));
  assert.deepEqual((await w.zoek({ naar: 'Rome', datum: dag(5) })).heen.routes, [], 'een geschrapte aansluiting wordt niet aangeboden');
  assert.equal((await w.maak('x', a + '+' + c, 20000)).status, 404);
});

test('de overstap telt met wat de verkoper opgaf: zijn minimum, zijn afspraak, dezelfde plek en geen geraden landing', async () => {
  const w = wereld(), a = await w.weg('A', 'Lyon', 5, '08:00', 60, { airline: 'Een', samen: 'S1' });
  const vast = await w.tussen('B', 'Lyon', 'Rome', 5, '10:30', 60, { airline: 'Twee', samen: 's1', vertrek: plek('Lyon Zuid', { plaats: 'Lyon' }) }), lang = await w.tussen('C', 'Lyon', 'Wenen', 5, '11:30', 60, { minOverstap: 200 });
  const r = (await w.zoek({ naar: 'Rome', datum: dag(5) })).heen.routes; assert.deepEqual(r.map(x => x.id), [a + '+' + vast]);
  assert.deepEqual([r[0].delen[1].overstap.beschermd, r[0].delen[1].overstap.wissel, r[0].minuten], [true, null, 210], 'met een afspraak is anderhalf uur genoeg, en Lyon Zuid ligt op dezelfde plek');
  assert.deepEqual([r[0].delen[0].vertrek.nlTijd, r[0].delen[1].vertrek.nlTijd], [false, true], 'er staat bij dat we de tijd ter plaatse niet kennen');
  assert.deepEqual((await w.zoek({ naar: 'Wenen', datum: dag(5) })).heen.routes, [], 'de verkoper vraagt 200 minuten, er zijn er 150'); assert.equal((await w.maak('x', a + '+' + lang, 20000)).status, 409);
  const open = w.goed(w.lucht.vluchtMaak('t', { nummer: 'O', bestemming: 'Gent', datum: dag(5), tijd: '09:00' })).vlucht.id; w.goed(await w.lucht.verkoopZet('t', open, { stoelen: 5, prijs: 10000 }));
  const door = await w.tussen('D', 'Gent', 'Oslo', 5, '13:00', 60);
  assert.deepEqual((await w.zoek({ naar: 'Oslo', datum: dag(5) })).heen.routes, [], 'zonder landingstijd geen overstap'); assert.equal((await w.maak('x', open + '+' + door, 20000)).status, 409);
  assert.deepEqual([(await w.zoek({ naar: 'Gent', datum: dag(5) })).heen.routes[0].aankomst, (await w.zoek({ naar: 'Gent', datum: dag(5) })).heen.routes[0].minuten], [null, null]);
});

test('zoeken: een dag die kan, twee plaatsen, een echte groep, en andere dagen vlakbij die ook na uw aankomst liggen', async () => {
  const w = wereld(), a = await w.weg('A', 'Oslo', 5, '16:00', 180), basis = { naar: 'Oslo', datum: dag(5) };
  for (const [wat, m] of [['eergisteren', { datum: dag(-2) }], ['terug voor heen', { terugDatum: dag(4) }], ['tien reizigers', { aantal: 10 }], ['een halve reiziger', { aantal: 1.5 }], ['van en naar dezelfde plaats', { van: 'oslo' }]]) assert.equal((await w.zoek(Object.assign({}, basis, m))).status, 400, wat);
  assert.deepEqual([(await w.zoek({ naar: 'Oslo', datum: dag(2) })).heen.anders, (await w.zoek({ naar: 'Oslo', datum: dag(1) })).heen.anders], [[dag(5)], []], 'andere dagen: hoogstens drie dagen ernaast');
  const gent = await w.tussen('G', 'Oslo', 'Gent', 7, '08:00', 60), thuis = await w.thuis('H', 'Gent', 7, '13:00', 60);
  const terug = async m => (await w.zoek(Object.assign({}, basis, { terugDatum: dag(7), heenId: a }, m))).terug;
  assert.deepEqual([(await terug()).routes.map(x => x.id), (await terug({ overstappen: 0 })).routes], [[gent + '+' + thuis], []], 'zonder overstappen geldt ook voor de terugreis');
  await w.thuis('V', 'Oslo', 5, '14:00', 60); const laat = await w.thuis('L', 'Oslo', 8, '14:00', 60);
  assert.deepEqual((await terug({ terugDatum: dag(5) })).anders, [dag(7), dag(8)], 'niet de vlucht van voor uw aankomst'); assert.deepEqual([(await terug()).routes.length, (await terug()).anders], [1, []], 'kan het op de gevraagde dag, dan staan er geen andere dagen');
  const plaatsen = async () => (await w.zoek({})).bestemmingen; assert.ok((await plaatsen()).includes('Gent')); assert.deepEqual((await terug({ overstappen: 2 })).routes.map(x => x.id), [gent + '+' + thuis]); assert.deepEqual([(await terug({ overstappen: 1 })).routes.map(x => x.id), (await w.zoek({ ...basis, aantal: 10 })).error], [[gent + '+' + thuis], 'Kies 1 tot 9 reizigers.']);
  for (const overstappen of [-1, 8, 1.5, 'veel']) assert.equal((await w.zoek({ ...basis, overstappen })).error, 'Kies 0 tot 7 overstappen.', String(overstappen)); w.goed(await w.lucht.vluchtStatus('t', gent, 'geannuleerd')); assert.ok(laat && !(await plaatsen()).includes('Gent'), 'waar niets meer naartoe gaat staat niet in de lijst');
});

test('wat een verkoper niet op kan geven, en wat vastligt na de eerste plaats', async () => {
  const w = wereld(), a = await w.weg('A', 'Oslo', 5, '10:00', 180, { minOverstap: 90 }), kom = w.goed(w.lucht.vluchtMaak('t', { nummer: 'K', soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(5), tijd: '18:00' })).vlucht.id;
  const zet = (id, m) => w.lucht.verkoopZet('t', id, Object.assign({ stoelen: 5, prijs: 10000 }, m)), veld = () => w.db.data.luchthaven.vluchten.find(v => v.id === a).verkoop;
  for (const [wat, m] of [['geen stoelen', { stoelen: 0 }], ['een halve stoel', { stoelen: 1.5 }], ['een negatieve prijs', { prijs: -1 }], ['een halve cent', { prijs: 10.5 }], ['meer dan alles terug', { terugDeel: 101 }], ['een te lange overstap', { minOverstap: 601 }], ['een munt van twee letters', { valuta: { code: 'EU', bedrag: '10' } }],
    ['een vlucht van vijf minuten', { aankomst: plek('Oslo', { minuten: 5 }) }], ['een plek zonder punt op de kaart', { aankomst: { label: 'Oslo', lat: null, lng: null, minuten: 180 } }]]) assert.equal((await zet(a, m)).status, 400, wat);
  assert.match((await zet(kom, {})).error, /waar deze reis vertrekt/); w.goed(await zet(a, { prijs: 12000 })); assert.equal(veld().minOverstap, 90, 'een andere prijs laat de rest staan');
  const elders = m => w.lucht.eldersMaak('t', Object.assign({ nummer: 'E' + (++teller), bestemming: 'Rome', datum: dag(5), tijd: '10:00', stoelen: 5, prijs: 1, vertrek: plek('Oslo', { plaats: 'Oslo' }), aankomst: plek('Rome', { minuten: 60 }) }, m));
  for (const [wat, m] of [['gisteren', { datum: dag(-1) }], ['31 februari', { datum: '2099-02-31' }], ['een raket', { wijze: 'raket' }], ['zonder aankomst', { aankomst: null }], ['naar ons eigen veld', { bestemming: 'rtg airport' }], ['van ons eigen veld', { vertrek: plek('V', { plaats: 'RTG Airport' }) }], ['zonder nummer', { nummer: ' ' }], ['zonder bestemming', { bestemming: '' }], ['van Oslo naar Oslo', { bestemming: ' oslo ' }]]) assert.equal((await elders(m)).status, 400, wat);
  w.goed(await elders({ nummer: 'DUB' })); assert.equal((await elders({ nummer: 'dub' })).status, 409, 'die staat er die dag al');
  w.goed(await w.maak('x', a, 12000)); w.goed(await w.maak('y', a, 12000)); assert.equal((await zet(a, { stoelen: 1 })).error, 'Er zijn al 2 plaatsen vergeven; minder stoelen kan niet.'); w.goed(await zet(a, { stoelen: 2 })); assert.equal((await zet(a, { minOverstap: 0 })).status, 409); assert.equal((await zet(a, { aankomst: plek('Oslo', { minuten: 180, zone: 'Europe/Oslo' }) })).status, 409, 'de klok ter plaatse');
  const b = await w.tussen('B', 'Oslo', 'Rome', 6, '10:00', 60); w.goed(await w.maak('x', b, 10000)); assert.equal((await zet(b, { vertrek: plek('Oslo Zuid', { plaats: 'Oslo' }) })).status, 409, 'de plek van vertrek');
  Object.assign(w.db.data.luchthaven.vluchten.find(v => v.id === a), { status: 'vertrokken' }); assert.match((await zet(a, {})).error, /al vertrokken/);
  assert.ok(!(await w.lucht.orderLijst()).verkoop.some(v => v.id === a), 'wat vertrokken is staat niet meer in de verkoop');
});

test('het bord zegt of er plaats is, en een hele reis vraagt een vlucht die kan, vanaf hier, met plaats voor iedereen', async () => {
  const w = wereld(), a = await w.weg('A', 'Oslo', 5, '10:00', 180, { stoelen: 2 }), kom = await w.thuis('K', 'Oslo', 5, '18:00', 180), bord = id => { const k = w.lucht.bord({}).vluchten.find(v => v.id === id).verkoop; return k && [k.prijs, k.plaats, k.dicht]; };
  assert.deepEqual([bord(a), bord(kom)], [[10000, true, undefined], null]); w.goed(await w.maak('x', a, 10000));
  const reis = (id, n) => { const r = w.lucht.reisVlucht(id, n); return r.error ? r.status : r; };
  assert.deepEqual([reis(a, 1).prijs, reis(a, 2), reis(a, 0), reis(a, 10), reis(kom, 1)], [10000, 409, 400, 400, 409], 'een stoel over, en niet vanaf Oslo'); w.goed(await w.maak('y', a, 10000)); assert.deepEqual(bord(a), [10000, false, undefined], 'vol');
  const uit = await w.weg('U', 'Londen', 5, '12:00', 60, { aankomst: plek('Heathrow', { minuten: 60 }) }), door = await w.tussen('D', 'Londen', 'Rome', 5, '17:00', 120, { vertrek: { label: 'Gatwick', plaats: 'Londen', lat: 41, lng: 2 } }), zelf = await w.tussen('Z', 'Londen', 'Rome', 5, '18:00', 120, { vertrek: plek('Heathrow', { plaats: 'Londen' }) }), kort = await w.tussen('O', 'Londen', 'Rome', 5, '14:00', 120);
  const vl = id => w.db.data.luchthaven.vluchten.find(v => v.id === id), op = id => V.stuk(vl(id)), at = ms => new Date(ms).toISOString();
  assert.deepEqual(reis(uit + '+' + door, 1).wissels, [{ plaats: 'Londen', landt: at(op(uit).aan), vertrekt: at(op(door).op), van: { lat: 40, lng: 1, label: 'Heathrow' }, naar: { lat: 41, lng: 2, label: 'Gatwick' } }], 'de rit tussen twee luchthavens');
  assert.deepEqual([reis(uit + '+' + zelf, 1).wissels, reis(uit + '+' + kort, 1)], [[], 404], 'op dezelfde luchthaven geen rit, en een uur is te kort');
  /* een van de twee is genoeg om nee te zeggen */
  const vol = await w.tussen('P', 'Londen', 'Rome', 5, '19:00', 120, { stoelen: 8 }); assert.deepEqual([reis(uit + '+' + zelf, 9).ok === undefined && reis(uit + '+' + zelf, 9).nummer, reis(uit + '+' + vol, 9), reis(uit + '+' + vol, 8).nummer], ['U + Z', 409, 'U + P'], 'negen mag, op acht stoelen niet');
  assert.deepEqual([w.lucht.reisVlucht(kom, 1).error, w.lucht.reisVlucht(uit, 10).error], ['De hele reis plannen kan nu alleen vanaf RTG Airport.', 'Kies 1 tot 9 reizigers.']);
  w.goed(await w.lucht.vluchtStatus('t', vol, 'geannuleerd')); assert.equal(reis(uit + '+' + vol, 1), 404); w.goed(await w.lucht.vluchtStatus('t', uit, 'geannuleerd')); assert.equal(reis(uit, 1), 404);
});

test('de deuren van een retour: van en naar de goede plaats, aansluitend, met plaats, en ieder zijn eigen sleutel', async () => {
  const w = wereld(), heen = await w.weg('A', 'Oslo', 5, '10:00', 180), vol = await w.thuis('B', 'Oslo', 8, '18:00', 180), ander = await w.thuis('C', 'Bergen', 8, '19:00', 180), gent = await w.tussen('D', 'Oslo', 'Gent', 8, '09:00', 60), kort = await w.thuis('E', 'Gent', 8, '11:30', 60);
  w.goed(await w.lucht.verkoopZet('t', vol, { stoelen: 1, prijs: 10000 }));
  const boek = (key, terug, prijs, m) => w.lucht.orderMaak(S(key), 'C ' + key, Object.assign({ id: heen, terug, aantal: 1, prijs, kenmerk: w.kenmerk(heen), terugKenmerk: terug && w.kenmerk(terug), idem: 'rt-' + (++teller) }, m));
  assert.match((await boek('x', ander, 20000)).error, /beginnen waar u aankomt/); assert.match((await boek('x', gent, 20000)).error, /eindigen waar u vertrok/); assert.match((await boek('x', gent + '+' + kort, 30000)).error, /sluiten niet op elkaar aan/);
  assert.equal((await boek('x', vol, 20000, { aantal: 2 })).status, 409, 'een plaats op de terugreis voor twee');
  assert.match((await boek('x', vol, 10000)).error, /prijs is intussen veranderd/, 'een retour voor de prijs van alleen de heenreis');
  const een = w.goed(await boek('x', vol, 20000, { idem: 'zelfde' })).order; assert.match((await boek('x', undefined, 10000)).error, /staat al op een van deze vluchten/);
  assert.match((await boek('x', undefined, 10000, { idem: 'zelfde' })).error, /hoort bij een andere order/, 'dezelfde sleutel zonder de terugreis is een ander verzoek');
  const twee = w.goed(await boek('y', undefined, 10000, { idem: 'zelfde' })).order; assert.notEqual(twee.id, een.id, 'de sleutel van een ander geeft niet zijn order');
  assert.equal(w.db.data.luchthaven.boekingen.filter(b => b.vluchtId === vol).length, 1);
});

test('een andere terugreis: een volgende reis blijft buiten schot, en wat vlak ervoor of onderweg valt botst', () => {
  const v = d => ({ datum: '2099-03-' + d, tijd: '14:00', vertrekAt: '2099-03-' + d + 'T13:00:00.000Z', aankomstAt: '2099-03-' + d + 'T16:00:00.000Z' }), oud = v('10'), later = v('12'), vroeger = v('08');
  const hotel = (van, tot) => ({ soort: 'verblijf', van: '2099-03-' + van, tot: '2099-03-' + tot }), om = (d, tijd) => ({ soort: 'agenda', van: '2099-03-' + d, tijd });
  assert.equal(weegTerug(hotel('11', '14'), oud, vroeger).uitkomst, 'klopt', 'een verblijf van een volgende reis'); assert.match(weegTerug(hotel('09', '10'), oud, vroeger).uitleg, /al vertrokken/, 'die nacht valt helemaal weg');
  assert.match(weegTerug(om('08', '13:00'), oud, vroeger).uitleg, /tijdens uw nieuwe terugreis of vlak ervoor/, 'een uur voor vertrek'); assert.equal(weegTerug(om('12', '16:00'), oud, later).uitkomst, 'zelf', 'onderweg naar huis');
  assert.equal(weegTerug(om('09', null), oud, vroeger).uitkomst, 'nakijken', 'zonder tijd weten we het niet');
});

test('haal ik het: de wachttijd van onze eigen open rij, het stuk voor en na de overstap, en twee uur is al lang', () => {
  const a = (id, vraag, stand, antwoord, bron, doe) => ({ id, stand, antwoord, bron, doe: doe || '' }), t = { extra: 0 }, rijen = [{ id: 'fp', open: true, wachtMinuten: 2 }, { id: 'f2', open: false, wachtMinuten: 4 }, { id: 'f1', open: true, wachtMinuten: 12 }];
  const krap = { plaats: 'Lyon', minuten: 90, minimaal: 120, krap: true, teKort: false, beschermd: false }, mis = { plaats: 'Lyon', minuten: 10, minimaal: 120, krap: true, teKort: true, beschermd: false };
  assert.match(opTijd({ a, t, security: rijen }).antwoord, /ongeveer 12 minuten/, 'niet de voorrangsrij en niet een dichte rij');
  for (const x of [{ elders: true }, { vertrokken: true }]) assert.doesNotMatch(opTijd(Object.assign({ a, t, security: rijen }, x)).antwoord, /controle/, 'van elders, of al weg: onze controle zegt niets');
  assert.match(opTijd({ a, t, security: [], voor: krap }).doe, /krap/, 'ook op het stuk na een krappe overstap');
  assert.match(rechten({ a, v: { soort: 'vertrek' }, t: { extra: 120 } }).antwoord, /eten en drinken/, 'precies twee uur'); assert.match(rechten({ a, v: { soort: 'vertrek' }, t: { extra: 119 } }).antwoord, /geen annulering of lange vertraging gemeld/);
  assert.match(rechten({ a, v: { soort: 'vertrek' }, t, voor: mis }).doe, /reisverzekering/); assert.match(rechten({ a, v: { soort: 'vertrek' }, t, voor: Object.assign({}, mis, { beschermd: true }) }).doe, /andere verbinding/);
});

test('opruimen: alleen wat klaar is gaat weg, en nooit een levende boeking, een koffer of een vlucht waar nog iemand op staat', () => {
  const { snoei } = require('../server/kern/luchthaven/order-regels'), l = { orders: [], koffers: [{ boekingId: 'koffer' }], vluchten: [{ id: 'bezet', datum: dag(-9) }, { id: 'leeg', datum: dag(-9) }, { id: 'straks', datum: dag(9) }],
    boekingen: [{ id: 'leeft', vluchtId: 'bezet', status: 'ingecheckt' }, { id: 'koffer', vluchtId: 'leeg', status: 'geannuleerd' }, { id: 'klaar', vluchtId: 'leeg', status: 'geannuleerd' }] };
  snoei(l, 0, 0); assert.deepEqual([l.boekingen.map(x => x.id), l.vluchten.map(x => x.id)], [['leeft', 'koffer'], ['bezet', 'straks']]);
});

test('een rit die precies op tijd is, met de marge erbij, blijft staan', () => {
  const uur = n => new Date(Date.UTC(2099, 2, 10) + n * 3600000).toISOString(), w1 = { plaats: 'Londen', van: { label: 'Heathrow' }, naar: { label: 'Gatwick' }, landt: uur(10), vertrekt: uur(12.5) }, rit = { kant: 'over-0', wissel: merk(w1), anker: uur(10), vertrekAt: uur(10.5), minuten: 60 }, reis = { onderdelen: [rit] };
  assert.equal(besluit(reis, rit, { wissels: [w1] }).doe, 'blijft'); assert.equal(besluit(reis, rit, { wissels: [Object.assign({}, w1, { vertrekt: uur(12.49) })] }).doe, 'zelf');
  reis.onderdelen.push({ kant: 'over-0', anker: uur(10), vertrekAt: uur(11), minuten: 60 }); assert.equal(besluit(reis, rit, { wissels: [w1] }).doe, 'zelf', 'de taxi is op tijd, maar de bus erna niet');
});
