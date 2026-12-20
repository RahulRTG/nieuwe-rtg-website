'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const financien = require('../server/bedrijf/ondernemen-geld');
const scenario = require('../server/bedrijf/ondernemen-scenario');
const werk = require('../server/bedrijf/ondernemen-werk');
function basis() {
  const p = { id: 'p1', naam: 'Workshop', praktijkRef: 'k1' };
  const x = { klantId: 'c1', versie: 3, stand: 'bevestigd', voorstel: 'Workshop', bedragMinor: 12000, valuta: 'EUR', decimalen: 2 };
  const w = { code: 'A', naam: 'Werk A', klanten: { c1: { naam: 'Klant A' } }, projecten: { p1: p }, kansen: { k1: { praktijk: x } } };
  const g = { w, l: { id: 'l1' }, rechten: ['project', 'klant', 'geld'] };
  const betalen = { beeld: () => ({ beschikbaar: false, stand: null }) };
  const ctx = { app: { post() {} }, nu: () => '2026-12-12T10:00:00Z', crypto, praktijkBetalen: betalen,
    regelStand: (w2, u, v) => ({ mag: !!v.goedgekeurd, ontbreekt: v.goedgekeurd ? [] : ['geld.goedkeuren'] }) };
  const api = require('../server/bedrijf/ondernemen')(ctx);
  const geld = (ts = [], us = []) => financien({ betalen, regelStand: ctx.regelStand })(w, p, x, ts, us);
  return { p, x, w, g, betalen, geld, beeld: b => api.ondernemersbeeld(g, b) };
}
const taak = (extra = {}) => ({ id: 't1', projectId: 'p1', titel: 'Locatie', kolom: 'te doen',
  externeAfspraak: { herkomst: 'rtg-aanvraag', stand: 'bevestigd', bedragMinor: 2000, valuta: 'EUR', decimalen: 2, versie: 2 }, ...extra });
test('geen bronnen geeft onbekend, een voorstel is geen ontvangst, lezen muteert niets', () => {
  const f = basis(), voor = JSON.stringify(f.w), d = f.beeld();
  assert.equal(d.opdrachten[0].geld.bekendeKostenMinor, null);
  assert.equal(d.opdrachten[0].geld.ontvangstMinor, null);
  assert.equal(d.opdrachten[0].taken.uren, null);
  assert.equal(d.totalen[0].ontvangen.bedragMinor, null);
  assert.equal(JSON.stringify(f.w), voor);
});
test('leveranciersafspraak en volledige gekoppelde uitgave tellen precies eenmaal', () => {
  const f = basis(), t = taak(), u = { id: 'u1', leveranciersTaakId: t.id, waardeCenten: 2000 };
  const d = f.geld([t], [u, { id: 'u2', waardeCenten: 500 }]);
  assert.equal(d.bekendeKostenMinor, 2500); assert.deepEqual(d.gedekteLeveranciers, ['t1']);
  assert.equal(d.ruimteNaBekendeKostenMinor, 9500); assert.equal(d.kostenVolledig, false);
  assert.equal(d.uitgaven[0].stand, 'wacht op goedkeuring');
  u.goedgekeurd = true; assert.equal(f.geld([t], [u]).uitgaven[0].stand, 'goedgekeurd');
  u.betaald = { via: 'extern' }; assert.equal(f.geld([t], [u]).uitgaven[0].stand, 'betaald genoteerd');
});
test('onbekende en geannuleerde afspraken, aanvragen en dubbelzinnige koppeling worden niet stil weggepoetst', () => {
  const f = basis(), t = taak();
  t.externeAfspraak.stand = 'aangevraagd';
  assert.equal(f.geld([t]).bekendeKostenMinor, null); assert.equal(f.geld([t]).aangevraagdMinor, 2000);
  t.geannuleerd = true; assert.equal(f.geld([t]).leveranciers.length, 0);
  delete t.geannuleerd; t.externeAfspraak.stand = 'bevestigd'; delete t.externeAfspraak.bedragMinor;
  assert.equal(f.geld([t]).onbekend[0].soort, 'leverancier');
  t.externeAfspraak.bedragMinor = 2000;
  const d = f.geld([t], [{ id: 'u1', leveranciersTaakId: 't1', waardeCenten: 1000 }]);
  assert.equal(d.bekendeKostenMinor, null, 'onduidelijke koppeling krijgt geen dubbel geteld totaal');
  assert.equal(d.ruimteNaBekendeKostenMinor, null); assert.ok(d.onbekend.some(x => x.soort === 'koppeling'));
});
test('ontvangst vraagt gelijk bedrag en valuta, bevestiging en afhandeling; refunds geven geen oude bruto-ontvangst', () => {
  const f = basis();
  const b = { status: 'BEVESTIGD', bedragCenten: 12000, valuta: 'eur', afgehandeld: true };
  f.betalen.beeld = () => ({ stand: b }); assert.equal(f.geld().ontvangstMinor, 12000);
  for (const status of ['WACHT_OP_KLANT', 'IN_BEHANDELING', 'CONTROLE_NODIG', 'TERUGBETALING_WACHT', 'GEDEELTELIJK_TERUGBETAALD', 'TERUGBETAALD']) {
    b.status = status; assert.equal(f.geld().ontvangstMinor, null, status);
  }
  b.status = 'BEVESTIGD'; b.valuta = 'jpy'; assert.equal(f.geld().ontvangstMinor, null);
  b.valuta = 'eur'; b.bedragCenten = 1; assert.equal(f.geld().ontvangstMinor, null);
  b.bedragCenten = 12000; b.afgehandeld = false; assert.equal(f.geld().ontvangstMinor, null);
});
test('financieel recht ontbreekt: geen kosten, betaalgegevens, totalen of financiële signalen', () => {
  const f = basis(); f.g.rechten = ['project', 'klant'];
  f.w.uitgaven = { u: { id: 'u', projectId: 'p1', omschrijving: 'GEHEIME KOSTEN', waardeCenten: 333 } };
  f.betalen.beeld = () => { throw new Error('Afgeschermde bron mag niet worden gelezen'); };
  const d = f.beeld(); assert.equal(d.opdrachten[0].geld, null); assert.deepEqual(d.totalen, []);
  assert.equal(JSON.stringify(d).includes('GEHEIME'), false);
  assert.equal(d.aandacht.some(x => x.code === 'ontvangst'), false);
});
test('totalen lopen over alle pagina\'s en volgen filters; valuta blijven gescheiden', () => {
  const f = basis();
  for (let i = 2; i <= 30; i++) {
    f.w.projecten['p' + i] = { ...f.p, id: 'p' + i, praktijkRef: 'k' + i, naam: 'Order ' + i };
    f.w.kansen['k' + i] = { praktijk: { ...f.x, valuta: i === 30 ? 'JPY' : 'EUR', decimalen: i === 30 ? 0 : 2 } };
  }
  const d = f.beeld(); assert.equal(d.opdrachten.length, 25); assert.equal(d.pagina.totaal, 30);
  assert.equal(d.totalen.find(t => t.valuta === 'EUR').afgesproken.bedragMinor, 29 * 12000);
  assert.equal(d.totalen.find(t => t.valuta === 'JPY').afgesproken.bedragMinor, 12000);
  assert.equal(f.beeld({ offset: 25 }).opdrachten.length, 5);
  assert.equal(f.beeld({ zoek: 'workshop' }).pagina.totaal, 1);
  assert.equal(f.beeld({ stand: 'voorstel' }).pagina.totaal, 0);
  assert.equal(f.beeld({ offset: -1 }).status, 400);
  assert.equal(f.beeld({ stand: 'onzin' }).status, 400);
});
test('taakafhankelijkheid en lokale datum bepalen aandacht; annulering telt niet mee', () => {
  const f = basis(); f.w.praktijkProfiel = { tijdzone: 'Pacific/Honolulu' };
  const ts = [taak({ deadline: '2026-12-11', wachtOp: ['ontbreekt'] }), taak({ id: 't2', geannuleerd: true, deadline: '2020-01-01' })];
  const r = werk.lees(f.w, f.p, ts, '2026-12-12', 51);
  assert.equal(r.taken.teLaat, 1); assert.equal(r.taken.geblokkeerd, 1); assert.equal(r.praktijkOffset, 50);
  assert.equal(r.signalen[0].code, 'afhankelijkheid');
  f.w.taken = { t1: ts[0] }; f.x.stand = 'afgerond';
  assert.equal(f.beeld().opdrachten[0].signalen.some(x => x.code === 'deadline'), false);
});
test('scenario rekent arbeid en inkoop op expliciete aannames, schrijft niets en weigert een verouderde bron', () => {
  const f = basis(); f.w.taken = { t1: taak() };
  const p = f.beeld().opdrachten[0], voor = JSON.stringify(f.w);
  const b = { bronVersie: p.bronVersie, prijsMinor: 15000, minuten: 90, uurtariefMinor: 4000, overigeKostenMinor: 1000, inkoopWijzigingBp: 1000 };
  const r = scenario(p, b); assert.equal(r.ok, true);
  assert.deepEqual(r.uitkomst, { inkoopMinor: 2200, arbeidMinor: 6000, totaleKostenMinor: 9200, ruimteMinor: 5800, verschilMetBasisMinor: -4200 });
  assert.equal(JSON.stringify(f.w), voor);
  f.w.taken.t1.externeAfspraak.bedragMinor = 3000;
  assert.equal(scenario(f.beeld().opdrachten[0], b).status, 409);
  for (const [k, v] of [['prijsMinor', -1], ['minuten', .5], ['inkoopWijzigingBp', 10001], ['uurtariefMinor', Infinity]])
    assert.equal(scenario(p, { ...b, [k]: v }).status, 400);
});
test('een dienst zonder kostenbron vraagt een expliciete aanname, ook wanneer die nul is', () => {
  const f = basis(), p = f.beeld().opdrachten[0];
  const b = { bronVersie: p.bronVersie, prijsMinor: 12000, minuten: 120, uurtariefMinor: 3000, overigeKostenMinor: 0, inkoopWijzigingBp: 0 };
  assert.equal(scenario(p, b).status, 409);
  const r = scenario(p, { ...b, inkoopBasisMinor: 0 });
  assert.equal(r.uitkomst.ruimteMinor, 6000); assert.equal(r.aannames.inkoopBron, 'eigen aanname');
  assert.equal(f.beeld().opdrachten[0].geld.bekendeKostenMinor, null, 'de aanname vult geen ontbrekende bron op');
});
test('prioritering is een verklaarde keuze: datum of belemmering, zonder universele score', () => {
  const f = basis(); f.x.datum = '2026-12-20';
  f.w.projecten.p2 = { id: 'p2', naam: 'Later werk', praktijkRef: 'k2' };
  f.w.kansen.k2 = { praktijk: { ...f.x, datum: '2027-01-01' } };
  f.w.taken = { t2: { id: 't2', projectId: 'p2', kolom: 'te doen', wachtOp: ['ontbreekt'] } };
  assert.equal(f.beeld().aandacht[0].projectId, 'p2');
  assert.equal(f.beeld({ volgorde: 'datum' }).aandacht[0].projectId, 'p1');
  assert.equal(f.beeld({ volgorde: 'verborgen-score' }).status, 400);
});
test('EUR-uitgaven verbinden niet met een opdracht in JPY of zonder vereiste rechten', () => {
  const f = basis(), ref = require('../server/bedrijf/uitgave-project');
  const b = { projectId: f.p.id, idem: crypto.randomUUID() };
  f.x.valuta = 'JPY'; f.x.decimalen = 0;
  assert.equal(ref(f.g, b, 1000).status, 409);
  f.g.rechten = ['geld']; assert.equal(ref(f.g, b, 1000).status, 403);
});
test('een bronknop opent de actuele bronpagina, ook nadat nieuwe opdrachten ervoor zijn gekomen', () => {
  const f = basis(), V = require('../server/bedrijf/praktijk-vorm');
  for (let i = 2; i <= 65; i++) {
    f.w.projecten['p' + i] = { ...f.p, id: 'p' + i, praktijkRef: 'k' + i };
    f.w.kansen['k' + i] = { praktijk: { ...f.x } };
  }
  const d = V.beeld(f.w, { projectId: 'p1', offset: 0 });
  assert.equal(d.pagina.offset, 50); assert.ok(d.werk.some(x => x.id === 'p1'));
  assert.equal(V.beeld(f.w, { projectId: 'andere-werkruimte' }).status, 404);
});

test('productieroute herleest bronnen en bindt de gewijzigde bevoegdheid vóór de projectie', async () => {
  const f = basis(), routes = new Map(), volgorde = [];
  const ctx = { app: { post: (pad, fn) => routes.set(pad, fn) }, crypto, praktijkBetalen: f.betalen,
    nu: () => '2026-12-16T12:00:00Z', regelStand: () => ({ mag: true, ontbreekt: [] }),
    db: { async verversVerzoekCollectie() { volgorde.push('bron'); f.g.rechten = ['project', 'klant']; } },
    productieIdentiteit: { productie: true, async laadContext(req, _res, fn) { req.vers = true; volgorde.push('identiteit'); return fn(); } },
    werkPoort(req) { assert.equal(req.vers, true); assert.equal(volgorde.at(-1), 'identiteit'); return f.g; } };
  require('../server/bedrijf/ondernemen')(ctx);
  let body; const res = { set() {}, status() { return this; }, json(b) { body = b; } };
  await routes.get('/api/bedrijf/ondernemen')({ body: {} }, res);
  assert.ok(volgorde.includes('bron')); assert.equal(body.financieel, false);
  assert.equal(body.opdrachten[0].geld, null);
  ctx.db.verversVerzoekCollectie = async () => { throw Error('bron onbereikbaar'); };
  body = undefined;
  await assert.rejects(routes.get('/api/bedrijf/ondernemen')({ body: {} }, res), /bron onbereikbaar/);
  assert.equal(body, undefined, 'een mislukte bronlezing mag geen oud financieel antwoord tonen');
});

test('een bestaande contractloze uitgavebon blijft herhaalbaar zonder contract of inhoud toe te voegen', () => {
  const hash = s => crypto.createHash('sha256').update(s).digest('hex');
  const b = { omschrijving: 'Drukwerk', begunstigde: 'Drukker', bedrag: 12, factuur: 'OUD-1',
    idem: 'bewaarde-uitgavebon-20261216' };
  const oudeInhoud = { omschrijving: b.omschrijving, begunstigde: b.begunstigde, centen: 1200,
    factuur: b.factuur, afdeling: null, land: null, iban: '', projectId: null, leveranciersTaakId: null };
  const u = { id: 'bewaard', herhaal: { sleutel: hash('lid|' + b.idem), vinger: hash(JSON.stringify(oudeInhoud)) } };
  const g = { w: { uitgaven: { bewaard: u } }, l: { id: 'lid' }, rechten: ['geld', 'recht'] };
  const geenNieuweUitgave = () => { throw Error('Een bestaande bon mag geen nieuwe uitgave maken'); };
  const indienen = require('../server/bedrijf/uitgave-indienen')({ crypto,
    schoon: (s, n) => String(s || '').trim().slice(0, n), nu: geenNieuweUitgave,
    rid: geenNieuweUitgave, log: geenNieuweUitgave }, (_w, x) => ({ id: x.id }));
  const voor = JSON.stringify(g.w);
  assert.deepEqual(indienen(g, b), { ok: true, uitgave: { id: 'bewaard' }, herhaald: true });
  for (const anders of [{ bedrag: 13 }, { factuur: 'OUD-2' }, { omschrijving: 'Anders' },
    { contractId: 'C', contractVersie: 'v1' }, { contractVersie: 'v1' }])
    assert.equal(indienen(g, { ...b, ...anders }).status, 409);
  assert.equal(JSON.stringify(g.w), voor, 'compatibiliteit herschrijft de eerdere ontvangst niet');
  assert.throws(() => indienen({ ...g, l: { id: 'ander' } }, b), /Een bestaande bon mag geen nieuwe uitgave maken/,
    'een andere actor bereikt zijn eigen nieuwe aanvraag, nooit de oude ontvangst als herhaald');
  assert.equal(JSON.stringify(g.w), voor, 'de testgrendel weigert de nieuwe aanvraag vóór de eerste mutatie');
  u.contractId = 'C';
  assert.equal(indienen(g, b).status, 409, 'een gekoppelde uitgave gebruikt geen contractloze oude bon');
  delete u.contractId; u.contractBronVersie = 'v1';
  assert.equal(indienen(g, b).status, 409, 'ook alleen een opgeslagen contractversie sluit de oude bon uit');
});
