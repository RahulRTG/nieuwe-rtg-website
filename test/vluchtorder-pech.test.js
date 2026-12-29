/* ALS HET ANDERS LOOPT DAN HET LID ZAG (kern/luchthaven/order-*.js, verbinding*.js,
   vluchten.js), met een klok die de proef verzet. Wat hier bewezen wordt:
   - wie zijn aansluiting miste kan omboeken, ook als die al weg is, tot een etmaal
     daarna; dan heet de reis gewoon gevlogen;
   - wie al onderweg is krijgt elke route die op zijn landing aansluit, en een
     aankomst die in de lucht uitloopt vertrekt niet opnieuw;
   - boeken en akkoord geven gaat alleen met het kenmerk van wat het lid zag;
   - het geld: de airline betaalt haar eigen stuk en niet meer, een kaartje is bij
     annuleren en omboeken hetzelfde waard, en wat vervalt staat er eerlijk bij;
   - schrapt de airline de heenreis, dan gaat haar terugreis zo nodig kosteloos mee;
   - een keuze die aan de balie moet, staat er niet; een reis die nog komt altijd;
   - zoeken kent de dag ter plaatse, noemt elke dag waarop het wel kan, en houdt
     niemand op die boekt;
   - het scherm stuurt het kenmerk terug zoals het kwam, en zegt wat er eerst moet;
   - ging er een richting mis, dan passen heen en terug daarna nog achter elkaar;
   - wat er over annuleren staat, is wat annuleren daarna zegt;
   - de order, het bericht en de reisinformatie zeggen in elke stand hetzelfde;
   - een vertraging of annulering ligt vast voordat het bericht daarover uitgaat, en
     nog eens dezelfde tik telt niet dubbel maar maakt dat bericht af;
   - vallen er twee vluchten tegelijk uit, dan komt geen bericht dubbel, en verandert
     er iets terwijl er een bericht uitgaat, dan hoort het lid dat ook.
   Draai los: node --test test/vluchtorder-pech.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

/* Tellen of er binnen de schrijftransactie gezocht wordt: dat moet voor de kern
   laadt, want die houdt zijn eigen verwijzing naar de zoeker. */
const Z = require('../server/kern/luchthaven/verbinding-zoek');
const teller = { binnen: false, zoek: 0, inTransactie: 0 }, echteZoek = Z.zoek;
Z.zoek = (...a) => { teller.zoek++; if (teller.binnen) teller.inTransactie++; return echteZoek(...a); };
const V = require('../server/kern/luchthaven/verbinding');
const { maakLuchthaven } = require('../server/kern/luchthaven');
const melding = require('./lib/meldingstub');

const klok = iso => test.mock.timers.setTime(Date.parse(iso));
test.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-03-01T09:00:00Z') });
const D = '2027-03-10', S = key => ({ key });
const plek = (label, meer) => Object.assign({ label, lat: 40, lng: 1 }, meer);
let nr = 0;
const idem = () => 'pech-' + (++nr);

/* Tijden zijn Nederlandse tijd (in maart een uur voor op UTC); bij een aankomst is
   `tijd` het uur van landen, zoals op het bord. */
function wereld(extra) {
  klok('2027-03-01T09:00:00Z');
  const db = { data: {} }, berichten = [];
  let rij = Promise.resolve(), vast = null;
  const bewerkCollectie = (naam, fn) => (rij = rij.catch(() => {}).then(async () => { await null; const k = structuredClone((vast || db.data)[naam] || {});
    teller.binnen = true; let uit; try { uit = fn(k); } finally { teller.binnen = false; } db.data[naam] = k; if (vast) vast[naam] = structuredClone(k); return uit; }));
  /* Een nieuw verzoek op PostgreSQL: een transactie leest vanaf nu wat er vastligt, en
     een gewone wijziging die daar nog niet bij hoort is daarna weg. */
  const alsPostgres = () => { vast = structuredClone(db.data); return naam => vast[naam]; };
  const { lucht } = maakLuchthaven({ db, save() {}, bewerkCollectie, crypto, visumtaakVan: () => null,
    kern: () => Object.assign({ reiswereld: { komend: () => ({ komend: [], stil: [] }) }, ervaringLid: { agendaVoor: () => ({ dagen: [] }) }, agenda: { lijst: () => [] }, reiswijzer: () => ({ status: 404 }),
      notify: melding((key, m) => berichten.push(m.title)), mobiliteitReis: { heelGevolg: () => ({ regels: [], bijkomend: 0 }), heelVolg: async () => ({ verzet: 0, mislukt: [] }) } }, extra) });
  const goed = r => { assert.ok(r.ok, JSON.stringify(r)); return r; };
  const zet = (id, m) => lucht.verkoopZet('t', id, Object.assign({ stoelen: 50, prijs: 10000 }, m)).then(goed);
  const weg = async (nummer, naar, tijd, minuten, m, datum = D) => { const v = goed(lucht.vluchtMaak('t', { nummer, bestemming: naar, datum, tijd })).vlucht; await zet(v.id, Object.assign({ aankomst: plek(naar, { minuten }) }, m)); return v.id; };
  const tussen = async (nummer, van, naar, tijd, minuten, m, datum = D) => goed(await lucht.eldersMaak('t', Object.assign({ nummer, bestemming: naar, datum, tijd, stoelen: 50, prijs: 10000,
    vertrek: plek(van, { plaats: van }), aankomst: plek(naar, { minuten }) }, m))).vluchtId;
  const thuis = async (nummer, van, tijd, minuten, m, datum = D) => { const v = goed(lucht.vluchtMaak('t', { nummer, soort: 'aankomst', bestemming: 'RTG Airport', datum, tijd })).vlucht; await zet(v.id, Object.assign({ vertrek: plek(van, { plaats: van, minuten }) }, m)); return v.id; };
  const kenmerk = id => { const vb = id && V.verbinding(db.data.luchthaven, id); return vb ? V.kenmerk(vb) : undefined; };
  const maak = (id, prijs, m = {}, key = 'x') => lucht.orderMaak(S(key), 'C ' + key, Object.assign({ id, aantal: 1, prijs, kenmerk: kenmerk(id), terugKenmerk: kenmerk(m.terug), idem: idem() }, m));
  const order = async () => (await lucht.mijnOrders('x')).orders[0];
  const kijk = async (id, wens) => lucht.orderVoorstel(S('x'), id, wens);
  const ja = (id, wens, p, m) => lucht.orderWijzig(S('x'), id, Object.assign({ versie: p.versie, verschil: p.verschil, bijkomend: p.gevolgen.bijkomend, kenmerk: p.kenmerk, idem: idem() }, wens, m));
  const wijzig = async (id, wens) => { const v = await kijk(id, wens); return v.error ? v : ja(id, wens, v.voorstel); };
  const naar = (vluchtId, richting) => ({ soort: 'verplaats', vluchtId, richting });
  const laat = (id, ...minuten) => minuten.reduce((p, m) => p.then(() => lucht.vluchtVertraag('t', id, m, 'mist')).then(goed), Promise.resolve());
  const schrap = id => lucht.vluchtStatus('t', id, 'geannuleerd').then(goed);
  const status = (id, s) => { db.data.luchthaven.vluchten.find(v => v.id === id).status = s; };
  /* wat de vragen over een vlucht zeggen, als [antwoord, wat u kunt doen] */
  const info = async (vluchtId, ...welke) => { const r = goed(await lucht.reisinfo('x', db.data.luchthaven.boekingen.find(q => q.vluchtId === vluchtId && q.key === 'x').id, (await lucht.mijnOrders('x')).orders)).antwoorden; return welke.map(n => { const x = r.find(y => y.id === n); return [x.antwoord, x.doe]; }); };
  return { db, lucht, berichten, goed, zet, weg, tussen, thuis, maak, order, kijk, ja, wijzig, naar, laat, schrap, status, info, alsPostgres };
}
const EEN = { airline: 'Een' }, TWEE = { airline: 'Twee' }, DRIE = { airline: 'Drie' };
const ids = rij => rij.map(x => x.id);

/* ---------- gestrand ---------- */
test('een gemiste aansluiting die al weg is: omboeken kan nog, tot een etmaal na dat vertrek', async () => {
  const w = wereld(), a = await w.weg('A1', 'Parijs', '10:00', 90, EEN), b = await w.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, EEN), b2 = await w.tussen('B2', 'Parijs', 'Oslo', '20:00', 120, EEN), b3 = await w.tussen('B3', 'Parijs', 'Oslo', '15:00', 120, EEN, '2027-03-12');
  const o = w.goed(await w.maak(a + '+' + b, 20000)).order;
  await w.laat(a, 180); klok('2027-03-10T13:35:00Z'); w.status(a, 'vertrokken');   // 14:35: net geland, B1 ging om 14:00
  let nu = await w.order(); assert.equal(nu.status, 'overstap-gemist'); assert.deepEqual(ids(nu.alternatieven), [a + '+' + b2]);
  klok('2027-03-11T12:59:00Z'); nu = await w.order(); assert.equal(nu.status, 'overstap-gemist', 'een etmaal lang'); assert.deepEqual(nu.alternatieven, [], 'B3 gaat pas na meer dan een etmaal wachten');
  klok('2027-03-10T13:35:00Z'); const na = w.goed(await w.wijzig(o.id, w.naar(a + '+' + b2))).order; assert.deepEqual([na.status, na.totaal], ['actief', 20000]);
  /* wie het toch haalde, of gewoon thuis is, hoort daarna niets meer */
  const u = wereld(), c = await u.weg('A1', 'Parijs', '10:00', 90, EEN), d = await u.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, EEN); await u.tussen('B2', 'Parijs', 'Oslo', '15:00', 120, EEN, '2027-03-11');
  const p = u.goed(await u.maak(c + '+' + d, 20000)).order; await u.laat(c, 180); u.status(c, 'vertrokken'); klok('2027-03-11T13:01:00Z');
  nu = await u.order(); assert.deepEqual([nu.status, nu.alternatieven], ['actief', []]); assert.match((await u.kijk(p.id, u.naar(c + '+' + d))).error, /al vertrokken; de order verandert niet meer/);
  assert.ok(b3);
});

test('gestrand bij drie vluchten, bij heen en terug op een dag, tijdens het boarden, en na een heel late landing', async () => {
  const w = wereld(), a = await w.weg('A1', 'Parijs', '10:00', 90, EEN), b = await w.tussen('B1', 'Parijs', 'Oslo', '14:00', 90, EEN), c = await w.tussen('C1', 'Oslo', 'Bergen', '22:00', 60, EEN), b2 = await w.tussen('B2', 'Parijs', 'Oslo', '18:00', 90, EEN);
  const o = w.goed(await w.maak([a, b, c].join('+'), 30000)).order; await w.laat(a, 180); klok('2027-03-10T13:35:00Z'); w.status(a, 'vertrokken');
  assert.deepEqual(ids((await w.order()).alternatieven), [[a, b2, c].join('+')], 'de laatste vlucht haalt hij nog, dus die blijft');
  assert.equal(w.goed(await w.wijzig(o.id, w.naar([a, b2, c].join('+')))).order.totaal, 30000);

  const r = wereld(), h = await r.weg('H1', 'Parijs', '10:00', 90, EEN), t = await r.thuis('T1', 'Parijs', '15:30', 90, EEN), t2 = await r.thuis('T2', 'Parijs', '21:30', 90, EEN);
  const q = r.goed(await r.maak(h, 20000, { terug: t })).order; await r.laat(h, 180); klok('2027-03-10T13:35:00Z'); r.status(h, 'vertrokken');
  const nu = await r.order(); assert.deepEqual([nu.status, nu.terugStatus, ids(nu.terugAlternatieven)], ['actief', 'terugreis-gemist', [t2]]);
  assert.equal(r.goed(await r.wijzig(q.id, r.naar(t2, 'terug'))).order.totaal, 20000);

  const v = wereld(), i = await v.thuis('I1', 'Parijs', '11:30', 90, EEN), u = await v.weg('U1', 'Praag', '12:45', 90, EEN), u2 = await v.weg('U2', 'Praag', '18:00', 90, EEN);
  const z = v.goed(await v.maak(i + '+' + u, 20000)).order; klok('2027-03-10T09:50:00Z'); await v.laat(i, 60); v.status(u, 'boarding');
  assert.deepEqual(ids((await v.order()).alternatieven), [i + '+' + u2], 'het instappen begon zonder hem'); assert.equal(v.goed(await v.wijzig(z.id, v.naar(i + '+' + u2))).ok, true);

  const l = wereld(), x = await l.weg('A1', 'Parijs', '10:00', 90, EEN), y = await l.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, EEN), y2 = await l.tussen('B2', 'Parijs', 'Oslo', '23:00', 120, EEN, '2027-03-11');
  const k = l.goed(await l.maak(x + '+' + y, 20000)).order; await l.laat(x, 720, 720, 240); klok('2027-03-11T14:45:00Z'); l.status(x, 'vertrokken');   // landt pas op 11 maart om 15:30
  assert.deepEqual(ids((await l.order()).alternatieven), [x + '+' + y2], 'zijn etmaal begint bij zijn eigen landing'); assert.equal(l.goed(await l.wijzig(k.id, l.naar(x + '+' + y2))).ok, true);
});

/* ---------- keuzes onderweg ---------- */
test('wie onderweg is houdt de route die aansluit, ook als er een goedkopere is die hij niet haalt', async () => {
  const w = wereld(), a = await w.weg('A1', 'Parijs', '10:00', 90, EEN), b = await w.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, EEN);
  const g1 = await w.tussen('G1', 'Parijs', 'Praag', '12:45', 60, Object.assign({}, EEN, { prijs: 9000 })), g2 = await w.tussen('G2', 'Praag', 'Oslo', '18:00', 60, DRIE);
  await w.tussen('H1', 'Parijs', 'Praag', '13:00', 60, Object.assign({}, TWEE, { prijs: 8000 }));   // later weg en goedkoper, maar zelfstandig: daar zijn twee uur voor nodig
  const o = w.goed(await w.maak(a + '+' + b, 20000)).order; await w.schrap(b); klok('2027-03-10T10:35:00Z'); w.status(a, 'vertrokken');
  assert.deepEqual(ids((await w.order()).alternatieven), [[a, g1, g2].join('+')]);
  assert.equal(w.goed(await w.wijzig(o.id, w.naar([a, g1, g2].join('+')))).order.totaal, 20000);
});

test('een aankomst die in de lucht uitloopt landt later, en vertrekt niet opnieuw', async () => {
  const w = wereld(), t1 = await w.thuis('T1', 'Parijs', '11:30', 90, EEN), b = await w.weg('B1', 'Praag', '12:45', 90, EEN), b2 = await w.weg('B2', 'Praag', '18:00', 90, EEN), t2 = await w.thuis('T2', 'Parijs', '14:30', 90, EEN);
  const o = w.goed(await w.maak(t1 + '+' + b, 20000)).order;
  await w.laat(t1, 15); let deel = (await w.order()).heen.delen[0]; assert.deepEqual([deel.vertrek.tijd, deel.aankomst.tijd], ['10:15', '11:45'], 'voor het vertrek schuift alles op');
  klok('2027-03-10T09:30:00Z'); await w.laat(t1, 60);   // 10:30, hij vliegt een kwartier
  const nu = await w.order(); deel = nu.heen.delen[0]; assert.deepEqual([deel.vertrek.tijd, deel.aankomst.tijd], ['10:15', '12:45'], 'alleen de landing');
  assert.deepEqual(ids(nu.alternatieven), [t1 + '+' + b2], 'verder vanaf ons veld, en niet uit de stad die hij net verliet');
  assert.equal((await w.maak(t1, 10000, {}, 'y')).status, 404, 'een toestel in de lucht is niet te koop'); assert.match((await w.kijk(o.id, { soort: 'annuleer' })).error, /al vertrokken/);
  assert.equal((await w.lucht.verkoopZet('t', t1, { stoelen: 50, prijs: 10000, airline: 'Een', vertrek: plek('Parijs', { plaats: 'Parijs', minuten: 90 }) })).ok, true, 'de reisduur die de verkoper opgaf staat er nog');
  assert.ok(t2);
});

/* ---------- het kenmerk ---------- */
test('akkoord geldt voor wat het lid zag: andere tijden, een ander verlies of geen kenmerk geeft 409 zonder wijziging', async () => {
  const w = wereld(), a = await w.weg('A1', 'Oslo', '10:00', 90, EEN), b = await w.weg('B1', 'Oslo', '17:00', 90, EEN), o = w.goed(await w.maak(a, 10000)).order;
  const probeer = async (wens, tussendoor, waarom) => {
    const p = w.goed(await w.kijk(o.id, wens)).voorstel; await tussendoor(); const voor = JSON.stringify(w.db.data);
    const nu = w.goed(await w.kijk(o.id, wens)).voorstel; assert.deepEqual([nu.versie, nu.verschil], [p.versie, p.verschil], waarom + ': versie en verschil bleven gelijk');
    const uit = await w.ja(o.id, wens, p); assert.equal(uit.status, 409, waarom); assert.match(uit.error, /niets gewijzigd/); assert.equal(JSON.stringify(w.db.data), voor, waarom + ': er is niets geschreven');
  };
  await probeer(w.naar(b), () => w.laat(b, 720), 'de nieuwe vlucht loopt uit');
  await probeer(w.naar(b), () => w.laat(a, 30), 'de vlucht die hij heeft loopt uit');
  await probeer({ soort: 'annuleer' }, () => w.schrap(a), 'eerst onbekend, nu zeker terug');
  const p = w.goed(await w.kijk(o.id, w.naar(b))).voorstel;
  assert.equal((await w.ja(o.id, w.naar(b), p, { kenmerk: undefined })).status, 409, 'zonder kenmerk'); assert.equal(w.goed(await w.ja(o.id, w.naar(b), p)).order.versie, 2);
  /* wat hij kwijtraakt gaat van niets naar 100 euro, bij hetzelfde verschil */
  const u = wereld(), c = await u.weg('A1', 'Parijs', '08:00', 90, EEN), d = await u.tussen('B1', 'Parijs', 'Oslo', '12:00', 60, TWEE), e = await u.tussen('C1', 'Oslo', 'Bergen', '16:00', 60, DRIE), x = await u.tussen('X1', 'Parijs', 'Bergen', '20:00', 60, DRIE);
  const q = u.goed(await u.maak([c, d, e].join('+'), 30000)).order; await u.schrap(e);
  const eerst = u.goed(await u.kijk(q.id, u.naar(c + '+' + x))).voorstel; assert.deepEqual([eerst.verschil, eerst.kwijt], [0, 0]);
  await u.laat(c, 120); const straks = u.goed(await u.kijk(q.id, u.naar(c + '+' + x))).voorstel; assert.deepEqual([straks.verschil, straks.kwijt], [0, 10000]);
  assert.equal((await u.ja(q.id, u.naar(c + '+' + x), eerst)).status, 409); assert.equal(u.goed(await u.ja(q.id, u.naar(c + '+' + x), straks)).order.totaal, 20000 + 10000);
  /* en andersom, zonder dat er een tijd verandert: de airline schrapt wat hij kwijt was */
  const k = wereld(), g = await k.weg('A1', 'Parijs', '10:00', 90, EEN), h = await k.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, TWEE), j = await k.tussen('B2', 'Parijs', 'Oslo', '20:00', 120, Object.assign({}, TWEE, { prijs: 0 }));
  const r = k.goed(await k.maak(g + '+' + h, 20000)).order; await k.laat(g, 120); const voor = k.goed(await k.kijk(r.id, k.naar(g + '+' + j))).voorstel; await k.schrap(h); const na = k.goed(await k.kijk(r.id, k.naar(g + '+' + j))).voorstel;
  assert.deepEqual([voor.verschil, voor.kwijt, na.verschil, na.kwijt], [0, 10000, 0, 0]); assert.equal((await k.ja(r.id, k.naar(g + '+' + j), voor)).status, 409);
});

test('boeken gaat ook alleen met het kenmerk dat zoeken, het bord en de hele reis geven', async () => {
  const w = wereld(), a = await w.weg('A1', 'Oslo', '10:00', 90, EEN), t = await w.thuis('T1', 'Oslo', '18:00', 90, EEN, '2027-03-12');
  const zoek = () => w.lucht.reisZoek(S('x'), { naar: 'Oslo', datum: D, terugDatum: '2027-03-12' }), z = await zoek(), heen = z.heen.routes[0], terug = z.terug.routes[0];
  const bord = w.lucht.bord({}).vluchten.find(v => v.id === a).verkoop; assert.ok(heen.kenmerk && terug.kenmerk); assert.deepEqual([bord.kenmerk, w.lucht.reisVlucht(a, 1).kenmerk], [heen.kenmerk, heen.kenmerk], 'overal hetzelfde');
  const boek = m => w.lucht.orderMaak(S('x'), 'X', Object.assign({ id: a, terug: t, aantal: 1, prijs: 20000, kenmerk: heen.kenmerk, terugKenmerk: terug.kenmerk, idem: idem() }, m));
  const nee = async (m, waarom) => { const r = await boek(m); assert.equal(r.status, 409, waarom); assert.match(r.error, /tijden of voorwaarden/, waarom); };
  await nee({ kenmerk: undefined }, 'zonder kenmerk'); await nee({ terugKenmerk: undefined }, 'zonder dat van de terugreis'); await nee({ kenmerk: terug.kenmerk, terugKenmerk: heen.kenmerk }, 'verwisseld');
  await w.laat(t, 60); await nee({}, 'de terugreis loopt uit'); await w.laat(a, 720); await nee({ terug: undefined, prijs: 10000 }, 'de heenreis loopt uit, voor dezelfde prijs');
  assert.deepEqual([w.db.data.luchthaven.orders.length, w.db.data.luchthaven.boekingen.length], [0, 0], 'er is niets vastgelegd');
  const nieuw = await w.lucht.reisZoek(S('x'), { naar: 'Oslo', datum: D }); await w.zet(a, Object.assign({ aankomst: plek('Oslo', { minuten: 90 }), terugDeel: 0 }, EEN));
  await nee({ terug: undefined, prijs: 10000, kenmerk: nieuw.heen.routes[0].kenmerk }, 'een andere voorwaarde bij annuleren');
});

/* ---------- het geld ---------- */
test('gemist en geschrapt in een reis: de airline betaalt alleen haar eigen stuk', async () => {
  const w = wereld(), P = (m, prijs) => Object.assign({}, m, { prijs });
  const a = await w.weg('A1', 'Parijs', '08:00', 90, EEN), b = await w.tussen('B1', 'Parijs', 'Oslo', '12:00', 60, TWEE), c = await w.tussen('C1', 'Oslo', 'Bergen', '16:00', 60, DRIE);
  const b2 = await w.tussen('B2', 'Parijs', 'Oslo', '18:00', 60, P(TWEE, 30000)), c2 = await w.tussen('C2', 'Oslo', 'Bergen', '22:00', 60, P(DRIE, 40000)), x = await w.tussen('X1', 'Parijs', 'Bergen', '21:00', 60, P(DRIE, 50000));
  const o = w.goed(await w.maak([a, b, c].join('+'), 30000)).order, kost = async id => { const p = w.goed(await w.kijk(o.id, w.naar(id))).voorstel; return [p.verschil, p.kwijt]; };
  await w.laat(a, 120); assert.deepEqual(await kost([a, b2, c2].join('+')), [70000, 20000], 'niets geschrapt: allebei voor eigen rekening');
  await w.schrap(c); assert.deepEqual(await kost([a, b2, c2].join('+')), [30000, 10000], 'Drie vervangt C1, het lid betaalt B2');
  assert.deepEqual(await kost(a + '+' + x), [40000, 10000], 'komt de nieuwe route niet langs Oslo, dan telt C1 mee voor wat hij kostte');
  assert.equal(w.goed(await w.wijzig(o.id, w.naar([a, b2, c2].join('+')))).order.totaal, 60000);
});

test('annuleren na pech: per vlucht wat haar eigen voorwaarde en haar eigen airline zeggen', async () => {
  const stand = async (deel, tussendoor) => {
    const w = wereld(), T = m => Object.assign({ terugDeel: deel }, m), a = await w.weg('A1', 'Parijs', '08:00', 90, T(EEN)), b = await w.tussen('B1', 'Parijs', 'Oslo', '10:45', 60, T(EEN)), c = await w.tussen('C1', 'Oslo', 'Bergen', '16:00', 60, Object.assign({ prijs: 5000 }, DRIE));
    const o = w.goed(await w.maak([a, b, c].join('+'), 25000)).order; await w.laat(a, 60); if (tussendoor) await tussendoor(w, c);
    const t = w.goed(await w.kijk(o.id, { soort: 'annuleer' })).voorstel.terug; return [t.zeker, t.onbekend, t.kwijt];
  };
  assert.deepEqual(await stand(100), [20000, 5000, 0], 'wat volgens de voorwaarden terugkomt, blijft zeker');
  assert.deepEqual(await stand(50), [10000, 15000, 0], 'de helft is zeker, over de rest gaat de airline');
  assert.deepEqual(await stand(0, (w, c) => w.schrap(c)), [5000, 20000, 0], 'Drie schrapte, dus alleen het kaartje van Drie is zeker');
});

test('een andere eerste vlucht om de tweede te halen: gewoon het prijsverschil, zonder verhaal over de airline', async () => {
  for (const [prijs, verschil, tekst] of [[4000, -6000, /verschil in prijs/], [16000, 6000, /^Annuleert u daarna nog, dan is niet bekend of u iets terugkrijgt\.$/]]) {
    const w = wereld(), a0 = await w.weg('A0', 'Parijs', '07:00', 90, Object.assign({}, EEN, { prijs })), a = await w.weg('A1', 'Parijs', '10:00', 90, EEN), b = await w.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, TWEE);
    const o = w.goed(await w.maak(a + '+' + b, 20000)).order; await w.laat(a, 120); assert.equal((await w.order()).status, 'overstap-gemist');
    const p = w.goed(await w.kijk(o.id, w.naar(a0 + '+' + b))).voorstel; assert.deepEqual([p.verschil, p.kwijt], [verschil, 0]); assert.match(p.toelichting, tekst); assert.doesNotMatch(p.toelichting, /beschermd|airline moet/);
    assert.equal(w.goed(await w.ja(o.id, w.naar(a0 + '+' + b), p)).order.totaal, 20000 + verschil);
  }
});

test('een verloren kaartje dat nog niet weg is houdt zijn waarde: omboeken en annuleren zeggen hetzelfde', async () => {
  for (const [terugDeel, prijs, verwacht, tekst] of [
    [100, 30000, [20000, 0], /telt volgens de voorwaarden € 100,00 nog mee\. Nieuwe betaalt u zelf/], [50, 30000, [25000, 5000], /€ 50,00 nog mee en vervalt € 50,00\./],
    [100, 2000, [-8000, 0], /€ 100,00 nog mee/], [50, 2000, [-3000, 5000], /€ 50,00 nog mee en vervalt € 50,00/],
    [0, 30000, [30000, 10000], /\(€ 100,00\) vervallen, en nieuwe betaalt u zelf/], [undefined, 30000, [30000, 10000], /\(€ 100,00\) vervallen/]]) {
    const w = wereld(), a = await w.weg('A1', 'Parijs', '10:00', 90, EEN), b = await w.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, Object.assign({}, TWEE, { terugDeel })), b2 = await w.tussen('B2', 'Parijs', 'Oslo', '20:00', 120, Object.assign({}, TWEE, { prijs }));
    const o = w.goed(await w.maak(a + '+' + b, 20000)).order; await w.laat(a, 120);
    const zeker = w.goed(await w.kijk(o.id, { soort: 'annuleer' })).voorstel.terug.per[1].zeker, p = w.goed(await w.kijk(o.id, w.naar(a + '+' + b2))).voorstel;
    assert.deepEqual([p.verschil, p.kwijt], verwacht, terugDeel + ' procent, nieuw ' + prijs); assert.equal(10000 - p.kwijt, zeker, 'hetzelfde kaartje is hetzelfde waard'); assert.match(p.toelichting, tekst); assert.doesNotMatch(p.toelichting, /€ 0,00/);
    const na = w.goed(await w.ja(o.id, w.naar(a + '+' + b2), p)).order; assert.equal(na.totaal, 20000 + p.verschil);
    /* een prijs van niets vervalt ook niet */
  }
  const w = wereld(), a = await w.weg('A1', 'Parijs', '10:00', 90, EEN), b = await w.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, Object.assign({}, TWEE, { prijs: 0 })), b2 = await w.tussen('B2', 'Parijs', 'Oslo', '20:00', 120, TWEE);
  const o = w.goed(await w.maak(a + '+' + b, 10000)).order; await w.laat(a, 120); assert.match(w.goed(await w.kijk(o.id, w.naar(a + '+' + b2))).voorstel.toelichting, /Die vluchten vervallen, en nieuwe betaalt u zelf/);
  /* na het vertrek geldt de voorwaarde niet meer: dan is het kaartje weg */
  const u = wereld(), c = await u.weg('A1', 'Parijs', '10:00', 90, EEN), d = await u.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, Object.assign({}, TWEE, { terugDeel: 100 })), d2 = await u.tussen('B2', 'Parijs', 'Oslo', '20:00', 120, TWEE);
  const q = u.goed(await u.maak(c + '+' + d, 20000)).order; await u.laat(c, 180); klok('2027-03-10T13:35:00Z'); u.status(c, 'vertrokken'); const p = u.goed(await u.kijk(q.id, u.naar(c + '+' + d2))).voorstel; assert.deepEqual([p.verschil, p.kwijt], [10000, 10000]);
});

test('een kaartje zonder terugbetaling blijft dat na een ruil, ook als we de nieuwe voorwaarde niet kennen', async () => {
  const w = wereld(), a = await w.weg('A0', 'Oslo', '08:00', 90, Object.assign({ terugDeel: 0 }, EEN)), b = await w.weg('B1', 'Oslo', '12:00', 90, EEN), c = await w.weg('C1', 'Oslo', '16:00', 90, Object.assign({ terugDeel: 100 }, EEN));
  const o = w.goed(await w.maak(a, 10000)).order;
  for (const id of [b, c]) { w.goed(await w.wijzig(o.id, w.naar(id))); const t = w.goed(await w.kijk(o.id, { soort: 'annuleer' })).voorstel.terug; assert.deepEqual([t.zeker, t.onbekend, t.kwijt], [0, 0, 10000]); }
});

/* ---------- heen en terug ---------- */
test('de airline schrapt de heenreis van een dagretour: eerst kosteloos een latere terugreis, daarna de heenreis', async () => {
  const w = wereld(), h = await w.weg('H1', 'Parijs', '08:00', 90, EEN), t = await w.thuis('T1', 'Parijs', '20:00', 90, Object.assign({ terugDeel: 0 }, EEN, { prijs: 12000 }));
  const h2 = await w.weg('H2', 'Parijs', '08:00', 90, Object.assign({}, EEN, { prijs: 15000 }), '2027-03-11'), t2 = await w.thuis('T2', 'Parijs', '20:00', 90, Object.assign({}, EEN, { prijs: 30000 }), '2027-03-11');
  await w.thuis('T0', 'Parijs', '23:00', 90, EEN);   // later op dezelfde dag: daar heeft hij niets aan
  const o = w.goed(await w.maak(h, 22000, { terug: t })).order; let p = w.goed(await w.kijk(o.id, w.naar(t2, 'terug'))).voorstel; assert.equal(p.verschil, 18000, 'zonder pech is het zijn eigen keuze');
  await w.schrap(h); let nu = await w.order(); assert.deepEqual([nu.status, nu.terugStatus, nu.alternatieven, nu.eerstTerug, ids(nu.terugAlternatieven)], ['vlucht-vervallen', 'actief', [], true, [t2]]);
  const weg = w.goed(await w.kijk(o.id, { soort: 'annuleer' })).voorstel.terug; assert.deepEqual([weg.zeker, weg.onbekend, weg.kwijt], [10000, 12000, 0], 'over de terugreis gaat dezelfde airline');
  p = w.goed(await w.kijk(o.id, w.naar(t2, 'terug'))).voorstel; assert.deepEqual([p.verschil, p.kwijt], [0, 0]); assert.match(p.toelichting, /past geen andere heenreis.*kost u niets extra/);
  w.goed(await w.ja(o.id, w.naar(t2, 'terug'), p)); nu = await w.order(); assert.deepEqual([nu.eerstTerug, ids(nu.alternatieven)], [false, [h2]]);
  assert.equal(w.goed(await w.wijzig(o.id, w.naar(h2))).order.totaal, 22000);
});

test('de terugreis gaat niet gratis mee als dat niet hoeft, of als er een andere airline vliegt', async () => {
  const w = wereld(), h = await w.weg('H1', 'Parijs', '08:00', 90, EEN), h2 = await w.weg('H2', 'Parijs', '10:00', 90, EEN), t = await w.thuis('T1', 'Parijs', '20:00', 90, EEN), t2 = await w.thuis('T2', 'Parijs', '20:00', 90, Object.assign({}, EEN, { prijs: 30000 }), '2027-03-11');
  const o = w.goed(await w.maak(h, 20000, { terug: t })).order; await w.schrap(h); const nu = await w.order(); assert.deepEqual([ids(nu.alternatieven), nu.eerstTerug], [[h2], false]);
  const p = w.goed(await w.kijk(o.id, w.naar(t2, 'terug'))).voorstel; assert.deepEqual([p.verschil, p.toelichting], [20000, 'Annuleert u daarna nog, dan is niet bekend of u voor deze terugreis iets terugkrijgt.'], 'er past nog een heenreis bij zijn eigen terugreis');
  const u = wereld(), a = await u.weg('H1', 'Parijs', '08:00', 90, EEN), b = await u.thuis('T1', 'Parijs', '20:00', 90, TWEE), c = await u.thuis('T2', 'Parijs', '20:00', 90, Object.assign({}, TWEE, { prijs: 30000 }), '2027-03-11'); await u.weg('H2', 'Parijs', '08:00', 90, EEN, '2027-03-11');
  const q = u.goed(await u.maak(a, 20000, { terug: b })).order; await u.schrap(a); assert.equal((await u.order()).eerstTerug, true); assert.equal(u.goed(await u.kijk(q.id, u.naar(c, 'terug'))).voorstel.verschil, 20000, 'Twee staat niet in voor wat Een schrapte');
});

/* ---------- wat er staat ---------- */
test('is er iemand ingecheckt, dan staat er geen keuze die daarna geweigerd wordt', async () => {
  const w = wereld(), a = await w.weg('A1', 'Oslo', '10:00', 90, EEN); await w.weg('A2', 'Oslo', '15:00', 90, EEN);
  const o = w.goed(await w.maak(a, 10000, { aantal: 2 })).order; assert.equal((await w.order()).alternatieven.length, 1); w.status(a, 'inchecken'); assert.equal((await w.order()).alternatieven.length, 1);
  w.goed(await w.lucht.incheck(S('x'), o.reizigers[1].boekingId, { koffers: 0 })); let nu = await w.order(); assert.deepEqual([nu.alternatieven, nu.balie], [[], ['heen']]);
  assert.match((await w.lucht.incheck(S('x'), o.reizigers[1].boekingId, {})).error, /^U bent al ingecheckt/, 'een lid is hier u');
  await w.schrap(a); nu = await w.order(); assert.deepEqual([nu.alternatieven.length, nu.balie], [1, []], 'na het schrappen kiest hij zelf');
});

test('een aansluiting elders blijft voor het personeel staan tot een etmaal na het geplande vertrek', async () => {
  const w = wereld(), a = await w.weg('A1', 'Parijs', '10:00', 90, EEN), b = await w.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, EEN), b2 = await w.tussen('B2', 'Parijs', 'Oslo', '20:00', 120, EEN);
  const o = w.goed(await w.maak(a + '+' + b, 20000)).order, lijst = async () => ids((await w.lucht.orderLijst()).verkoop); klok('2027-03-10T13:01:00Z'); w.status(a, 'vertrokken');
  assert.deepEqual((await lijst()).sort(), [b, b2].sort(), 'een minuut na het geplande vertrek'); await w.schrap(b);   // aan de gate bleek dat hij niet gaat
  assert.deepEqual(w.berichten, ['Uw reis gaat niet door zoals geboekt']); assert.equal(w.goed(await w.wijzig(o.id, w.naar(a + '+' + b2))).order.totaal, 20000);
  klok('2027-03-11T18:59:00Z'); assert.deepEqual(await lijst(), [b2]); klok('2027-03-11T19:01:00Z'); assert.deepEqual(await lijst(), []);
});

test('een krappe overstap die gehaald is staat een nieuwe vlucht voor de rest niet in de weg', async () => {
  const w = wereld(), a = await w.weg('A1', 'Lyon', '08:00', 60, EEN), b = await w.tussen('B1', 'Lyon', 'Parijs', '10:30', 60, EEN), c = await w.tussen('C1', 'Parijs', 'Oslo', '18:00', 60, EEN), d = await w.tussen('D1', 'Parijs', 'Oslo', '20:00', 60, EEN);
  const o = w.goed(await w.maak([a, b, c].join('+'), 30000)).order; await w.laat(a, 45); klok('2027-03-10T10:00:00Z'); w.status(a, 'vertrokken'); assert.equal((await w.order()).status, 'actief'); await w.schrap(c);
  assert.deepEqual(ids((await w.order()).alternatieven), [[a, b, d].join('+')]); const p = w.goed(await w.kijk(o.id, w.naar([a, b, d].join('+')))).voorstel;
  assert.deepEqual([p.verschil, p.naar.nummer, p.naar.nieuw.nummer, p.naar.nieuw.eerste], [0, 'A1 + B1 + D1', 'D1', false], 'wat nieuw is staat apart, en niet als eerste vertrek');
});

test('al vertrokken: de uitleg zegt wat er nog wel kan', async () => {
  const w = wereld(), a = await w.weg('A1', 'Oslo', '10:00', 120, EEN), t = await w.thuis('T1', 'Oslo', '18:00', 120, EEN, '2027-03-12'), b = await w.weg('A2', 'Oslo', '20:00', 120, EEN), bus = await w.tussen('G1', 'Gent', 'Parijs', '10:00', 60, EEN), bus2 = await w.tussen('G2', 'Gent', 'Parijs', '15:00', 60, EEN);
  const o = w.goed(await w.maak(a, 20000, { terug: t })).order, p = w.goed(await w.maak(bus, 10000, {}, 'y')).order; klok('2027-03-10T12:30:00Z'); w.status(a, 'vertrokken');
  const fout = async (id, wens, key = 'x') => (await w.lucht.orderVoorstel(S(key), id, wens)).error; assert.equal(await fout(o.id, w.naar(b)), 'Deze vlucht is al vertrokken. De terugreis kunt u nog wel apart wijzigen of annuleren.'); assert.equal(await fout(o.id, { soort: 'annuleer' }), 'Deze vlucht is al vertrokken. De terugreis kunt u nog wel apart wijzigen of annuleren.');
  assert.ok(w.goed(await w.kijk(o.id, { soort: 'terug-weg' })).voorstel); assert.equal(await fout(p.id, w.naar(bus2), 'y'), 'Deze vlucht is al vertrokken; de order verandert niet meer.', 'zonder bord telt de klok');
  klok('2027-03-12T15:30:00Z'); assert.equal(await fout(o.id, w.naar(b)), 'Deze vlucht is al vertrokken; de order verandert niet meer.', 'nu is ook de terugreis weg'); assert.equal(await fout(o.id, { soort: 'terug-weg' }), 'Deze vlucht is al vertrokken; de order verandert niet meer.');
});

test('de langste reis die mag: zeven keer bijna een etmaal wachten, en een reis die nu net vertrekt', async () => {
  const w = wereld(), stad = i => 'S' + i, ids = []; for (let i = 0; i < 8; i++) { const d = '2027-03-' + (10 + i); ids.push(i ? await w.tussen('L' + i, stad(i), stad(i + 1), '23:30', 60, {}, d) : await w.weg('L0', stad(1), '23:30', 60, {}, d)); }
  const r = await w.lucht.reisZoek(S('z'), { naar: 'S8', datum: D }); assert.deepEqual(r.heen.routes.map(x => [x.id, x.overstappen, x.minuten]), [[ids.join('+'), 7, 7 * 1440 + 60]]);
  const elders = () => w.lucht.eldersMaak('t', { nummer: 'NU1', bestemming: 'Rome', datum: D, tijd: '10:00', stoelen: 5, prijs: 1, vertrek: plek('Oslo', { plaats: 'Oslo' }), aankomst: plek('Rome', { minuten: 60 }) });
  klok('2027-03-10T09:00:00Z'); assert.equal((await elders()).error, 'Deze reis is al vertrokken. Geef een vertrek op dat nog komt.'); klok('2027-03-10T08:59:00Z'); w.goed(await elders());
});

test('een dagretour: landt u een half uur voor de terugreis, dan haalt u hem; een minuut later niet', async () => {
  for (const [laat, stand] of [[210, 'actief'], [211, 'terugreis-gemist']]) {
    const w = wereld(), h = await w.weg('H1', 'Oslo', '10:00', 120, EEN), t = await w.thuis('T1', 'Oslo', '18:00', 120, EEN); w.goed(await w.maak(h, 20000, { terug: t }));   // landt om 12:00, terug om 16:00
    await w.laat(h, laat); const o = await w.order(); assert.deepEqual([o.status, o.terugStatus], ['actief', stand], laat + ' minuten later');
  }
});

test('voorbij is een reis een etmaal na de landing; kennen we die niet, dan twee etmalen na het vertrek', async () => {
  const w = wereld(), straks = await w.weg('S1', 'Oslo', '10:00', 120, EEN, '2027-06-10'), kent = await w.weg('K1', 'Oslo', '10:00', 120, EEN, '2027-03-05'), stil = await w.weg('K2', 'Rome', '10:00', 120, { ...EEN, aankomst: null }, '2027-03-07');
  const [a, b, c] = [w.goed(await w.maak(straks, 10000)), w.goed(await w.maak(kent, 10000)), w.goed(await w.maak(stil, 10000))].map(r => r.order.id), plek = async id => ids((await w.lucht.mijnOrders('x')).orders).indexOf(id); assert.ok(a);
  klok('2027-03-06T10:59:00Z'); assert.equal(await plek(b), 1); klok('2027-03-06T11:01:00Z'); assert.equal(await plek(b), 2, 'geland om 11:00');
  klok('2027-03-09T08:59:00Z'); assert.equal(await plek(c), 0); klok('2027-03-09T09:01:00Z'); assert.equal(await plek(c), 1, 'vertrokken om 09:00');
});

test('Mijn reizen: wat nog komt staat er altijd en vooraan, en het zoeken houdt de opslag niet vast', async () => {
  const w = wereld(), tokio = await w.weg('TK1', 'Tokio', '10:00', 720, EEN, '2027-06-10'), eerder = await w.weg('V1', 'Oslo', '10:00', 90, EEN, '2027-03-02'), los = await w.weg('L1', 'Rome', '12:00', 90, EEN);
  const reis = w.goed(await w.maak(tokio, 10000)).order.id, gevlogen = w.goed(await w.maak(eerder, 10000)).order.id;
  for (let i = 0; i < 22; i++) { const o = w.goed(await w.maak(los, 10000)).order; w.goed(await w.wijzig(o.id, { soort: 'annuleer' })); }
  let rij = (await w.lucht.mijnOrders('x')).orders; assert.deepEqual([rij.length, rij[0].id, rij[1].id], [20, gevlogen, reis], 'twee die nog komen, en de nieuwste achttien van de rest');
  klok('2027-03-20T09:00:00Z'); w.status(eerder, 'vertrokken'); rij = (await w.lucht.mijnOrders('x')).orders; assert.deepEqual([rij.length, rij[0].id, rij.some(o => o.id === gevlogen)], [20, reis, false], 'wat gevlogen is telt bij de rest');
  for (let i = 0; i < 24; i++) w.goed(await w.maak(await w.weg('M' + i, 'Rome', '12:00', 90, EEN, '2027-04-' + String(i + 1).padStart(2, '0')), 10000));
  rij = (await w.lucht.mijnOrders('x')).orders; assert.deepEqual([rij.length, rij.every(o => o.status === 'actief'), rij[24].id], [25, true, reis], 'vijfentwintig reizen die nog komen, dus alle vijfentwintig');
  Object.assign(teller, { zoek: 0, inTransactie: 0 }); await w.lucht.mijnOrders('x'); assert.ok(teller.zoek >= 25, 'er is gezocht'); assert.equal(teller.inTransactie, 0, 'maar niet terwijl een ander wacht om te boeken');
});

/* ---------- zoeken ---------- */
test('een dag is de dag ter plaatse: in New York is het nog 10 maart', async () => {
  const w = wereld(), NY = { vertrek: plek('JFK', { plaats: 'New York', zone: 'America/New_York' }) }, id = await w.tussen('N1', 'New York', 'Boston', '22:00', 60, NY), zoek = datum => w.lucht.reisZoek(S('x'), { van: 'New York', naar: 'Boston', datum });
  klok('2027-03-11T01:30:00Z');   // hier 11 maart 02:30, daar 10 maart 20:30
  const elf = (await zoek('2027-03-11')).heen; assert.deepEqual([elf.routes.length, elf.anders], [0, ['2027-03-10']]);
  const tien = await zoek('2027-03-10'); assert.deepEqual(ids(w.goed(tien).heen.routes), [id], 'de dag die het scherm zelf noemt is ook te kiezen'); assert.equal((await zoek('2027-03-09')).status, 400, 'maar niet een dag die overal voorbij is');
});

test('niets op die dag: elke dag eromheen waarop het wel kan staat erbij', async () => {
  const w = wereld(), naar = 'Dubai'; await w.weg('A1', 'Parijs', '21:00', 90, EEN, '2027-03-07'); await w.weg('A2', 'Parijs', '08:00', 90, EEN, '2027-03-08');
  await w.tussen('B1', 'Parijs', naar, '20:00', 300, EEN, '2027-03-08'); await w.weg('C1', naar, '09:00', 300, EEN, '2027-03-12');   // wie een dag later weggaat, haalt dezelfde B1
  const r = (await w.lucht.reisZoek(S('x'), { naar, datum: '2027-03-09' })).heen; assert.deepEqual([r.routes.length, r.anders], [0, ['2027-03-07', '2027-03-08', '2027-03-12']]);
});

/* ---------- het scherm ---------- */
/* De echte schermbestanden tegen de echte kern, met net genoeg nagemaakte pagina om
   op een knop te drukken. In een browser: test/vluchten-ds.e2e.js. */
function scherm(w) {
  const document = { documentElement: { lang: 'nl' }, body: { dataset: {} } }, window = { RTGIdem: idem, RTGHeelReis: () => ({}) }, vakken = new Map(), gemeld = [];
  const knop = (dataset, value) => { let doe; return { dataset, value, disabled: false, focus() {}, addEventListener: (x, f) => { doe = f; }, klik() { return doe({ target: this }); } }; };
  const $ = s => vakken.get(s) || vakken.set(s, knop({}, '1')).get(s);
  const api = async (pad, b) => { const wat = pad.split('/').pop(), r = await (wat === 'maak' ? w.lucht.orderMaak(S('x'), 'X', b) : wat === 'voorstel' ? w.kijk(b.id, b) : w.lucht.orderWijzig(S('x'), b.id, b)); if (r.error) throw new Error(r.error); return r; };
  for (const f of ['verbinding', 'gevolgen', 'orderkaart', 'zoek', 'order']) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/apps/vluchten-' + f + '.js'), 'utf8'), { window, document });
  const c = { $, esc: String, api, meld: x => gemeld.push(x), datum: String, naarMijn() {}, herlaad() {}, euro: String, knop: x => x, kaart: x => x, kies: x => x, blijf: () => () => true, ververs() {} };
  const deel = Object.assign({}, c, { verbinding: window.RTGVerbinding(c), GEVOLG: window.RTGVluchtGevolgen(c) });
  return { $, knop, gemeld, bord: window.RTGVluchtOrder(c), kaart: window.RTGOrderKaart(deel) };
}
test('het scherm: boeken en akkoord geven met het kenmerk van de server, en een uitleg waar geen keuze staat', async () => {
  const w = wereld(), a = await w.weg('A1', 'Oslo', '10:00', 90, EEN), b = await w.weg('A2', 'Oslo', '15:00', 90, EEN), s = scherm(w);
  s.bord.start(w.lucht.bord({}).vluchten.find(v => v.id === a)); await s.$('#orMaak').klik(); assert.deepEqual(s.gemeld, ['Uw order staat klaar. Er is niets afgerekend.']);
  const o = await w.order(), kies = s.knop({ orWens: 'verplaats', richting: 'heen' }), ja = s.knop({}), niets = s.knop({}, b);
  assert.doesNotMatch(s.kaart.html(o), /balie|eerst een latere/, 'zolang er te kiezen is hoeft er geen uitleg bij');
  s.kaart.koppel({ innerHTML: '', querySelectorAll: x => (x === '[data-or-wens]' ? [kies] : []), querySelector: x => (x === '[data-or-ja]' ? ja : niets) }, o);
  await kies.klik(); await ja.klik(); assert.deepEqual([(await w.order()).heen.id, s.gemeld[1]], [b, 'Uw vlucht is gewijzigd.']);
  /* per vlucht: kennen we de voorwaarde niet, dan staat er geen nul */
  const v = wereld(), los = await v.weg('L1', 'Oslo', '10:00', 90, { airline: 'Een' }), l2 = await v.thuis('L2', 'Oslo', '20:00', 90, { airline: 'Een' }), sv = scherm(v); v.goed(await v.maak(los, 20000, { terug: l2 }));
  const af = sv.knop({ orWens: 'annuleer' }), vak = { innerHTML: '', querySelectorAll: x => (x === '[data-or-wens]' ? [af] : []), querySelector: () => sv.knop({}) }; sv.kaart.koppel(vak, await v.order()); await af.klik();
  assert.match(vak.innerHTML, /L1<\/span><span class="ds-lijst__tekst">nog niet bekend 10000</); assert.doesNotMatch(vak.innerHTML, /terug 0/);
  w.status(b, 'inchecken'); w.goed(await w.lucht.incheck(S('x'), (await w.order()).reizigers[0].boekingId, {})); assert.match(s.kaart.html(await w.order()), /Er is al iemand ingecheckt\. Een andere vlucht kiezen kan alleen aan de balie\./);
  /* geen heenreis die nog past: niet doorsturen naar de airline, maar naar de terugreis eronder */
  const u = wereld(), h = await u.weg('H1', 'Parijs', '08:00', 90, EEN), t = await u.thuis('T1', 'Parijs', '20:00', 90, EEN); await u.weg('H2', 'Parijs', '08:00', 90, EEN, '2027-03-11'); await u.thuis('T2', 'Parijs', '20:00', 90, EEN, '2027-03-11');
  u.goed(await u.maak(h, 20000, { terug: t })); await u.schrap(h); const html = scherm(u).kaart.html(await u.order()); assert.match(html, /Kies hieronder eerst een latere terugreis; daarna ziet u hier de vluchten die passen/); assert.doesNotMatch(html, /balie van de airline/);
});

/* ---------- een stand, en overal hetzelfde verhaal ---------- */
test('de airline schrapt de heenreis: elke latere heenreis telt mee, niet alleen wat er in de korte lijst zou staan', async () => {
  const w = wereld(), h = await w.weg('H1', 'Oslo', '08:00', 120, EEN), t = await w.thuis('T1', 'Oslo', '20:00', 120, EEN), duur = prijs => Object.assign({ prijs }, EEN);
  const h2 = await w.weg('H2', 'Oslo', '15:30', 120, duur(30000)), t2 = await w.thuis('T2', 'Oslo', '22:30', 120, duur(25000));   // H2 landt een half uur voor T1
  /* vijf goedkope omwegen die eerder weggaan en te laat landen verdrongen H2 uit de lijst */
  for (const [c, stad, om, door] of [['P', 'Parijs', '09:00', '19:30'], ['F', 'Frankfurt', '10:00', '19:45'], ['K', 'Kopenhagen', '11:00', '20:00'], ['L', 'Londen', '12:00', '20:10'], ['M', 'Madrid', '13:00', '20:20']]) { await w.weg(c + '1', stad, om, 120, duur(4000)); await w.tussen(c + '2', stad, 'Oslo', door, 100, duur(4000)); }
  const o = w.goed(await w.maak(h, 20000, { terug: t })).order; await w.schrap(h);
  const nu = await w.order(); assert.deepEqual([ids(nu.alternatieven), ids(nu.terugAlternatieven), nu.eerstTerug], [[], [t2], true]);
  assert.equal(w.goed(await w.kijk(o.id, w.naar(t2, 'terug'))).voorstel.verschil, 0); w.goed(await w.wijzig(o.id, w.naar(t2, 'terug')));
  assert.deepEqual(ids((await w.order()).alternatieven), [h2], 'en daarna staat de heenreis er'); assert.equal(w.goed(await w.wijzig(o.id, w.naar(h2))).order.status, 'actief');
});
test('ging er in de andere richting iets mis, dan blijven heen en terug achter elkaar passen', async () => {
  const NIET = 'Dan passen uw heenreis en terugreis niet meer achter elkaar.', dag = n => '2027-03-' + n, mag = async (w, o, id, richting) => { const v = await w.kijk(o.id, w.naar(id, richting)); return v.error || v.voorstel.verschil; };
  /* R1 vliegt nog en hoort los bij R2, dat geschrapt is: schuift de heenreis daar voorbij, dan is R1 zijn geld waard kwijt */
  const zo = async R1 => { const w = wereld(), i = {}; for (const [n, d] of [['h1', 10], ['h2', 12], ['h3', 15], ['h4', 18]]) i[n] = await w.weg(n.toUpperCase(), 'Oslo', '08:00', 120, EEN, dag(d));
    i.r1 = await w.tussen('R1', 'Oslo', 'Parijs', '09:00', 120, R1, dag(14)); i.r2 = await w.thuis('R2', 'Parijs', '18:00', 120, DRIE, dag(14)); i.n = [await w.tussen('N1', 'Oslo', 'Parijs', '09:00', 120, R1, dag(17)), await w.thuis('N2', 'Parijs', '18:00', 120, DRIE, dag(17))].join('+');
    const o = w.goed(await w.maak(i.h1, 30000, { terug: i.r1 + '+' + i.r2 })).order; await w.schrap(i.r2); return { w, i, o, nu: await w.order() }; };
  const los = await zo(TWEE); assert.deepEqual([ids(los.nu.alternatieven), await mag(los.w, los.o, los.i.h2), await mag(los.w, los.o, los.i.h3)], [[los.i.h2], 0, NIET]);
  /* vervangt de airline de hele terugreis, dan mag het wel, zolang er een terugreis overblijft */
  const heel = await zo(DRIE); assert.deepEqual([ids(heel.nu.alternatieven), await mag(heel.w, heel.o, heel.i.h3), await mag(heel.w, heel.o, heel.i.h4)], [[heel.i.h2, heel.i.h3], 0, NIET]);
  heel.w.goed(await heel.w.wijzig(heel.o.id, heel.w.naar(heel.i.h3))); assert.deepEqual(ids((await heel.w.order()).terugAlternatieven), [heel.i.n]);
  /* de heenreis is geschrapt: een terugreis van voor elke heenreis die nog kan, helpt niemand */
  const w = wereld(), h = await w.weg('H1', 'Oslo', '08:00', 120, EEN), h2 = await w.weg('H2', 'Oslo', '12:00', 120, EEN), t = await w.thuis('T1', 'Oslo', '18:00', 120, EEN, dag(14)), voor = await w.thuis('T0', 'Oslo', '18:00', 120, EEN, '2027-03-08'), kan = await w.thuis('T8', 'Oslo', '18:00', 120, EEN, dag(13));
  const o = w.goed(await w.maak(h, 20000, { terug: t })).order; await w.schrap(h); const nu = await w.order(); assert.deepEqual([ids(nu.alternatieven), ids(nu.terugAlternatieven), await mag(w, o, voor, 'terug'), await mag(w, o, kan, 'terug')], [[h2], [kan], NIET, 0]);
  /* de heenreis landt te laat voor een terugreis waar niets mee is: elke heenreis die hem haalt telt, ook als er alleen eerder een andere terugreis gaat */
  const x = wereld(), g = await x.weg('H1', 'Oslo', '08:00', 120, EEN), g2 = await x.weg('H2', 'Oslo', '12:00', 120, EEN), u = await x.thuis('T1', 'Oslo', '20:00', 120, EEN); await x.thuis('T0', 'Oslo', '15:00', 120, EEN);
  const q = x.goed(await x.maak(g, 20000, { terug: u })).order; await x.laat(g, 600); assert.deepEqual([(await x.order()).terugStatus, ids((await x.order()).alternatieven), await mag(x, q, g2)], ['terugreis-gemist', [g2], 0]);
});
test('de enige weg naar huis blijft staan, ook als er de avond ervoor van alles vliegt', async () => {
  const w = wereld(), h = await w.weg('H1', 'Oslo', '07:00', 120, EEN), t = await w.thuis('T1', 'Oslo', '14:00', 120, EEN); for (let i = 0; i < 13; i++) await w.tussen('A' + i, 'Oslo', 'Lyon', '19:' + String(5 + i * 4).padStart(2, '0'), 60, { ...EEN, prijs: 1000 + i * 100 }, '2027-03-09');
  const weg = [await w.tussen('G1', 'Oslo', 'Lyon', '16:30', 60, EEN), await w.tussen('G2', 'Lyon', 'Parijs', '20:00', 60, EEN), await w.thuis('X1', 'Parijs', '10:00', 60, EEN, '2027-03-11')].join('+');
  w.goed(await w.maak(h, 20000, { terug: t })); await w.laat(h, 360); assert.deepEqual(ids((await w.order()).terugAlternatieven), [weg], 'wat vertrekt voor hij landt, verdringt niets');
});
test('is er een stuk van de heenreis geschrapt, dan zegt de landing van het laatste stuk niets over de terugreis', async () => {
  const w = wereld(), a = await w.weg('A1', 'Parijs', '08:00', 60, DRIE), b = await w.tussen('B1', 'Parijs', 'Oslo', '12:00', 120, EEN), t = await w.thuis('T1', 'Oslo', '20:00', 120, EEN), duur = await w.thuis('T2', 'Oslo', '23:30', 120, { ...EEN, prijs: 30000 }), h2 = await w.weg('H2', 'Oslo', '10:00', 120, DRIE);
  const o = w.goed(await w.maak(a + '+' + b, 30000, { terug: t })).order; await w.laat(b, 360); assert.equal((await w.order()).terugStatus, 'terugreis-gemist'); await w.schrap(a);
  const nu = await w.order(); assert.deepEqual([nu.status, nu.terugStatus, ids(nu.alternatieven)], ['vlucht-vervallen', 'actief', [h2]]); assert.equal(w.goed(await w.kijk(o.id, w.naar(duur, 'terug'))).voorstel.verschil, 20000, 'er past een heenreis bij zijn terugreis, dus een andere is zijn eigen wens');
});
test('een overstap in de heenreis gemist: de landing van die gemiste vlucht zegt niets over een terugreis die nog moet gaan', async () => {
  /* D1 landt eerder dan B1, dus staat er ook een terugreis van voor die landing. Wie haar kiest miste niets, en betaalt daarna gewoon het verschil */
  for (const T of [EEN, TWEE]) {
    const w = wereld(), kost = prijs => ({ ...T, terugDeel: 0, prijs }), a = await w.weg('A1', 'Oslo', '18:00', 120, EEN), b = await w.tussen('B1', 'Oslo', 'Parijs', '09:00', 120, EEN, '2027-03-11'), d = await w.weg('D1', 'Parijs', '14:00', 120, EEN);
    const t = await w.thuis('T1', 'Parijs', '20:00', 120, kost(20000), '2027-03-13'), t2 = await w.thuis('T2', 'Parijs', '11:30', 120, kost(10000), '2027-03-11'), t3 = await w.thuis('T3', 'Parijs', '20:00', 120, kost(45000), '2027-03-14');
    const o = w.goed(await w.maak(a + '+' + b, 40000, { terug: t })).order; await w.laat(a, 720, 60); assert.deepEqual(ids((await w.order()).terugAlternatieven), [t2, t3]);
    let nu = w.goed(await w.wijzig(o.id, w.naar(t2, 'terug'))).order; assert.deepEqual([nu.status, nu.terugStatus], ['overstap-gemist', 'actief']); await w.laat(b, 5); assert.deepEqual(w.berichten, ['Uw overstap wordt te kort']);
    assert.equal(w.goed(await w.kijk(o.id, w.naar(t3, 'terug'))).voorstel.verschil, 35000); nu = w.goed(await w.wijzig(o.id, w.naar(d))).order; assert.deepEqual([nu.status, nu.terugStatus], ['actief', 'actief']);
  }
  /* loopt B1 zelf ook uit, dan geldt hetzelfde. Ging de terugreis intussen zonder hem, dan is die wel gemist, en kan hij nog verder */
  const x = wereld(), a = await x.weg('A1', 'Oslo', '06:00', 60, EEN), b = await x.tussen('B1', 'Oslo', 'Parijs', '09:00', 120, EEN), t = await x.thuis('T1', 'Parijs', '22:00', 120, EEN), t2 = await x.thuis('T2', 'Parijs', '20:00', 120, EEN, '2027-03-11'); await x.tussen('B2', 'Oslo', 'Parijs', '10:00', 120, EEN, '2027-03-11');
  x.goed(await x.maak(a + '+' + b, 30000, { terug: t })); await x.laat(a, 720); await x.laat(b, 600); const zo = async () => { const o = await x.order(); return [o.status, o.terugStatus, o.eerstTerug, ids(o.terugAlternatieven)]; };
  assert.deepEqual(await zo(), ['overstap-gemist', 'actief', true, [t2]]); klok('2027-03-10T19:05:00Z'); x.status(a, 'vertrokken'); assert.deepEqual(await zo(), ['overstap-gemist', 'terugreis-gemist', true, [t2]]);
});
test('wat er over annuleren staat, is precies wat annuleren daarna zegt', async () => {
  const bedrag = s => Math.round(Number(s.replace(',', '.')) * 100), EN = Object.assign({ terugDeel: 50 }, EEN);
  const klopt = async (w, o, wens, zin) => { const v = w.goed(await w.kijk(o.id, wens)).voorstel, tekst = (v.toelichting.match(/Annuleert u daarna nog.*?(?=\.( |$))/) || [''])[0]; assert.match(tekst, zin); w.goed(await w.ja(o.id, wens, v));
    const echt = w.goed(await w.kijk(o.id, { soort: wens.richting === 'terug' ? 'terug-weg' : 'annuleer' })).voorstel.terug, dan = tekst.split('; nu is dat')[0], z = /zeker € ([\d,]+)/.exec(dan), n = /terug; van € ([\d,]+)/.exec(dan), vaag = /is niet bekend of u/.test(dan);
    assert.deepEqual([echt.zeker, vaag ? echt.onbekend > 0 : echt.onbekend], [z ? bedrag(z[1]) : 0, vaag || (n ? bedrag(n[1]) : 0)], tekst); };
  /* een beschermde overstap gemist: nu moet de airline van de andere helft nog zeggen of die terugkomt, daarna niet meer */
  const w = wereld(), a = await w.weg('A1', 'Parijs', '08:00', 60, EN), b = await w.tussen('B1', 'Parijs', 'Oslo', '11:00', 120, EN), b2 = await w.tussen('B2', 'Parijs', 'Oslo', '18:00', 120, EN);
  const o = w.goed(await w.maak(a + '+' + b, 20000)).order; await w.laat(a, 150); await klopt(w, o, w.naar(a + '+' + b2), /zeker € 100,00 terug; nu is dat € 100,00, en van nog € [\d,]+ is het niet bekend$/);
  /* de heenreis is geschrapt en de terugreis verandert: tot er een andere heenreis is, gaat de airline ook over die terugreis */
  const x = wereld(), h = await x.weg('H1', 'Parijs', '08:00', 90, EEN), t = await x.thuis('T1', 'Parijs', '20:00', 90, { ...EN, prijs: 12000 }), t2 = await x.thuis('T2', 'Parijs', '20:00', 90, { ...EN, prijs: 30000 }, '2027-03-11'); await x.weg('H2', 'Parijs', '10:00', 90, EEN);
  const p = x.goed(await x.maak(h, 22000, { terug: t })).order; await x.schrap(h); await klopt(x, p, x.naar(t2, 'terug'), /voor deze terugreis/);
  /* een andere heenreis van een andere airline: wat van de terugreis nog open stond is dan bekend, en dat staat erbij */
  for (const [terugDeel, zin] of [[100, /voor uw hele reis volgens de voorwaarden zeker € 100,00 terug; nu is dat € 100,00, en van nog € 100,00 is het niet bekend$/], [null, /is niet bekend of u voor uw hele reis iets terugkrijgt; nu is dat € 100,00, en van nog € 100,00 is het niet bekend$/]]) {
    const y = wereld(), g = await y.weg('H1', 'Parijs', '08:00', 90, { ...EEN, terugDeel }), u = await y.thuis('T1', 'Parijs', '20:00', 90, { ...EEN, terugDeel: 0 }), g2 = await y.weg('H2', 'Parijs', '10:00', 90, { ...TWEE, terugDeel: 100 });
    const q = y.goed(await y.maak(g, 20000, { terug: u })).order; await y.schrap(g); await klopt(y, q, y.naar(g2), zin);
  }
});
test('eerst een andere terugreis: dat zegt ook elke vraag bij de heenreis, ook als u al onderweg strandde', async () => {
  const EERST = ['Bij uw terugreis past nu geen andere heenreis. Kies bij uw order eerst een latere terugreis; daarna staan daar de vluchten die passen.', ''], KIES = 'Kies bij uw order een andere terugreis.';
  const w = wereld(), h = await w.weg('H1', 'Oslo', '08:00', 120, EEN), t = await w.thuis('T1', 'Oslo', '18:00', 120, EEN); await w.weg('H2', 'Oslo', '13:30', 120, EEN); await w.thuis('T2', 'Oslo', '19:30', 120, EEN);
  w.goed(await w.maak(h, 20000, { terug: t })); await w.schrap(h); assert.equal((await w.order()).eerstTerug, true); assert.deepEqual((await w.info(h, 'hulp')).map(x => [x[0], x[1] || '']), [EERST]);
  const x = wereld(), a = await x.weg('A1', 'Parijs', '08:00', 90, EEN), b = await x.tussen('B1', 'Parijs', 'Oslo', '11:00', 120, EEN), u = await x.thuis('T1', 'Oslo', '18:00', 120, EEN); await x.tussen('B2', 'Parijs', 'Oslo', '14:30', 120, EEN); await x.thuis('T2', 'Oslo', '21:30', 120, EEN);
  x.goed(await x.maak(a + '+' + b, 30000, { terug: u })); klok('2027-03-10T07:10:00Z'); x.status(a, 'vertrokken'); await x.schrap(b);
  const [optijd, hulp] = await x.info(a, 'op-tijd', 'hulp'); assert.deepEqual([optijd, hulp[0]], [['B1 van Parijs naar Oslo gaat niet door.', KIES], EERST[0]]);
});
test('wat al vliegt en tijd inloopt landt eerder, maar vertrok niet eerder: de overstap ervoor is gehaald', async () => {
  const w = wereld(), e = await w.tussen('E1', 'Boston', 'New York', '08:00', 60, EEN), t = await w.thuis('T1', 'New York', '19:00', 480, TWEE); w.goed(await w.maak(e + '+' + t, 20000));   // T1 vertrekt om 11:00
  klok('2027-03-10T06:30:00Z'); await w.laat(e, 90); await w.laat(t, 35); w.berichten.length = 0;    // op de grond: 65 minuten om over te stappen
  klok('2027-03-10T16:00:00Z'); await w.laat(t, -10); const nu = await w.order(), d = nu.heen.delen[1];
  assert.deepEqual([nu.status, d.vertrek.tijd, d.aankomst.tijd, d.overstap.minuten, w.berichten], ['actief', '11:35', '19:25', 65, []]);
  /* erbij, eraf en precies ingelopen: het vertrek blijft staan, en op tijd is geen vertraging */
  const x = wereld(), u = await x.thuis('T1', 'Oslo', '14:00', 120, EEN); x.goed(await x.maak(u, 10000)); await x.laat(u, 60); klok('2027-03-10T12:15:00Z');
  for (const [m, landt, minuten] of [[30, '15:30', 90], [-90, '14:00', null], [30, '14:30', 30]]) {
    await x.laat(u, m); const v = (await x.order()).heen.delen[0], bord = x.lucht.bord({}).vluchten.find(q => q.nummer === 'T1').vertraging;
    assert.deepEqual([v.vertrek.tijd, v.aankomst.tijd, bord && bord.minuten, x.lucht.cockpit().vertraagd], ['13:00', landt, minuten, minuten ? 1 : 0], String(m));
  }
});
test('de enige weg die nog past blijft staan, hoe lang hij ook duurt en hoe vol het bord ook is', async () => {
  const dag = n => new Date(Date.parse(D) + n * 86400000).toISOString().slice(0, 10), uur = n => String(n % 24).padStart(2, '0'), net = async (w, paren, tijd) => { for (let d = 2; d <= 13; d++) for (let i = 0; i < 3; i++) for (const [a, b] of paren) for (let q = 0; q < 2; q++) await w.tussen('N' + a[0] + b[0] + d + i + q, a, b, tijd(i, q), 60, EEN, dag(d)); };
  const w = wereld(); klok('2027-03-08T09:00:00Z'); const h = await w.weg('H1', 'Oslo', '08:00', 90, EEN), t = await w.thuis('T1', 'Oslo', '20:30', 90, EEN); await w.weg('H2', 'Oslo', '18:00', 90, EEN);   // H2 landt om half acht: te laat voor T1
  const lang = [await w.weg('W1', 'Parijs', '09:00', 60, EEN), await w.tussen('E1', 'Parijs', 'Lyon', '11:30', 60, EEN), await w.tussen('E2', 'Lyon', 'Oslo', '14:00', 60, EEN)].join('+');   // zes uur onderweg, en op tijd
  for (let d = 2; d <= 13; d++) for (let i = 0; i < 3; i++) { await w.weg('P' + d + i, 'Parijs', uur(6 + i * 4) + ':10', 60, EEN, dag(d)); await w.weg('L' + d + i, 'Lyon', uur(7 + i * 4) + ':20', 60, EEN, dag(d)); }
  await net(w, [['Parijs', 'Lyon'], ['Lyon', 'Parijs'], ['Parijs', 'Rome'], ['Rome', 'Lyon'], ['Lyon', 'Rome'], ['Rome', 'Parijs']], (i, q) => uur(9 + i * 4 + q * 2) + ':40');
  const o = w.goed(await w.maak(h, 20000, { terug: t })).order; await w.schrap(h); const nu = await w.order(); assert.deepEqual([ids(nu.alternatieven), nu.eerstTerug], [[lang], false]); assert.equal(w.goed(await w.kijk(o.id, w.naar(lang))).voorstel.verschil, 0);
  /* en "ook terug?": een snelle vlucht van volgende week zegt niets over vandaag */
  const x = wereld(); klok('2027-03-08T09:00:00Z'); const g = await x.weg('H1', 'Oslo', '10:00', 90, EEN), snel = await x.thuis('T1', 'Oslo', '20:00', 90, EEN, dag(12));
  const om = [await x.tussen('E1', 'Oslo', 'Lyon', '09:00', 60, EEN, dag(4)), await x.tussen('E2', 'Lyon', 'Parijs', '12:00', 60, EEN, dag(4)), await x.thuis('T9', 'Parijs', '16:00', 60, EEN, dag(4))].join('+');
  await net(x, [['Oslo', 'Rome'], ['Oslo', 'Wenen'], ['Rome', 'Wenen'], ['Wenen', 'Rome'], ['Rome', 'Madrid'], ['Wenen', 'Madrid'], ['Madrid', 'Rome'], ['Madrid', 'Wenen']], (i, q) => uur(6 + i * 3 + q * 2) + ':40');
  x.goed(await x.maak(g, 10000)); assert.deepEqual(ids((await x.order()).terugOpties), [om, snel]);
});
test('een bericht zegt iets nieuws: niets na een etmaal, niets dubbel, en wel als de nieuwe vlucht ook misgaat', async () => {
  const KORT = 'Uw overstap wordt te kort', WEG = 'Uw reis gaat niet door zoals geboekt', GOED = 'Uw reis past weer zoals geboekt', WEEK = '2027-03-17';
  /* gemist, en een week later schuift de terugvlucht vijf minuten: dan is er niets opgelost */
  const w = wereld(), a = await w.weg('A1', 'Parijs', '10:00', 90, EEN), b = await w.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, TWEE), t = await w.thuis('T1', 'Oslo', '18:00', 120, TWEE, WEEK);
  w.goed(await w.maak(a + '+' + b, 30000, { terug: t })); await w.laat(a, 180); assert.deepEqual(w.berichten, [KORT]); klok('2027-03-10T12:30:00Z'); w.status(a, 'vertrokken'); klok('2027-03-16T09:00:00Z'); await w.laat(t, 5); assert.deepEqual([(await w.order()).status, w.berichten], ['actief', [KORT]]);
  /* hetzelfde halverwege een reis van drie dagen */
  const x = wereld(), c = await x.weg('A1', 'Parijs', '10:00', 90, EEN), d = await x.tussen('B1', 'Parijs', 'Rome', '14:00', 60, EEN), e = await x.tussen('C1', 'Rome', 'Oslo', '14:30', 120, EEN, '2027-03-11');
  x.goed(await x.maak(c + '+' + d + '+' + e, 30000)); await x.laat(c, 240); klok('2027-03-10T15:00:00Z'); x.status(c, 'vertrokken'); klok('2027-03-11T13:10:00Z'); await x.laat(e, 30); assert.deepEqual(x.berichten, [KORT]);
  /* gaat de vertraging eraf, dan is het wel goed nieuws */
  const y = wereld(), f = await y.weg('A1', 'Parijs', '10:00', 90, EEN), g = await y.tussen('B1', 'Parijs', 'Oslo', '14:00', 120, EEN); y.goed(await y.maak(f + '+' + g, 20000)); await y.laat(f, 240, -240); assert.deepEqual(y.berichten, [KORT, GOED]);
  /* te laat voor de terugreis, een andere heenreis gekozen, en ook die loopt uit: dat is nieuws, al is de terugreis dezelfde */
  const LAAT = 'U landt te laat voor uw terugreis', u = wereld(), k = await u.weg('H1', 'Oslo', '08:00', 120, EEN), m = await u.weg('H2', 'Oslo', '09:00', 120, EEN), n = await u.thuis('T1', 'Oslo', '18:00', 120, EEN), p = u.goed(await u.maak(k, 20000, { terug: n })).order;
  await u.laat(k, 480, 5); assert.deepEqual(u.berichten, [LAAT]); u.goed(await u.wijzig(p.id, u.naar(m))); await u.laat(m, 420, 5); assert.deepEqual(u.berichten, [LAAT, LAAT]);
  /* de terugreis is geschrapt; wijzigt het lid iets anders, dan hoort hij dat niet nog eens */
  const z = wereld(), h = await z.weg('H1', 'Oslo', '10:00', 120, EEN), r = await z.thuis('R1', 'Oslo', '18:00', 120, EEN, '2027-03-15'), o = z.goed(await z.maak(h, 20000, { terug: r, aantal: 2 })).order;
  await z.schrap(r); z.goed(await z.wijzig(o.id, { soort: 'reiziger-weg', nr: 2 })); await z.laat(h, 5, 5); assert.deepEqual([z.berichten, (await z.order()).terugStatus], [[WEG], 'vlucht-vervallen']);
  /* boekte hij om en gaat de nieuwe vlucht ook niet door, dan wel */
  const v = wereld(), i = await v.weg('H1', 'Oslo', '10:00', 120, EEN), j = await v.weg('H2', 'Oslo', '15:00', 120, EEN), q = v.goed(await v.maak(i, 10000)).order; await v.schrap(i); v.goed(await v.wijzig(q.id, v.naar(j))); await v.schrap(j); assert.deepEqual(v.berichten, [WEG, WEG]);
});
test('te laat voor een terugreis die zelf ook geschrapt is: de vervoerder staat alleen in voor zijn eigen stuk', async () => {
  const BESCHERMD = /^Uw terugreis is beschermd: de airline hoort u kosteloos/, ZELF = /^Uw terugreis is zelfstandig: een nieuwe verbinding betaalt u in de regel zelf/, duur = m => Object.assign({ prijs: 25000 }, m);
  const w = wereld(), h = await w.weg('H1', 'Oslo', '08:00', 120, EEN), t = await w.thuis('T1', 'Oslo', '18:00', 120, TWEE), t2 = await w.thuis('T2', 'Oslo', '23:30', 120, duur(TWEE));
  const o = w.goed(await w.maak(h, 20000, { terug: t })).order; await w.laat(h, 400); await w.schrap(t); assert.match((await w.info(h, 'rechten'))[0][0], BESCHERMD); assert.equal(w.goed(await w.kijk(o.id, w.naar(t2, 'terug'))).voorstel.verschil, 0);
  /* alleen het laatste stuk is geschrapt: hoort dat bij dezelfde airline, dan is het geheel beschermd; anders mist u het eerste stuk zelf */
  for (const [laatste, zin, erbij] of [[TWEE, BESCHERMD, 0], [DRIE, ZELF, 25000]]) {
    const x = wereld(), g = await x.weg('H1', 'Oslo', '08:00', 120, EEN), een = await x.tussen('T1', 'Oslo', 'Parijs', '15:00', 60, TWEE), twee = await x.thuis('B1', 'Parijs', '20:00', 60, laatste), n = await x.tussen('N1', 'Oslo', 'Parijs', '18:30', 60, duur(TWEE)), m = await x.thuis('M1', 'Parijs', '23:30', 60, duur(laatste));
    const p = x.goed(await x.maak(g, 30000, { terug: een + '+' + twee })).order; await x.laat(g, 400); await x.schrap(twee); assert.match((await x.info(g, 'rechten'))[0][0], zin); assert.equal(x.goed(await x.kijk(p.id, x.naar(n + '+' + m, 'terug'))).voorstel.verschil, erbij);
  }
});
test('een zelfstandige en daarna een beschermde overstap gemist: de reisvragen zeggen wat het voorstel rekent', async () => {
  /* loopt alleen A1 uit, dan betaalt het lid zelf; loopt B1 ook uit, dan boekt Twee B1 en C1 kosteloos om, vanwege de overstap in Parijs */
  const w = wereld(), a = await w.weg('A1', 'Oslo', '06:00', 120, DRIE), b = await w.tussen('B1', 'Oslo', 'Parijs', '11:00', 60, TWEE), c = await w.tussen('C1', 'Parijs', 'Rome', '14:00', 60, TWEE), d = await w.weg('D1', 'Rome', '20:00', 120, { ...DRIE, prijs: 40000 });
  const o = w.goed(await w.maak(a + '+' + b + '+' + c, 30000)).order, zegt = async id => { const [[recht, doe], [haal]] = await w.info(id, 'rechten', 'op-tijd'); return [recht.split(':')[0], doe.split('.')[0], haal]; }, OSLO = 'U haalt de overstap in Oslo waarschijnlijk niet meer.';
  await w.laat(a, 420); for (const id of [a, b, c]) assert.deepEqual(await zegt(id), ['De overstap in Oslo is zelfstandig', 'Vraag uw reisverzekering of dit gedekt is', OSLO]); assert.equal(w.goed(await w.kijk(o.id, w.naar(d))).voorstel.verschil, 30000);
  await w.laat(b, 120); for (const id of [a, b, c]) assert.deepEqual(await zegt(id), ['De overstap in Parijs is beschermd', 'Kies bij uw order een andere verbinding', OSLO]);
  const v = w.goed(await w.kijk(o.id, w.naar(d))).voorstel; assert.equal(v.verschil, 0); assert.match(v.toelichting, /^U mist een beschermde overstap; omboeken kost u niets extra\./);
});
test('beschermd geldt niet voor vluchten na een zelfstandige overstap, en dat staat erbij', async () => {
  const LOS = 'Vluchten na een zelfstandige overstap vallen daar niet onder.', zegt = async (w, id) => (await w.info(id, 'rechten'))[0][0];
  /* heen te laat, en de terugreis is een beschermd en een los stuk; daarna een overstap met een los stuk erachter */
  for (const [laatste, los] of [[EEN, false], [TWEE, true]]) {
    const w = wereld(), h = await w.weg('H1', 'Oslo', '08:00', 120, EEN), t1 = await w.tussen('T1', 'Oslo', 'Parijs', '15:00', 60, EEN), t2 = await w.thuis('T2', 'Parijs', '20:00', 60, laatste); w.goed(await w.maak(h, 30000, { terug: t1 + '+' + t2 })); await w.laat(h, 400);
    const x = wereld(), a = await x.weg('A1', 'Parijs', '08:00', 60, EEN), b = await x.tussen('B1', 'Parijs', 'Rome', '11:00', 60, EEN), c = await x.tussen('C1', 'Rome', 'Oslo', '15:00', 60, laatste); x.goed(await x.maak(a + '+' + b + '+' + c, 30000)); await x.laat(a, 150);
    for (const s of [await zegt(w, h), await zegt(x, a)]) { assert.match(s, /beschermd: de airline hoort u kosteloos een volgende verbinding te geven\./); assert.equal(s.includes(LOS), los, s); }
  }
});
test('een gemiste terugreis die deels beschermd is: het voorstel en de reisvragen zeggen hetzelfde', async () => {
  /* T1 is van dezelfde airline als de heenreis, dan boekt zij dat stuk om (N1 kost niets) en betaalt het lid alleen N2. Is T1 van een ander, dan betaalt hij allebei */
  for (const [eerste, zin, recht, erbij] of [[EEN, /^Een deel van uw reis viel onder een zelfstandige overstap\. Die vluchten \(€ 100,00\) vervallen/, /^Uw terugreis is beschermd: .* Vluchten na een zelfstandige overstap vallen daar niet onder\./, 7000],
    [DRIE, /^U haalt uw terugreis niet, en de vervoerder daarvan staat niet in voor uw heenreis\. Die vluchten \(€ 200,00\) vervallen/, /^Uw terugreis is zelfstandig: /, 37000]]) {
    const w = wereld(), h = await w.weg('H1', 'Oslo', '08:00', 120, EEN), t1 = await w.tussen('T1', 'Oslo', 'Parijs', '15:00', 60, eerste), t2 = await w.thuis('T2', 'Parijs', '20:00', 60, TWEE);
    const n1 = await w.tussen('N1', 'Oslo', 'Parijs', '18:30', 60, { ...eerste, prijs: 30000 }), n2 = await w.thuis('N2', 'Parijs', '23:30', 60, { ...TWEE, prijs: 7000 }), o = w.goed(await w.maak(h, 30000, { terug: t1 + '+' + t2 })).order; await w.laat(h, 400);
    const v = w.goed(await w.kijk(o.id, w.naar(n1 + '+' + n2, 'terug'))).voorstel; assert.equal(v.verschil, erbij); assert.match(v.toelichting, zin); assert.match((await w.info(h, 'rechten'))[0][0], recht);
  }
});
test('horen heen en terug na de wijziging niet meer bij elkaar, dan staat dat er; is de heenreis al geland, dan niet', async () => {
  const w = wereld(), ZIN = welke => 'Uw heenreis en ' + welke + ' terugreis horen niet bij elkaar: mist u de terugreis door een late landing, dan betaalt u zelf een nieuwe.', h = await w.weg('H1', 'Parijs', '09:00', 90, EEN), h2 = await w.weg('H2', 'Parijs', '09:00', 90, TWEE, '2027-03-11');
  const [t, t2, t3] = [await w.thuis('T1', 'Parijs', '18:00', 90, EEN, '2027-03-14'), await w.thuis('T2', 'Parijs', '18:00', 90, TWEE, '2027-03-15'), await w.thuis('T3', 'Parijs', '18:00', 90, EEN, '2027-03-16')], o = w.goed(await w.maak(h, 20000, { terug: t })).order;
  const zegt = async (naar, richting) => (w.goed(await w.kijk(o.id, w.naar(naar, richting))).voorstel.toelichting.match(/Uw heenreis en .*/) || [''])[0];
  assert.deepEqual([await zegt(t2, 'terug'), await zegt(t3, 'terug'), await zegt(h2, 'heen')], [ZIN('deze'), '', ZIN('uw')]); klok('2027-03-12T09:00:00Z'); w.status(h, 'geland'); assert.equal(await zegt(t2, 'terug'), '');
});
test('weten we de plaatselijke tijd niet, dan staat er overal NL-tijd bij; en in de zomertijdnacht klopt elke klok', async () => {
  const w = wereld(), a = await w.weg('A1', 'New York', '10:00', 480, EEN), b = await w.tussen('B1', 'New York', 'Boston', '20:00', 60, EEN), c = await w.tussen('B2', 'New York', 'Boston', '23:30', 60, EEN), o = w.goed(await w.maak(a + '+' + b, 20000)).order; await w.schrap(b);
  assert.equal((await w.info(b, 'hulp'))[0][0], 'U kunt zelf omboeken naar B2 op 10-03-2027 om 23:30 (NL-tijd).'); const p = w.goed(await w.kijk(o.id, w.naar(a + '+' + c))).voorstel; assert.deepEqual([p.naar.nieuw.tijd, p.naar.nieuw.nlTijd], ['23:30', true]);
  /* in de nacht van 28 maart 2027 gaat de klok van twee naar drie: 01:30 plus een uur is half vier */
  const x = wereld(), v = await x.weg('Z1', 'Parijs', '01:30', 90, EEN, '2027-03-28'); x.goed(await x.maak(v, 10000)); await x.laat(v, 60);
  const d = (await x.order()).heen.delen[0], bord = x.lucht.bord({ datum: '2027-03-28' }).vluchten.find(q => q.nummer === 'Z1'); assert.deepEqual([d.vertrek.tijd, d.aankomst.tijd, bord.tijd, bord.vertraging.minuten], ['03:30', '05:00', '03:30', 60]); assert.match((await x.info(v, 'vlucht'))[0][0], /03:30/);
  await x.laat(v, -60); assert.equal((await x.order()).heen.delen[0].vertrek.tijd, '01:30', 'en ingelopen is weer half twee');
});

/* ---------- de randen van de keuzes ---------- */
test('wie op de terugweg strandt krijgt een vlucht verder, en wie nog moet gaan geen terugreis van voor zijn landing', async () => {
  const w = wereld(), a = await w.weg('A1', 'Oslo', '08:00', 60, EEN), t1 = await w.tussen('T1', 'Oslo', 'Parijs', '10:00', 60, EEN, '2027-03-12'), t2 = await w.thuis('T2', 'Parijs', '14:00', 60, EEN, '2027-03-12'), t3 = await w.thuis('T3', 'Parijs', '20:00', 60, EEN, '2027-03-12');
  w.goed(await w.maak(a, 30000, { terug: t1 + '+' + t2 })); await w.laat(t1, 180); klok('2027-03-12T13:30:00Z'); w.status(a, 'vertrokken'); w.status(t2, 'geland');
  let o = await w.order(); assert.deepEqual([o.terugStatus, ids(o.terugAlternatieven)], ['overstap-gemist', [t1 + '+' + t3]], 'hij staat in Parijs, en vanavond gaat er nog een');
  const x = wereld(), h = await x.weg('A1', 'Oslo', '10:00', 60, EEN), een = await x.tussen('T1', 'Oslo', 'Parijs', '16:00', 60, EEN), twee = await x.thuis('T2', 'Parijs', '20:00', 60, EEN); await x.thuis('V1', 'Oslo', '09:30', 60, EEN); const na = await x.thuis('L1', 'Oslo', '23:00', 60, EEN);
  x.goed(await x.maak(h, 30000, { terug: een + '+' + twee })); await x.laat(een, 150); o = await x.order(); assert.deepEqual([o.terugStatus, ids(o.terugAlternatieven)], ['overstap-gemist', [na]], 'V1 vertrekt voordat hij om elf uur landt');
});
test('een nieuwe heenreis mag tot de laatste terugreis die nog kan, en niet voorbij een terugvlucht die gewoon gaat', async () => {
  const w = wereld(), a = await w.weg('A1', 'Oslo', '10:00', 60, EEN), b = await w.weg('B1', 'Oslo', '10:00', 60, EEN, '2027-03-13'), t = await w.thuis('T1', 'Oslo', '18:00', 60, EEN, '2027-03-12'); await w.thuis('T2', 'Oslo', '19:00', 60, EEN, '2027-03-12'); await w.thuis('T3', 'Oslo', '18:00', 60, EEN, '2027-03-14');
  w.goed(await w.maak(a, 20000, { terug: t })); await w.schrap(t); assert.deepEqual(ids((await w.order()).alternatieven), [b], 'de terugreis moet toch opnieuw, en op de 14e gaat er nog een');
  const x = wereld(), h = await x.weg('A1', 'Oslo', '10:00', 60, EEN), een = await x.tussen('T1', 'Oslo', 'Parijs', '10:00', 60, EEN, '2027-03-12'), twee = await x.thuis('T2', 'Parijs', '14:00', 60, EEN, '2027-03-12'); await x.weg('B1', 'Oslo', '10:00', 60, EEN, '2027-03-13'); await x.thuis('T3', 'Oslo', '18:00', 60, EEN, '2027-03-14');
  x.goed(await x.maak(h, 30000, { terug: een + '+' + twee })); await x.laat(een, 150); const o = await x.order(); assert.deepEqual([o.terugStatus, ids(o.alternatieven)], ['overstap-gemist', []], 'T1 vliegt nog op de 12e: dat kaartje zou hij weggooien');
});
test('precies een uur tussen de landing en de terugreis is genoeg: op de lijst en bij het akkoord', async () => {
  const w = wereld(), a = await w.weg('A1', 'Oslo', '10:00', 60, EEN), b = await w.weg('B1', 'Oslo', '15:00', 60, EEN), t = await w.thuis('T1', 'Oslo', '19:00', 120, EEN), t2 = await w.thuis('T2', 'Oslo', '14:00', 120, EEN); w.goed(await w.maak(a, 20000, { terug: t }));
  const o = await w.order(); assert.deepEqual([ids(o.alternatieven), ids(o.terugAlternatieven)], [[b], [t2]], 'om 16 uur geland en om 17 uur terug; om 11 uur geland en om 12 uur terug'); w.goed(await w.kijk(o.id, w.naar(b))); w.goed(await w.kijk(o.id, w.naar(t2, 'terug')));
  const x = wereld(), h = await x.weg('A1', 'Oslo', '10:00', 60, EEN), n = await x.thuis('T2', 'Oslo', '14:00', 120, EEN); x.goed(await x.maak(h, 10000)); const los = await x.order(); assert.deepEqual(ids(los.terugOpties), [n]); x.goed(await x.kijk(los.id, { soort: 'terug-erbij', vluchtId: n }));
});

/* ---------- wat het lid leest ---------- */
test('is het straks niet bekend of annuleren iets oplevert, dan staat er ook wat het nu oplevert', async () => {
  const zin = async (vast, nu, straks) => { const w = wereld(), P = (prijs, terugDeel) => Object.assign({}, EEN, { prijs, terugDeel }), a = await w.weg('A1', 'Lyon', '08:00', 60, P(...vast)), b = await w.tussen('B1', 'Lyon', 'Porto', '12:00', 60, P(...nu)), b2 = await w.tussen('B2', 'Lyon', 'Porto', '14:00', 60, P(...straks));
    const o = w.goed(await w.maak(a + '+' + b, vast[0] + nu[0])).order; return w.goed(await w.kijk(o.id, w.naar(a + '+' + b2))).voorstel.toelichting.replace(/\u00a0/g, ' ').match(/Annuleert u daarna nog.*?\./)[0]; };
  assert.equal(await zin([10000, 0], [5000, 0], [8000, null]), 'Annuleert u daarna nog, dan is niet bekend of u iets terugkrijgt; nu is dat niets.');
  assert.equal(await zin([10000, 100], [5000, null], [8000, null]), 'Annuleert u daarna nog, dan krijgt u volgens de voorwaarden zeker € 100,00 terug; van € 80,00 is dat niet bekend; nu is dat € 100,00, en van nog € 50,00 is het niet bekend.');
});
test('een terugvlucht van ver: het vertrek staat er in plaatselijke tijd, en inchecken gaat bij de vervoerder', async () => {
  const JFK = { label: 'JFK', plaats: 'New York', lat: 40, lng: 1, zone: 'America/New_York' }, w = wereld(), a = await w.weg('A1', 'New York', '09:00', 480, Object.assign({ aankomst: Object.assign({ minuten: 480 }, JFK) }, EEN)), t = await w.thuis('T1', 'New York', '08:00', 420, EEN, '2027-03-15');
  await w.zet(t, Object.assign({ vertrek: Object.assign({ minuten: 420 }, JFK) }, EEN)); w.goed(await w.maak(a, 20000, { terug: t })); const [[antwoord, doe]] = await w.info(t, 'vlucht');
  assert.match(antwoord, /Vertrek uit New York: 20:00 op 14-03-2027, plaatselijke tijd\.$/); assert.equal(doe, 'U checkt in bij de vervoerder zelf. Kijk ter plaatse op het bord.');
});
test('een gemiste beschermde overstap na een zelfstandige: vluchten van een ander daarachter vallen er niet onder', async () => {
  const w = wereld(), a = await w.weg('A1', 'Oslo', '08:00', 60, EEN), b = await w.tussen('B1', 'Oslo', 'Parijs', '13:00', 60, TWEE), c = await w.tussen('C1', 'Parijs', 'Rome', '16:00', 60, TWEE), d = await w.tussen('D1', 'Rome', 'Athene', '21:00', 60, DRIE);
  w.goed(await w.maak([a, b, c, d].join('+'), 40000)); await w.laat(b, 100); assert.equal((await w.order()).status, 'overstap-gemist'); assert.match((await w.info(b, 'rechten'))[0].join(' '), /Vluchten na een zelfstandige overstap vallen daar niet onder\./);
});

test('een vertraging en een annulering liggen vast voordat het bericht uitgaat', async () => {
  const w = wereld(), a = await w.weg('A1', 'Parijs', '10:00', 60, EEN), b = await w.tussen('B1', 'Parijs', 'Porto', '13:00', 120, EEN);
  w.goed(await w.maak([a, b].join('+'), 20000));
  const vast = w.alsPostgres(), v = id => [w.db.data.luchthaven, vast('luchthaven')].map(l => l.vluchten.find(x => x.id === id));
  const uit = w.goed(await w.lucht.vluchtVertraag('t', a, 180, 'mist')); assert.deepEqual([uit.gemeld, uit.vlucht.tijd, w.berichten], [true, '13:00', ['Uw overstap wordt te kort']]);
  for (const x of v(a)) assert.deepEqual([x.vertraging.minuten, x.vertraging.gepland, x.tijd], [180, '10:00', '13:00'], 'het bericht drukt de vertraging niet weg');
  w.goed(await w.lucht.vluchtStatus('t', b, 'geannuleerd')); assert.equal(w.berichten[1], 'Uw reis gaat niet door zoals geboekt');
  for (const x of v(b)) assert.equal(x.status, 'geannuleerd'); for (const x of v(a)) assert.equal(x.vertraging.minuten, 180);
});

test('twee vluchten van een reis vallen tegelijk uit: het lid hoort het een keer per richting, en een mislukt bericht houdt het volgende niet tegen', async () => {
  const WEG = 'Uw reis gaat niet door zoals geboekt'; let stuk = false; const kwam = [], w = wereld({ notify: melding((key, m) => kwam.push(m.title), () => { if (stuk) { stuk = false; throw new Error('de opslag is weg'); } }) });
  const heen = await w.weg('H1', 'Oslo', '08:00', 120, EEN), terug = await w.thuis('T1', 'Oslo', '18:00', 120, EEN); w.goed(await w.maak(heen, 20000, { terug }));
  const uit = await Promise.all([heen, terug].map(id => w.lucht.vluchtStatus('t', id, 'geannuleerd'))); assert.deepEqual([uit.map(x => x.gemeld), kwam], [[true, true], [WEG, WEG]]);
  /* en twee keer dezelfde vlucht tegelijk: een bericht */
  const a = await w.weg('H2', 'Rome', '08:00', 120, EEN), b = await w.weg('H3', 'Wenen', '09:00', 120, EEN); w.goed(await w.maak(a, 10000)); w.goed(await w.maak(b, 10000)); kwam.length = 0;
  await Promise.all([a, a, a].map(id => w.lucht.vluchtStatus('t', id, 'geannuleerd'))); assert.deepEqual(kwam, [WEG]);
  kwam.length = 0; stuk = true; const c = await w.weg('H4', 'Milaan', '10:00', 120, EEN); w.goed(await w.maak(c, 10000));
  assert.deepEqual([(await Promise.all([b, c].map(id => w.lucht.vluchtStatus('t', id, 'geannuleerd')))).map(x => x.gemeld), kwam], [[false, true], [WEG]]);
});

test('valt er nog iets uit terwijl het bericht de deur uitgaat, dan hoort het lid dat meteen daarna', async () => {
  const WEG = 'Uw reis gaat niet door zoals geboekt'; let tijdens = null; const kwam = [], w = wereld({ notify: melding((key, m) => { kwam.push(m.title); if (tijdens) { tijdens(); tijdens = null; } }) });
  const heen = await w.weg('H1', 'Oslo', '08:00', 120, EEN), terug = await w.thuis('T1', 'Oslo', '18:00', 120, EEN); w.goed(await w.maak(heen, 20000, { terug }));
  tijdens = () => w.status(terug, 'geannuleerd'); assert.equal(w.goed(await w.lucht.vluchtStatus('t', heen, 'geannuleerd')).gemeld, true); assert.deepEqual(kwam, [WEG, WEG], 'eerst de heenreis, dan de terugreis');
  await w.laat(await w.weg('H9', 'Oslo', '20:00', 120, EEN), 30); w.goed(await w.lucht.vluchtStatus('t', heen, 'geannuleerd')); assert.equal(kwam.length, 2, 'en daarna weet hij het');
});

test('viel het antwoord weg, dan telt nog eens dezelfde tik niet dubbel, en krijgt het lid alsnog bericht', async () => {
  let kan = false; const kwam = [], w = wereld({ notify: melding((key, m) => kwam.push(m.title), () => { if (!kan) throw new Error('de opslag is weg'); }) });
  const a = await w.weg('A1', 'Parijs', '10:00', 60, EEN), b = await w.tussen('B1', 'Parijs', 'Porto', '13:00', 120, EEN), L = w.lucht, later = () => L.bord({ vanaf: D }).vluchten.find(x => x.id === a).vertraging;
  w.goed(await w.maak([a, b].join('+'), 20000));
  const een = w.goed(await L.vluchtVertraag('t', a, 180, 'mist', 'tik-1')); assert.deepEqual([een.gemeld, een.herhaald, later().minuten, kwam], [false, undefined, 180, []]);
  kan = true; const twee = w.goed(await L.vluchtVertraag('t', a, 180, 'mist', 'tik-1')); assert.deepEqual([twee.gemeld, twee.herhaald, later().minuten, kwam], [true, true, 180, ['Uw overstap wordt te kort']], 'een keer geteld, en nu met bericht');
  assert.deepEqual([(await L.vluchtVertraag('t', a, 60, 'mist', 'tik-1')).status, later().minuten], [409, 180], 'een sleutel hoort bij een vertraging');
  /* een andere tik telt gewoon op, net als een tik zonder sleutel; en de sleutel staat nergens op het bord */
  w.goed(await L.vluchtVertraag('t', a, 30, 'mist', 'tik-2')); w.goed(await L.vluchtVertraag('t', a, 30, 'mist')); w.goed(await L.vluchtVertraag('t', a, 30, 'mist')); assert.equal(later().minuten, 270);
  assert.deepEqual([w.goed(await L.vluchtVertraag('t', a, 180, 'mist', 'tik-1')).herhaald, later().minuten], [true, 270], 'ook als er intussen anderen tikten'); assert.doesNotMatch(JSON.stringify([L.bord({ vanaf: D }), twee]), /tik-/);
  /* wie zijn vertraging eraf haalt en nog eens tikt, komt niet onder nul uit */
  w.goed(await L.vluchtVertraag('t', a, -270, 'mist weg', 'tik-3')); assert.equal(w.goed(await L.vluchtVertraag('t', a, -270, 'mist weg', 'tik-3')).herhaald, true); assert.equal(later(), null);
  /* een annulering net zo: vast, geen bericht, en nog eens maakt het af */
  kwam.length = 0; kan = false; assert.deepEqual([w.goed(await L.vluchtStatus('t', b, 'geannuleerd')).gemeld, kwam], [false, []]);
  kan = true; const weer = w.goed(await L.vluchtStatus('t', b, 'geannuleerd')); assert.deepEqual([weer.gemeld, weer.herhaald, weer.vlucht.status, kwam], [true, true, 'geannuleerd', ['Uw reis gaat niet door zoals geboekt']]);
  assert.deepEqual([w.goed(await L.vluchtStatus('t', b, 'geannuleerd')).gemeld, kwam.length], [true, 1], 'en daarna niet nog eens');
  /* komt de herhaling pas als de vlucht al weg is, dan is het nog steeds dezelfde tik; een nieuwe kan dan niet meer */
  w.goed(await L.vluchtVertraag('t', a, 15, 'mist', 'tik-4')); w.status(a, 'vertrokken'); assert.deepEqual([w.goed(await L.vluchtVertraag('t', a, 15, 'mist', 'tik-4')).herhaald, (await L.vluchtVertraag('t', a, 15, 'mist', 'tik-5')).status], [true, 409]);
});

test('een vlucht die geland is kan niet meer uitvallen of vertragen, en zijn gate is nog bezet', async () => {
  const w = wereld(), a = await w.weg('A1', 'Parijs', '10:00', 90, EEN), t = await w.thuis('T1', 'Parijs', '16:00', 90, EEN, '2027-03-12');
  w.goed(await w.maak(a, 20000, { terug: t })); w.status(a, 'vertrokken'); klok('2027-03-12T15:10:00Z');
  for (const s of ['geland', 'bagage-op-band']) {
    w.goed(await w.lucht.vluchtStatus('t', t, s));
    assert.deepEqual([(await w.lucht.vluchtStatus('t', t, 'geannuleerd')).status, (await w.lucht.vluchtVertraag('t', t, 30, 'mist')).status], [409, 409], s);
  }
  assert.equal(w.db.data.luchthaven.vluchten.find(v => v.id === t).status, 'bagage-op-band');
});
