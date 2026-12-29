/* WAT EEN REIZIGER VOORAF EN TUSSENDOOR HOORT (kern/luchthaven/verbinding-beeld.js,
   order-beeld.js, order-bericht.js, order-verkoop.js, vluchten.js).
   Wat hier bewezen wordt:
   - voor hij boekt staat er wat annuleren kost, per deel als dat verschilt, en wat
     we niet weten heet onbekend: bij het zoeken, op het bord en bij de hele reis;
   - maakt een wijziging de voorwaarden slechter, hoort de terugreis niet bij de
     heenreis of ligt zijn koffer er al, dan leest hij dat voor zijn akkoord;
   - een bericht komt een keer per soort pech, en ook als zijn reis weer past;
   - lukt het bericht niet, dan staat de vertraging er en zegt RTG dat eerlijk;
   - of twee plekken dezelfde zijn, hangt af van wat het zijn: op de meter;
   - wat niet meer te koop is heet dicht, en hoeveel plaatsen er nog zijn is van
     buiten nergens aan te zien.
   Draai los: node --test test/reis-vooraf.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const melding = require('./lib/meldingstub');
const crypto = require('node:crypto');
const { maakLuchthaven } = require('../server/kern/luchthaven');
const V = require('../server/kern/luchthaven/verbinding');
const { overstap } = require('../server/kern/luchthaven/overstap');
const { zelfdePlek } = require('../server/lib/geo');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const S = key => ({ key }), plek = (label, meer) => Object.assign({ label, lat: 40, lng: 1 }, meer);
let teller = 0;

function wereld() {
  const db = { data: {} }, berichten = [], w = { stuk: null, doof: null };   // stuk: na zoveel transacties is de opslag weg
  let rij = Promise.resolve();
  const bewerkCollectie = (naam, fn) => (rij = rij.catch(() => {}).then(async () => { if (w.stuk != null && w.stuk-- <= 0) throw new Error('opslag weg'); const k = structuredClone(db.data[naam] || {}), uit = fn(k); db.data[naam] = k; return uit; }));
  const { lucht } = maakLuchthaven({ db, save() {}, bewerkCollectie, crypto, visumtaakVan: () => null,
    kern: () => ({ reiswereld: { komend: () => ({ komend: [], stil: [] }) }, ervaringLid: { agendaVoor: () => ({ dagen: [] }) }, agenda: { lijst: () => [] }, reiswijzer: () => ({ status: 404 }),
      notify: melding((key, m) => berichten.push([key, m.title, m.body]), key => { if (key === w.doof) throw new Error('de berichten zijn niet bewaard'); }), mobiliteitReis: { heelGevolg: () => ({ regels: [], bijkomend: 0 }), heelVolg: async () => ({ verzet: 0, mislukt: [] }) } }) });
  const goed = r => { assert.ok(r.ok, JSON.stringify(r)); return r; }, vlucht = id => db.data.luchthaven.vluchten.find(v => v.id === id);
  const op = async (soort, nummer, plaats, d, tijd, minuten, m) => { const thuis = soort === 'aankomst', v = goed(lucht.vluchtMaak('t', { nummer, soort, bestemming: thuis ? 'RTG Airport' : plaats, datum: dag(d), tijd })).vlucht;
    goed(await lucht.verkoopZet('t', v.id, Object.assign({ stoelen: 50, prijs: 10000, [thuis ? 'vertrek' : 'aankomst']: plek(plaats, { plaats, minuten }) }, m))); return v.id; };
  const weg = (nummer, naar, d, tijd, minuten, m) => op('vertrek', nummer, naar, d, tijd, minuten, m), thuis = (nummer, van, d, tijd, minuten, m) => op('aankomst', nummer, van, d, tijd, minuten, m);
  const tussen = async (nummer, van, naar, d, tijd, minuten, m) => goed(await lucht.eldersMaak('t', Object.assign({ nummer, bestemming: naar, datum: dag(d), tijd, stoelen: 50, prijs: 10000, vertrek: plek(van, { plaats: van }), aankomst: plek(naar, { minuten }) }, m))).vluchtId;
  const kenmerk = id => (id ? V.kenmerk(V.verbinding(db.data.luchthaven, id)) : undefined);
  const maak = async (key, id, prijs, m = {}) => goed(await lucht.orderMaak(S(key), 'C ' + key, Object.assign({ id, aantal: 1, prijs, kenmerk: kenmerk(id), terugKenmerk: kenmerk(m.terug), idem: 'vf-' + (++teller) }, m))).order;
  const voorstel = async (key, id, wens) => goed(await lucht.orderVoorstel(S(key), id, wens)).voorstel;
  const akkoord = (key, id, wens, p) => lucht.orderWijzig(S(key), id, Object.assign({ versie: p.versie, verschil: p.verschil, bijkomend: p.gevolgen.bijkomend, kenmerk: p.kenmerk, idem: 'vf-' + (++teller) }, wens));
  const order = async key => (await lucht.mijnOrders(key)).orders[0], later = (id, m) => lucht.vluchtVertraag('t', id, m, 'mist'), titels = key => berichten.filter(b => !key || b[0] === key).map(b => b[1]);
  return Object.assign(w, { db, lucht, berichten, goed, vlucht, weg, thuis, tussen, maak, voorstel, akkoord, order, later, titels });
}
const KORT = 'Uw overstap wordt te kort', GOED = 'Uw reis past weer zoals geboekt', WEG = 'Uw reis gaat niet door zoals geboekt', LAAT = 'U landt te laat voor uw terugreis';

test('voor het boeken staat er wat annuleren kost, en wat we niet weten heet onbekend', async () => {
  const w = wereld(), een = await w.weg('A1', 'Oslo', 5, '08:00', 180, { terugDeel: 50 }), niets = await w.weg('A2', 'Oslo', 5, '09:00', 180, { terugDeel: 0 }), stil = await w.weg('A3', 'Oslo', 5, '10:00', 180), alles = await w.weg('A4', 'Oslo', 5, '11:00', 180, { terugDeel: 100 });
  const p = await w.weg('B1', 'Parijs', 5, '07:00', 90, { terugDeel: 100, prijs: 3000 }), onbekend = await w.tussen('B2', 'Parijs', 'Oslo', 5, '12:00', 120, { prijs: 4000 }), nul = await w.tussen('B3', 'Parijs', 'Oslo', 5, '13:00', 120, { terugDeel: 0, prijs: 3000 });
  const zin = { [een]: 'Annuleert u, dan krijgt u volgens de voorwaarden 50% terug.', [niets]: 'Annuleert u, dan krijgt u volgens de voorwaarden niets terug.', [alles]: 'Annuleert u, dan krijgt u volgens de voorwaarden 100% terug.',
    [stil]: 'Wat u bij annuleren terugkrijgt is niet bekend. Vraag dat de vervoerder.', [p + '+' + onbekend]: 'Annuleert u, dan geldt per deel: B1 100% terug, B2 onbekend. Wat onbekend is, vraagt u de vervoerder.', [p + '+' + nul]: 'Annuleert u, dan geldt per deel: B1 100% terug, B3 niets terug.' };
  const routes = (await w.lucht.reisZoek(S('z'), { naar: 'Oslo', datum: dag(5) })).heen.routes;
  assert.deepEqual(Object.fromEntries(routes.map(r => [r.id, r.annuleren])), zin);
  for (const v of w.lucht.bord({ vanaf: dag(5) }).vluchten.filter(x => x.bestemming === 'Oslo')) assert.equal(v.verkoop.annuleren, zin[v.id], 'op het bord');
  assert.equal(w.lucht.reisVlucht(p + '+' + nul, 1).annuleren, zin[p + '+' + nul], 'en bij de hele reis');
});

test('met heen en terug in een order staat erbij over welke reis een bedrag gaat', async () => {
  const w = wereld(), heen = await w.weg('H1', 'Oslo', 5, '08:00', 180, { terugDeel: 100 }), later = await w.weg('H2', 'Oslo', 6, '08:00', 180, { terugDeel: 50 }), stil = await w.weg('H3', 'Oslo', 6, '10:00', 180), niets = await w.weg('H4', 'Oslo', 6, '12:00', 180, { terugDeel: 0 });
  const t = await w.thuis('T1', 'Oslo', 8, '12:00', 180, { terugDeel: 50 }), t2 = await w.thuis('T2', 'Oslo', 9, '12:00', 180, { terugDeel: 0 }), t3 = await w.thuis('T3', 'Oslo', 9, '16:00', 180), p1 = await w.tussen('P1', 'Oslo', 'Parijs', 9, '08:00', 120, { terugDeel: 100 }), p2 = await w.thuis('P2', 'Parijs', 9, '20:00', 90, { terugDeel: 0 });
  /* een terugreis erbij: de zin gaat over die terugreis, want de heenreis houdt zijn eigen voorwaarde */
  const los = await w.maak('x', heen, 10000), erbij = async id => (await w.voorstel('x', los.id, { soort: 'terug-erbij', vluchtId: id })).annuleren;
  assert.equal(await erbij(t), 'Annuleert u deze terugreis, dan krijgt u volgens de voorwaarden 50% terug.'); assert.equal(await erbij(t2), 'Annuleert u deze terugreis, dan krijgt u volgens de voorwaarden niets terug.');
  assert.equal(await erbij(t3), 'Wat u bij annuleren van deze terugreis terugkrijgt is niet bekend. Vraag dat de vervoerder.'); assert.equal(await erbij(p1 + '+' + p2), 'Annuleert u deze terugreis, dan geldt per deel: P1 100% terug, P2 niets terug.');
  const o = await w.maak('y', heen, 20000, { terug: t }), zegt = async (id, richting) => (await w.voorstel('y', o.id, { soort: 'verplaats', vluchtId: id, richting })).toelichting.split(' Uw heenreis')[0], A = 'Annuleert u daarna nog, dan ';
  /* een heenreis annuleert u alleen met uw terugreis erbij, dus daar gaat het over het geheel */
  assert.equal(await zegt(later), A + 'krijgt u voor uw hele reis volgens de voorwaarden zeker € 100,00 terug; nu is dat € 150,00.'); assert.equal(await zegt(stil), A + 'krijgt u voor uw hele reis volgens de voorwaarden zeker € 50,00 terug; van € 100,00 is dat niet bekend; nu is dat € 150,00.');
  assert.equal(await zegt(niets), A + 'krijgt u voor uw hele reis volgens de voorwaarden zeker € 50,00 terug; nu is dat € 150,00.'); assert.equal(await zegt(t2, 'terug'), A + 'krijgt u voor deze terugreis volgens de voorwaarden niets terug; nu is dat € 50,00.');
});

test('een goedkopere voorwaarde na een wijziging staat in het voorstel, en het akkoord geldt alleen daarvoor', async () => {
  const w = wereld(), vrij = await w.weg('C1', 'Oslo', 5, '08:00', 180, { terugDeel: 100 }), naar = async (nummer, m) => w.weg(nummer, 'Oslo', 6, String(8 + (++teller) % 12).padStart(2, '0') + ':00', 180, m);
  const niets = await naar('C2', { terugDeel: 0 }), half = await naar('C3', { terugDeel: 50 }), stil = await naar('C4', {}), duur = await naar('C5', { terugDeel: 50, prijs: 30000 }), zelfde = await naar('C6', { terugDeel: 100 });
  const o = await w.maak('x', vrij, 10000), zegt = async id => (await w.voorstel('x', o.id, { soort: 'verplaats', vluchtId: id })).toelichting;
  assert.equal(await zegt(niets), 'Annuleert u daarna nog, dan krijgt u volgens de voorwaarden niets terug; nu is dat € 100,00.');
  assert.equal(await zegt(half), 'Annuleert u daarna nog, dan krijgt u volgens de voorwaarden zeker € 50,00 terug; nu is dat € 100,00.');
  assert.equal(await zegt(stil), 'Annuleert u daarna nog, dan is niet bekend of u iets terugkrijgt; nu is dat € 100,00.');
  assert.equal(await zegt(duur), 'Annuleert u daarna nog, dan krijgt u volgens de voorwaarden zeker € 150,00 terug; nu is dat € 100,00.', 'er komt € 200,00 bij, en daarvan komt maar een deel terug'); assert.equal(await zegt(zelfde), '');
  /* de verkoper maakt de voorwaarde slechter terwijl het lid nog leest */
  const wens = { soort: 'verplaats', vluchtId: half }, p = await w.voorstel('x', o.id, wens); w.goed(await w.lucht.verkoopZet('t', half, { stoelen: 50, prijs: 10000, terugDeel: 0 }));
  assert.equal((await w.akkoord('x', o.id, wens, p)).status, 409); assert.equal((await w.order('x')).versie, 1);
  w.goed(await w.akkoord('x', o.id, wens, await w.voorstel('x', o.id, wens))); assert.equal((await w.voorstel('x', o.id, { soort: 'annuleer' })).terug.zeker, 0);
});

test('de order zoals het lid hem leest: per reiziger zijn bedrag en stand, en wat er nieuw is aan een andere reis', async () => {
  const w = wereld(), E = { airline: 'Een' }, a = await w.weg('J1', 'Parijs', 5, '08:00', 90, { ...E, prijs: 4000 }), b = await w.tussen('J2', 'Parijs', 'Oslo', 5, '12:00', 120, { ...E, prijs: 3000 }), c = await w.tussen('J3', 'Parijs', 'Oslo', 5, '16:00', 120, { ...E, prijs: 3000 }), d = await w.weg('J4', 'Oslo', 6, '08:00', 180, { ...E, prijs: 7000 });
  const t = await w.thuis('J5', 'Oslo', 9, '18:00', 180, { ...E, prijs: 5000 }), later = await w.thuis('J6', 'Oslo', 10, '18:00', 180, { ...E, prijs: 6000 }), o = await w.maak('x', a + '+' + b, 12000, { aantal: 2, terug: t });
  assert.deepEqual([o.totaal, o.terugTotaal, o.reizigers.map(r => [r.nr, r.prijs, r.weg, r.status, r.boekingen.length])], [24000, 10000, [[1, 12000, false, 'geboekt', 3], [2, 12000, false, 'geboekt', 3]]]);
  assert.deepEqual([o.heen.delen[1].overstap.bagage, o.heen.delen[1].overstap.papier], ['door', 'U blijft hier meestal op de luchthaven. De regels van dit land kennen we niet; kijk na of u een visum of transitvisum nodig heeft.']);
  assert.deepEqual(o.historie.map(h => [h.wat, h.was, h.wordt, h.uitleg]), [[o.historie[0].wat, null, 24000, '']]);
  const nieuw = Object.fromEntries(o.alternatieven.map(x => [x.id, [x.nieuw.nummer, x.nieuw.van, x.nieuw.eerste]])); assert.deepEqual([nieuw[a + '+' + c], nieuw[d]], [['J3', 'Parijs', false], ['J4', 'RTG Airport', true]], 'een deel dat verandert, of alles'); assert.deepEqual(o.terugAlternatieven.map(x => x.id), [later]);
  const kaal = (await w.lucht.mijnOrders('x', true)).orders[0]; assert.deepEqual([kaal.alternatieven, kaal.terugAlternatieven, kaal.terugOpties, kaal.eerstTerug, kaal.totaal], [[], [], [], false, 24000], 'in een lijst staan geen andere vluchten');
  /* de prijs is die van wie nog meegaat, en die van toen hij boekte */
  let p2 = await w.voorstel('x', o.id, { soort: 'reiziger-weg', nr: 1 }); w.goed(await w.akkoord('x', o.id, { soort: 'reiziger-weg', nr: 1 }, p2)); const om = { soort: 'verplaats', vluchtId: d }; p2 = await w.voorstel('x', o.id, om); const anders = w.goed(await w.akkoord('x', o.id, om, p2)).order;
  assert.deepEqual([anders.heen.delen.map(x => x.prijs), anders.totaal, anders.reizigers.map(r => r.weg)], [[7000], 12000, [true, false]]); w.goed(await w.lucht.verkoopZet('t', d, { stoelen: 50, prijs: 9000 })); assert.deepEqual((await w.order('x')).heen.delen.map(x => x.prijs), [7000], 'de verkoper verhoogt zijn prijs, wat u betaalde blijft');
  /* een ander land in, en een order die niet meer loopt */
  const los = await w.weg('J7', 'Gent', 5, '06:00', 60, { airline: 'Twee' }), los2 = await w.tussen('J8', 'Gent', 'Rome', 5, '14:00', 120, E); await w.thuis('J9', 'Rome', 12, '18:00', 120);
  const p = await w.maak('y', los + '+' + los2, 20000); assert.match(p.heen.delen[1].overstap.papier, /^U moet hier het land in\. /); assert.ok(p.terugOpties.length, 'er is een terugreis te kiezen');
  const weg = { soort: 'annuleer' }, na = w.goed(await w.akkoord('y', p.id, weg, await w.voorstel('y', p.id, weg))).order; assert.deepEqual([na.status, na.alternatieven, na.terugOpties], ['geannuleerd', [], []]); assert.equal(typeof na.historie.at(-1).uitleg, 'string');
});

test('elke uitleg bij een voorstel: wie wat betaalt, wat terugkomt, en wat we niet weten', () => {
  const zeg = p => require('../server/kern/luchthaven/order-beeld')({ publiek: x => x }).toelichting(Object.assign({ verschil: 0 }, p)), pech = m => zeg(Object.assign({ pech: true }, m)), terug = (zeker, kwijt, onbekend) => zeg({ terug: { zeker, kwijt, onbekend } });
  const DEK = ' Kijk of uw reisverzekering dit dekt.', LOS = 'Een deel van uw reis viel onder een zelfstandige overstap. ';
  assert.equal(pech({ verloren: true, houdt: 5000, kwijt: 2500 }), LOS + 'Van die vluchten telt volgens de voorwaarden € 50,00 nog mee en vervalt € 25,00. Nieuwe betaalt u zelf.' + DEK);
  assert.equal(pech({ verloren: true, houdt: 5000, kwijt: 0 }), LOS + 'Van die vluchten telt volgens de voorwaarden € 50,00 nog mee. Nieuwe betaalt u zelf.' + DEK);
  assert.equal(pech({ verloren: true, houdt: 0, kwijt: 7500 }), LOS + 'Die vluchten (€ 75,00) vervallen, en nieuwe betaalt u zelf.' + DEK); assert.equal(pech({ verloren: true, houdt: 0, kwijt: 0 }), LOS + 'Die vluchten vervallen, en nieuwe betaalt u zelf.' + DEK);
  assert.equal(pech({ verloren: true, teLaat: true, houdt: 0, kwijt: 7500 }), 'U haalt uw terugreis niet, en de vervoerder daarvan staat niet in voor uw heenreis. Die vluchten (€ 75,00) vervallen, en nieuwe betaalt u zelf.' + DEK);
  assert.equal(pech({ verloren: true, teLaat: true, deels: true, houdt: 0, kwijt: 5000 }), LOS + 'Die vluchten (€ 50,00) vervallen, en nieuwe betaalt u zelf.' + DEK, 'het begin van de terugreis boekt de vervoerder wel om');
  assert.equal(pech({ mee: true, vervallen: true }), 'Bij deze terugreis past geen andere heenreis. Beide horen bij dezelfde vervoerder of afspraak; de terugreis omboeken kost u niets extra.');
  assert.equal(pech({ vervallen: true, teLaat: true }), 'De vervoerder heeft een deel geschrapt; omboeken kost u niets extra.'); assert.equal(pech({ teLaat: true }), 'U haalt uw terugreis niet door een late landing; omboeken kost u niets extra.'); assert.equal(pech({}), 'U mist een beschermde overstap; omboeken kost u niets extra.');
  assert.equal(terug(0, 0, 9000), 'Wat u van de € 90,00 terugkrijgt is niet bekend. Vraag dat de vervoerder.'); assert.equal(terug(0, 9000, 0), 'Volgens de voorwaarden krijgt u € 0,00 terug; niet terug: € 90,00.'); assert.equal(terug(9000, 0, 0), 'Volgens de voorwaarden krijgt u € 90,00 terug.');
  for (const [z, k, wat] of [[3000, 0, '30,00 terug'], [0, 2000, '0,00 terug; niet terug: € 20,00'], [3000, 2000, '30,00 terug; niet terug: € 20,00']]) assert.equal(terug(z, k, 1000), 'Volgens de voorwaarden krijgt u € ' + wat + '; nog niet bekend: € 10,00, vraag dat de vervoerder.');
  assert.equal(zeg({ verschil: -1 }), 'Dit is het verschil in prijs. Wat u werkelijk terugkrijgt, hangt af van de voorwaarden van de vervoerder.'); assert.equal(zeg({ verschil: 1 }), ''); assert.equal(zeg({}), '');
  const later = (nu, straks) => zeg({ later: { nu: { zeker: nu[0], onbekend: nu[1] }, straks: { zeker: straks[0], onbekend: straks[1] } } }), A = 'Annuleert u daarna nog, dan ';
  for (const [nu, straks, wat] of [[[0, 0], [0, 0], 'krijgt u volgens de voorwaarden niets terug.'], [[0, 0], [5000, 0], 'krijgt u volgens de voorwaarden zeker € 50,00 terug; nu is dat niets.'], [[0, 9000], [0, 0], 'krijgt u volgens de voorwaarden niets terug; nu is dat niet bekend.'],
    [[0, 9000], [0, 9500], 'is niet bekend of u iets terugkrijgt.'], [[2000, 0], [2000, 700], 'krijgt u volgens de voorwaarden zeker € 20,00 terug; van € 7,00 is dat niet bekend; nu is dat € 20,00.'], [[2000, 0], [2000, 0], 'krijgt u volgens de voorwaarden zeker € 20,00 terug.'],
    [[2000, 900], [2000, 0], 'krijgt u volgens de voorwaarden zeker € 20,00 terug; nu is dat € 20,00, en van nog € 9,00 is het niet bekend.'], [[2000, 700], [2000, 700], 'krijgt u volgens de voorwaarden zeker € 20,00 terug; van € 7,00 is dat niet bekend.'],
    /* wat nu onbekend is staat er altijd bij, ook als er straks evenveel onbekend is */
    [[9000, 700], [2000, 700], 'krijgt u volgens de voorwaarden zeker € 20,00 terug; van € 7,00 is dat niet bekend; nu is dat € 90,00, en van nog € 7,00 is het niet bekend.'], [[9000, 700], [0, 700], 'is niet bekend of u iets terugkrijgt; nu is dat € 90,00, en van nog € 7,00 is het niet bekend.']]) assert.equal(later(nu, straks), A + wat);
  assert.equal(pech({ mee: true, verschil: 700 }), 'Bij deze terugreis past geen andere heenreis. De vervoerder van uw heenreis boekt zijn deel van de terugreis kosteloos om; voor de rest betaalt u het verschil in prijs.');
  assert.equal(pech({ verloren: true, houdt: 0, kwijt: 7500, verschil: -1 }), LOS + 'Die vluchten (€ 75,00) vervallen, en nieuwe betaalt u zelf.' + DEK + ' Wat u werkelijk terugkrijgt, hangt af van de voorwaarden van de vervoerder.');
  assert.equal(pech({ later: { nu: { zeker: 9000, onbekend: 0 }, straks: { zeker: 0, onbekend: 0 } }, los: true, bagage: true }), 'U mist een beschermde overstap; omboeken kost u niets extra. Annuleert u daarna nog, dan krijgt u volgens de voorwaarden niets terug; nu is dat € 90,00. Uw heenreis en deze terugreis horen niet bij elkaar: mist u de terugreis door een late landing, dan betaalt u zelf een nieuwe. U leverde al bagage in. Vraag bij de bagagebalie wat daarmee gebeurt.');
});

test('een terugreis die niet bij de heenreis hoort zegt dat, bij het zoeken en voor het akkoord', async () => {
  const w = wereld(), heen = await w.weg('D1', 'Oslo', 5, '08:00', 180, { airline: 'Een', samen: 'Ster' }), los = await w.thuis('D2', 'Oslo', 7, '08:00', 180, { airline: 'Twee' }), vast = await w.thuis('D3', 'Oslo', 7, '12:00', 180, { airline: 'een' }), ster = await w.thuis('D4', 'Oslo', 7, '16:00', 180, { airline: 'Drie', samen: 'ster' }), leeg = await w.thuis('D5', 'Oslo', 7, '20:00', 180);
  const z = await w.lucht.reisZoek(S('z'), { naar: 'Oslo', datum: dag(5), terugDatum: dag(7), heenId: heen });
  assert.deepEqual(Object.fromEntries(z.terug.routes.map(r => [r.id, !!r.los])), { [los]: true, [vast]: false, [ster]: false, [leeg]: true }, 'wie niets opgaf, staat nergens voor in');
  const o = await w.maak('x', heen, 10000);
  for (const [id, wel] of [[los, true], [vast, false], [ster, false], [leeg, true]]) assert.equal(/horen niet bij elkaar: mist u de terugreis door een late landing, dan betaalt u zelf een nieuwe/.test((await w.voorstel('x', o.id, { soort: 'terug-erbij', vluchtId: id })).toelichting), wel, id);
});

test('ligt de koffer er al, dan zegt het voorstel dat; ligt hij op een vlucht die blijft of is hij terug, dan niet', async () => {
  const w = wereld(), E = { airline: 'Een' }, a = await w.weg('E1', 'Parijs', 5, '08:00', 90, E), b = await w.tussen('E2', 'Parijs', 'Oslo', 5, '12:00', 120, E), c = await w.tussen('E3', 'Parijs', 'Oslo', 5, '18:00', 120, E), d = await w.weg('E4', 'Oslo', 6, '08:00', 180, E);
  const o = await w.maak('x', a + '+' + b, 20000), [op, daarna] = o.reizigers[0].boekingen, l = () => w.db.data.luchthaven, zin = /U leverde al bagage in\. Vraag bij de bagagebalie wat daarmee gebeurt\./;
  w.goed(await w.lucht.vluchtStatus('t', b, 'geannuleerd')); Object.assign(l().boekingen.find(x => x.id === op), { status: 'ingecheckt' });
  const zegt = async wens => zin.test((await w.voorstel('x', o.id, wens)).toelichting), blijft = { soort: 'verplaats', vluchtId: a + '+' + c }, anders = { soort: 'verplaats', vluchtId: d };
  assert.deepEqual([await zegt(blijft), await zegt(anders)], [false, false], 'zonder koffer');
  l().koffers.push({ id: 'k1', tag: 'T1', vluchtId: a, boekingId: op, status: 'ingecheckt' });
  assert.deepEqual([await zegt(blijft), await zegt(anders), await zegt({ soort: 'annuleer' })], [false, true, true], 'hij gaat mee op de vlucht die blijft');
  /* de terugreis staat los van de koffer op de heenweg */
  const t = await w.thuis('E5', 'Oslo', 9, '18:00', 180, E), erbij = { soort: 'terug-erbij', vluchtId: t }; assert.equal(await zegt(erbij), false); const p = await w.voorstel('x', o.id, erbij); w.goed(await w.akkoord('x', o.id, erbij, p)); assert.equal(await zegt({ soort: 'terug-weg' }), false);
  const op2 = (await w.order('x')).reizigers[0].boekingen[2]; l().koffers.push({ id: 'k2', tag: 'T2', vluchtId: t, boekingId: op2, status: 'ingecheckt' }); assert.equal(await zegt({ soort: 'terug-weg' }), true, 'deze ligt wel op de terugreis');
  l().koffers[0].status = 'opgehaald'; assert.deepEqual([await zegt({ soort: 'annuleer' }), await zegt(anders)], [true, false], 'annuleren raakt allebei de reizen, een andere heenreis alleen de heenreis'); l().koffers[0].status = 'ingecheckt'; l().koffers.pop();
  l().koffers[0].status = 'opgehaald'; assert.equal(await zegt(anders), false);
  Object.assign(l().koffers[0], { boekingId: 'van-een-ander', status: 'ingecheckt' }); assert.equal(await zegt(anders), false); assert.ok(daarna);
});

test('een bericht per soort pech, en een als de reis weer past', async () => {
  const w = wereld(), E = { airline: 'Een' }, a = await w.weg('F1', 'Parijs', 5, '08:00', 90, E), b = await w.tussen('F2', 'Parijs', 'Oslo', 5, '11:00', 120, E), c = await w.tussen('F3', 'Parijs', 'Oslo', 5, '20:00', 120, E);
  const o = await w.maak('x', a + '+' + b, 20000); await w.maak('y', a, 10000);
  const doet = async (id, m) => { const was = w.berichten.length; assert.equal(w.goed(await w.later(id, m)).gemeld, true); return w.berichten.slice(was).map(x => x[1]); };
  assert.deepEqual([await doet(a, 20), await doet(a, 60), await doet(a, 10), await doet(b, 5)], [[], [KORT], [], []], 'een keer, ook als het erger wordt');
  assert.deepEqual([await doet(b, 180), await doet(b, 10)], [[GOED], []], 'past het weer, dan hoort hij dat een keer'); assert.equal((await w.order('x')).status, 'actief');
  assert.deepEqual(await doet(a, 170), [KORT], 'en gaat het opnieuw mis, dan ook');
  w.goed(await w.lucht.vluchtStatus('t', b, 'geannuleerd')); assert.equal(w.titels().at(-1), WEG, 'nu is het iets anders');
  /* na het omboeken is het oude bericht niet meer waar: hij kreeg zijn nieuwe reis al te zien */
  const wens = { soort: 'verplaats', vluchtId: a + '+' + c }; w.goed(await w.akkoord('x', o.id, wens, await w.voorstel('x', o.id, wens)));
  assert.deepEqual([await doet(a, 5), await doet(c, 5)], [[], []]); assert.deepEqual(w.titels('y'), [], 'wie alleen naar Parijs gaat mist niets');
  for (const [, titel, tekst] of w.berichten) { assert.doesNotMatch(tekst, /Parijs|Oslo|F\d|\d\d:\d\d/, 'op het vergrendelscherm staat niet waar iemand heen gaat');
    assert.equal(tekst, titel === GOED ? 'U hoeft niets te doen. Kijk bij Mijn reizen voor de nieuwe tijden.' : 'Kijk bij Mijn reizen hoe u verder kunt.'); }
  /* wie zijn order annuleerde krijgt niets meer */
  const n = w.berichten.length, wegWens = { soort: 'annuleer' }; w.goed(await w.akkoord('x', o.id, wegWens, await w.voorstel('x', o.id, wegWens))); w.goed(await w.lucht.vluchtStatus('t', c, 'geannuleerd')); assert.equal(w.berichten.length, n);
});

test('heen en terug hebben elk hun eigen bericht, en een oude lijst van berichten stoort niet', async () => {
  const w = wereld(), E = { airline: 'Een' }, heen = await w.weg('G1', 'Oslo', 5, '08:00', 120, E), terug = await w.thuis('G2', 'Oslo', 5, '14:00', 120, E); await w.maak('x', heen, 20000, { terug });
  w.db.data.luchthaven.orders[0].gemeld = ['oud', 'spul']; await w.later(heen, 300); assert.deepEqual(w.titels(), [LAAT]);
  await w.later(heen, -60); assert.deepEqual(w.titels(), [LAAT], 'nog steeds te laat'); await w.later(heen, -240); assert.deepEqual(w.titels(), [LAAT, GOED]);
  w.goed(await w.lucht.vluchtStatus('t', terug, 'geannuleerd')); w.goed(await w.lucht.vluchtStatus('t', heen, 'geannuleerd')); assert.deepEqual(w.titels().slice(2), [WEG, WEG], 'elke richting een keer');
});

test('lukt het bericht niet, dan staat de vertraging er en zegt RTG dat; de volgende keer hoort iedereen het alsnog, een keer', async () => {
  const w = wereld(), E = { airline: 'Een' }, a = await w.weg('H1', 'Parijs', 5, '08:00', 90, E), b = await w.tussen('H2', 'Parijs', 'Oslo', 5, '11:00', 120, E); await w.maak('x', a + '+' + b, 20000); await w.maak('y', a + '+' + b, 20000);
  w.stuk = 1; const r = await w.later(a, 60); assert.deepEqual([r.ok, r.gemeld, r.vlucht.tijd, r.vlucht.vertraging.minuten], [true, false, '09:00', 60], 'geen fout: dan zou de leiding het nog eens doen'); assert.deepEqual(w.titels(), []);
  w.stuk = 0; await assert.rejects(w.later(a, 30), /opslag weg/); w.stuk = null; assert.deepEqual([w.vlucht(a).tijd, w.vlucht(a).vertraging.minuten], ['09:00', 60], 'lukt de vertraging zelf niet, dan staat er niets halfs');
  w.doof = 'y'; const half = await w.later(a, 5); assert.deepEqual([half.ok, half.gemeld, half.vlucht.vertraging.minuten, w.titels()], [true, false, 65, []], 'de berichten horen bij elkaar: niet de een wel en de ander niet');
  w.doof = null; const na = await w.later(a, 5); assert.equal(na.gemeld, true); assert.deepEqual(w.berichten.map(x => x.slice(0, 2)).sort(), [['x', KORT], ['y', KORT]]);
  assert.equal((await w.later(a, 5)).gemeld, true); assert.equal(w.berichten.length, 2, 'en niemand twee keer');
});

test('ingelopen vertraging gaat er weer af, nooit voorbij de geplande tijd, ook over middernacht', async () => {
  const w = wereld(), a = await w.weg('I1', 'Oslo', 5, '23:50', 120), stand = r => [r.vlucht.datum, r.vlucht.tijd, r.vlucht.vertraging && r.vlucht.vertraging.minuten];
  assert.deepEqual(stand(await w.later(a, 30)), [dag(6), '00:20', 30]); assert.deepEqual(stand(await w.later(a, -20)), [dag(6), '00:00', 10]);
  for (const m of [-20, -4, 0, 4, 721, -721, 'veel', null, undefined, NaN]) assert.equal((await w.later(a, m)).status, 400, String(m)); assert.deepEqual([w.vlucht(a).tijd, w.vlucht(a).vertraging.minuten], ['00:00', 10], 'een weigering verandert niets');
  assert.deepEqual(stand(await w.later(a, -10)), [dag(5), '23:50', null]);
  /* wat in de lucht verloren ging, komt daar ook weer binnen */
  const t = await w.thuis('I2', 'Oslo', 5, '14:00', 120), op = () => { const s = V.stuk(w.vlucht(t)); return [s.op, s.aan]; }, was = op(); w.vlucht(t).vertraging = { minuten: 40, lucht: 40 }; w.vlucht(t).tijd = '14:40';
  assert.deepEqual(op(), [was[0], was[1] + 40 * 60000], 'hij landt later en vertrok op tijd'); w.goed(await w.later(t, -40)); assert.deepEqual(op(), was);
});

test('dezelfde plek: een luchthaven is groot, twee stations liggen dicht bij elkaar', () => {
  const punt = (meter, station) => Object.assign({ lat: 48.88 + meter / 111195, lng: 2.35 }, station ? { station: true } : {}), hier = punt(0), halte = punt(0, true);
  assert.deepEqual([1490, 1510].map(m => zelfdePlek(hier, punt(m))), [true, false], 'twee luchthavens'); assert.deepEqual([190, 210, 530].map(m => zelfdePlek(halte, punt(m, true))), [true, false, false], 'twee stations');
  assert.equal(zelfdePlek(halte, punt(1000)), true, 'het station van de luchthaven'); assert.equal(zelfdePlek(null, hier), false); assert.equal(zelfdePlek(hier, { lat: null, lng: 2 }), false);
  const t0 = Date.parse('2027-03-10T10:00:00Z'), a = { naar: 'Parijs', aan: t0, halteNaar: 'Gare du Nord', puntNaar: hier, wijze: 'trein' }, b = { op: t0 + 150 * 60000, halteVan: 'Gare de l\'Est', puntVan: punt(530), wijze: 'trein' };
  assert.deepEqual(overstap(a, b).wissel, { van: 'Gare du Nord', naar: 'Gare de l\'Est' }); assert.equal(overstap(a, Object.assign({}, b, { wijze: 'vlucht' })).wissel, null); assert.equal(overstap(a, Object.assign({}, b, { halteVan: 'gare  du nord', puntVan: null })).wissel, null, 'dezelfde naam is dezelfde plek');
});

test('van buiten is nergens aan te zien hoeveel plaatsen er nog zijn, en wat niet meer te koop is heet dicht', async () => {
  const kijk = async stoelen => { const w = wereld(), a = await w.weg('J1', 'Parijs', 5, '08:00', 90, { stoelen }), b = await w.tussen('J2', 'Parijs', 'Oslo', 5, '12:00', 120, { stoelen }), t = await w.thuis('J3', 'Oslo', 8, '12:00', 180, { stoelen });
    const o = await w.maak('x', a + '+' + b, 20000), alles = [await w.lucht.reisZoek(S('z'), { naar: 'Oslo', datum: dag(5), terugDatum: dag(8) }), w.lucht.bord({ vanaf: dag(5) }), await w.lucht.mijnOrders('x'), await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'terug-erbij', vluchtId: t }),
      await w.lucht.orderMaak(S('y'), 'C y', { id: a + '+' + b, aantal: 9, prijs: 20000, kenmerk: V.kenmerk(V.verbinding(w.db.data.luchthaven, a + '+' + b)), idem: 'q' })];
    const naam = new Map([[a, 'A'], [b, 'B'], [t, 'T'], [o.id, 'O']].concat(o.reizigers[0].boekingen.map((x, i) => [x, 'K' + i]))); return JSON.stringify(alles, (k, v) => (['at', 'kenmerk', 'door'].includes(k) ? '-' : v)).replace(/(vl|bk|or)_?[0-9a-f]{8,}/g, x => naam.get(x) || x).replace(/€|\s+/g, ' '); };
  const [acht, twee] = [await kijk(9), await kijk(4)]; assert.equal(acht, twee, 'met acht vrije plaatsen precies hetzelfde als met drie'); assert.match(twee, /geen plaats meer voor 9 reizigers/);
  const w = wereld(), v = await w.weg('J4', 'Oslo', 5, '08:00', 180, { stoelen: 1 }), leeg = w.goed(w.lucht.vluchtMaak('t', { nummer: 'J5', bestemming: 'Oslo', datum: dag(5), tijd: '09:00' })).vlucht, op = id => w.lucht.bord({ vanaf: dag(5) }).vluchten.find(x => x.id === id).verkoop;
  assert.deepEqual([op(v).prijs, op(v).plaats], [10000, true]); await w.maak('x', v, 10000); assert.deepEqual([op(v).prijs, op(v).plaats, op(v).dicht], [10000, false, undefined], 'vol is niet dicht');
  w.vlucht(v).status = 'boarding'; assert.deepEqual(op(v), { dicht: true }); assert.equal(op(leeg.id), null, 'nooit in de verkoop geweest');
});
