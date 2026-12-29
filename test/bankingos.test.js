/* BankingOS, het rekenwerk en de regels (BANKINGOS.md). De drie rekenvoorbeelden uit de
   opdracht van de eigenaar staan er letterlijk in, met 15% als voorbeeldpercentage. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../server/kern/bankingos/rekenen'), L = require('../server/kern/bankingos/lijstafstemming');
const V = require('../server/kern/bankingos/voorwaarden');
const besluiten = require('../server/kern/bankingos/besluiten');
const M = 100000000; // een miljoen euro in centen

const VOORWAARDEN = { naam: 'Proef', scope: 'Afstemming betalingen', modules: ['afstemming', 'kostenanalyse'], rechtsgebied: 'Nederland', bps: 1500,
  van: '2026-01', tot: '2027-12', facturatie: 'maand', verificatie: 'interne controle', correctie: 'cumulatief', geschillen: 'overleg', beeindiging: 'per maand', exit: 'volledige uitvoer',
  koper: { naam: 'Synthetische Bank NV', adres: 'Proefweg 1', plaats: 'Utrecht', land: 'NL', btwNummer: 'NL000000000B00' } };

function opstelling(extra = {}) {
  let n = 0, maand = '2027-06';
  const k = besluiten({ rid: () => 'id' + (++n), nu: () => '2027-06-15T10:00:00.000Z', maandNu: () => maand });
  const o = { id: 'o1', werkruimte: 'BANK', voorwaarden: V.lees({ ...VOORWAARDEN, ...extra }).voorwaarden, versie: 1, aanvaard: null, geweigerd: null, einde: null, projecten: {}, journaal: [] };
  o.aangeboden = { door: 'rtg:x', at: 'x', hash: V.hash(o) };
  const w = { bankingos: { o1: o } };
  const doe = (soort, wie, b = {}) => k.doe[soort](w, 'lid:' + wie, { overeenkomstId: 'o1', versie: o.versie, ...b });
  const goed = (...a) => { const r = doe(...a); assert.ok(r.ok, a[0] + ': ' + r.error); return r; };
  const nul = (centen, x = {}) => ({ van: '2025-01', tot: '2025-12', volume: 1200, volumeEenheid: 'betalingen', methodiek: 'kosten per maand',
    posten: [{ id: 'licentie', naam: 'Licentie', centen, variabelBps: 0, kostenbron: 'kp1/pakket', bron: 'jaarrekening' }],
    kwaliteit: [{ id: 'fout', naam: 'Foutpercentage', richting: 'max', grens: 2 }], ...x });
  const project = (naam = 'P', x = {}) => goed('project', 'a', { naam, onderdeel: 'Operatie', van: '2026-01', tot: '2027-12', besparing: 'terugkerend', volumeBron: 'opgave', ...x }).projectId;
  const meting = (van, tot, centen, x = {}) => ({ van, tot, volume: 1200, werkelijk: [{ post: 'licentie', centen, bron: 'grootboek ' + van }], aftrek: [], kwaliteit: { fout: 1 }, ...x });
  function klaar(projectId, m, x = {}) {
    const p = goed('periode', 'a', { projectId, meting: m, ...x }), ref = { projectId, periodeId: p.periodeId };
    goed('controle', 'b', { ...ref, akkoord: true, reden: 'stukken bekeken' });
    goed('besluit', 'c', { ...ref, akkoord: true });
    return ref;
  }
  const start = (centen, x, p) => { const id = project('P', p); goed('nulmeting', 'a', { projectId: id, nulmeting: nul(centen, x) });
    goed('nulmeting-besluit', 'b', { projectId: id, nulmeting: 1, akkoord: true }); return id; };
  return { w, o, doe, goed, nul, project, meting, klaar, start, zetMaand: m => { maand = m; } };
}
const teken = s => s.goed('aanvaard', 'c', { hash: V.hash(s.o), akkoord: true });

test('rekenvoorbeeld 1: 100 miljoen wordt 90, met aftrek blijft 8 miljoen over en RTG krijgt 1,2', () => {
  const s = opstelling(); teken(s); const id = s.start(100 * M);
  s.klaar(id, s.meting('2026-01', '2026-12', 90 * M, { aftrek: [
    { soort: 'migratie', centen: 1 * M, omschrijving: 'Overzetten', bron: 'F1' }, { soort: 'infrastructuur', centen: M / 2, omschrijving: 'Extra servers', bron: 'F2' },
    { soort: 'niet-toerekenbaar', centen: M / 2, omschrijving: 'Ander project', bron: 'nota 3' }] }));
  const r = R.stand(s.o, 0);
  assert.equal(r.nettoGoedgekeurdCenten, 8 * M); assert.equal(r.verschilCenten, 1.2 * M);
  assert.equal(R.stand(s.o, 1.2 * M).voordeelBankCenten, 6.8 * M); assert.equal(R.stand(s.o, 1.2 * M).verschilCenten, 0);
});
test('rekenvoorbeeld 2: duurder uit is geen vergoeding', () => {
  const s = opstelling(); teken(s); const id = s.start(10 * M);
  s.klaar(id, s.meting('2026-01', '2026-12', 10.5 * M));
  const r = R.stand(s.o, 0); assert.equal(r.nettoGoedgekeurdCenten, -M / 2); assert.equal(r.verschilCenten, 0);
});
test('rekenvoorbeeld 3: een latere min wordt teruggegeven, tot 60 duizend euro', () => {
  const s = opstelling(); teken(s); const id = s.start(24 * M);
  s.klaar(id, s.meting('2026-01', '2026-06', 11 * M)); assert.equal(R.stand(s.o, 0).verschilCenten, 15000000);
  s.klaar(id, s.meting('2026-07', '2026-12', 12.4 * M));
  assert.equal(R.stand(s.o, 15000000).verschilCenten, -6000000);
});
test('een kleine plus wist een opgebouwd verlies niet uit', () => {
  const s = opstelling(); teken(s); const id = s.start(12 * M);
  s.klaar(id, s.meting('2026-01', '2026-01', 5 * M)); s.klaar(id, s.meting('2026-02', '2026-02', M / 2));
  const r = R.stand(s.o, 0); assert.equal(r.nettoGoedgekeurdCenten, -3.5 * M); assert.equal(r.verschilCenten, 0);
});
test('normalisatie: alleen het variabele deel volgt het volume, en even hard omhoog als omlaag', () => {
  const nul = { van: '2025-01', tot: '2025-12', volume: 1000 }, p = v => ({ van: '2026-01', tot: '2026-12', volume: v, indexen: { loon: { bps: 500 } } });
  assert.equal(R.normkosten({ centen: 100000, variabelBps: 0 }, nul, p(2000)), 100000);
  assert.equal(R.normkosten({ centen: 100000, variabelBps: 10000 }, nul, p(2000)), 200000);
  assert.equal(R.normkosten({ centen: 100000, variabelBps: 4000 }, nul, p(2000)) - 100000, 100000 - R.normkosten({ centen: 100000, variabelBps: 4000 }, nul, p(0)));
  assert.equal(R.normkosten({ centen: 100000, variabelBps: 0, index: 'loon' }, nul, p(1000)), 105000);
  assert.equal(R.normkosten({ centen: 120000, variabelBps: 0 }, nul, { ...p(0), tot: '2026-03' }), 30000);
});
test('afronding loopt nooit op ten gunste van RTG', () => {
  const v = { bps: 1500, maxVergoedingCenten: null }; let gefactureerd = 0, netto = 0;
  for (let i = 0; i < 1000; i++) { netto += 7; gefactureerd += R.recht(netto, v) - gefactureerd; assert.ok(gefactureerd <= netto * 0.15); }
  assert.equal(R.recht(10 * M, { bps: 1500, maxVergoedingCenten: 500 }), 500);
});
test('zonder overeenkomst, percentage of goedgekeurde nulmeting ontstaat er niets', () => {
  const s = opstelling();
  assert.equal(s.doe('project', 'a', { naam: 'P' }).status, 409);
  assert.equal(s.doe('aanvaard', 'c', { hash: 'anders', akkoord: true }).status, 409);
  teken(s); const id = s.project();
  assert.equal(s.doe('periode', 'a', { projectId: id, meting: s.meting('2026-01', '2026-01', 1) }).status, 409);
  s.goed('nulmeting', 'a', { projectId: id, nulmeting: s.nul(M) });
  assert.equal(s.doe('nulmeting-besluit', 'a', { projectId: id, nulmeting: 1, akkoord: true }).status, 409, 'de indiener keurt niet goed');
  assert.match(V.lees({ ...VOORWAARDEN, bps: undefined }).error, /percentage/);
  assert.match(V.lees({ ...VOORWAARDEN, licentieCenten: 100 }).error, /geen vergoeding/);
  const t = opstelling(); teken(t); t.o.voorwaarden.bps = 3000;
  assert.equal(V.getekend(t.o), false, 'een later gewijzigd percentage breekt de handtekening');
});
test('drie verschillende mensen, en zonder bewijsstuk geen goedkeuring', () => {
  const s = opstelling(); teken(s); const id = s.start(12 * M);
  const m = s.meting('2026-01', '2026-01', M / 2, { werkelijk: [{ post: 'licentie', centen: M / 2 }] });
  const p = s.goed('periode', 'a', { projectId: id, meting: m }), ref = { projectId: id, periodeId: p.periodeId };
  assert.equal(p.ontbreekt.length, 1);
  assert.equal(s.doe('controle', 'b', { ...ref, akkoord: true, reden: 'gezien' }).status, 409);
  s.goed('periode', 'a', { ...ref, meting: s.meting('2026-01', '2026-01', M / 2), reden: 'stuk toegevoegd' });
  assert.equal(s.doe('controle', 'a', { ...ref, akkoord: true, reden: 'x' }).status, 409);
  assert.equal(s.doe('besluit', 'c', { ...ref, akkoord: true }).status, 409, 'eerst controle');
  s.goed('controle', 'b', { ...ref, akkoord: true, reden: 'gezien' });
  for (const wie of ['a', 'b']) assert.equal(s.doe('besluit', wie, { ...ref, akkoord: true }).status, 409);
  assert.equal(s.doe('besluit', 'c', { ...ref, akkoord: true, centen: M }).status, 409, 'niet boven de meting');
  assert.equal(s.doe('besluit', 'c', { ...ref, akkoord: true, centen: 1000 }).status, 400, 'lager vraagt een reden');
  assert.equal(R.stand(s.o, 0).verschilCenten, 0, 'niet goedgekeurd is niet verschuldigd');
  s.goed('besluit', 'c', { ...ref, akkoord: true, centen: 1000, reden: 'rest nog onduidelijk' });
  assert.equal(R.stand(s.o, 0).verschilCenten, 150);
});
test('dubbel tellen kan niet: stuk, kostenbron, maand en eenmalige besparing', () => {
  const s = opstelling(); teken(s); const id = s.start(12 * M);
  const m = s.meting('2026-01', '2026-01', M / 2);
  assert.equal(s.doe('periode', 'a', { projectId: id, meting: { ...m, aftrek: [{ soort: 'migratie', centen: 1, omschrijving: 'x', bron: 'Grootboek 2026-01' }] } }).status, 409);
  const twee = s.project('Q'); assert.match(s.doe('nulmeting', 'a', { projectId: twee, nulmeting: s.nul(M) }).error, /hoort al bij project/);
  assert.equal(s.doe('periode', 'a', { projectId: id, meting: s.meting('2026-02', '2026-02', 1) }).status, 409, 'een maand overslaan');
  assert.equal(s.doe('periode', 'a', { projectId: id, meting: s.meting('2026-01', '2026-01', 1, { werkelijk: [] }) }).status, 400);
  const e = opstelling(); teken(e); const een = e.start(12 * M, {}, { besparing: 'eenmalig' });
  e.klaar(een, e.meting('2026-01', '2026-01', 1)); assert.match(e.doe('periode', 'a', { projectId: een, meting: e.meting('2026-02', '2026-02', 1) }).error, /één keer/);
});
test('gebroken kwaliteit levert niets op, een geschil houdt alleen het betwiste deel tegen', () => {
  const s = opstelling(); teken(s); const id = s.start(12 * M);
  s.klaar(id, s.meting('2026-01', '2026-01', 0, { kwaliteit: { fout: 9 } })); assert.equal(R.stand(s.o, 0).verschilCenten, 0);
  const ref = s.klaar(id, s.meting('2026-02', '2026-02', 0)); assert.equal(R.stand(s.o, 0).verschilCenten, 0.15 * M);
  s.goed('betwist', 'a', { ...ref, centen: 0.4 * M, reden: 'onderhoud uitgesteld' });
  assert.equal(R.stand(s.o, 0).verschilCenten, 0.09 * M); assert.equal(R.stand(s.o, 0.15 * M).verschilCenten, 0, 'lopend geschil crediteert nog niet');
  assert.equal(s.doe('geschil-besluit', 'a', { ...ref, centen: 0, reden: 'x' }).status, 409);
  s.goed('geschil-besluit', 'c', { ...ref, centen: 0, reden: 'terecht' }); assert.equal(R.stand(s.o, 0.15 * M).verschilCenten, -0.15 * M);
});
test('een achtergebleven project houdt de factuur tegen, een open min telt meteen mee', () => {
  const s = opstelling(); teken(s); const a = s.start(12 * M);
  s.klaar(a, s.meting('2026-01', '2026-01', 0));
  const b = s.project('Q'); s.goed('nulmeting', 'a', { projectId: b, nulmeting: s.nul(12 * M, { posten: [{ id: 'licentie', naam: 'L', centen: 12 * M, variabelBps: 0, kostenbron: 'kp2', bron: 'j' }] }) });
  s.goed('nulmeting-besluit', 'b', { projectId: b, nulmeting: 1, akkoord: true });
  assert.equal(R.stand(s.o, 0).verschilCenten, 0);
  s.goed('periode', 'a', { projectId: b, meting: s.meting('2026-01', '2026-01', 1.5 * M) });
  assert.equal(R.stand(s.o, 0).verschilCenten, 0.075 * M);
});
test('een correctie, een nieuwe nulmeting en opzeggen laten het verleden staan', () => {
  const s = opstelling(); teken(s); const id = s.start(12 * M), ref = s.klaar(id, s.meting('2026-01', '2026-01', 0));
  s.goed('nulmeting', 'a', { projectId: id, nulmeting: s.nul(24 * M, { motivatie: 'hogere kosten gevonden' }) });
  assert.equal(R.stand(s.o, 0).verschilCenten, 0.15 * M, 'een voorstel verandert niets');
  s.goed('nulmeting-besluit', 'b', { projectId: id, nulmeting: 2, akkoord: true });
  s.goed('periode', 'a', { ...ref, meting: s.meting('2026-01', '2026-01', 0.5 * M), reden: 'nagekomen factuur' });
  assert.equal(s.o.projecten[id].perioden[0].meting.uitkomst.nettoCenten, 0.5 * M, 'rekent met de nulmeting van toen');
  assert.equal(R.stand(s.o, 0).verschilCenten, 0.075 * M, 'een lopende verlaging telt meteen');
  assert.equal(R.stand(s.o, 0.15 * M).verschilCenten, 0, 'maar crediteert pas na goedkeuring');
  s.goed('beeindig', 'c', { einde: '2026-01', reden: 'opgezegd' });
  assert.equal(s.doe('periode', 'a', { projectId: id, meting: s.meting('2026-02', '2026-02', 0) }).status, 409);
  assert.equal(R.stand(s.o, 0).nettoGoedgekeurdCenten, M, 'het vastgestelde blijft');
});
test('de afstemming noemt elk verschil bij naam en gokt niet bij een dubbele', () => {
  const r = (ref, centen, x = {}) => ({ ref, centen, valuta: 'EUR', datum: '2026-01-05', ...x });
  const u = L.vergelijk([r('A', 1), r('B', 2), r('C', 3), r('D', 4), r('D', 4), r('E', 5), r('F', 6, { soort: 'terugbetaling' }), r('G', 7, { status: 'open' }), r('H', 8), r('', 9)],
    [r('A', 1), r('B', 3), r('C', 3, { valuta: 'USD' }), r('D', 4), r('X', 5), r('F', 5), r('G', 7, { status: 'klaar' }), r('H', 8, { datum: '2026-02-01' })]);
  assert.equal(u.aantal.gelijk, 1);
  const tel = {}; for (const v of u.verschillen) tel[v.klasse] = (tel[v.klasse] || 0) + 1;
  assert.deepEqual(tel, { AMOUNT_MISMATCH: 1, CURRENCY_MISMATCH: 1, DUPLICATE_TRANSACTION: 3, MISSING_EXTERNAL: 1, REFUND_MISMATCH: 1, STATUS_MISMATCH: 1, SETTLEMENT_MISMATCH: 1, UNVERIFIED_TRANSACTION: 1, MISSING_INTERNAL: 1 });
  assert.equal(L.vergelijk([r('A', 1.5)], []).status, 400);
});
test('het volume uit de afstemming telt pas als elke maand is afgesloten', () => {
  const s = opstelling(); teken(s); const id = s.start(12 * M, {}, { volumeBron: 'afstemming' });
  const m = s.meting('2026-01', '2026-01', 0); assert.match(s.doe('periode', 'a', { projectId: id, meting: m }).error, /niets afgestemd/);
  const rij = (ref, centen) => ({ ref, centen, valuta: 'EUR' });
  const a = s.goed('afstemming', 'a', { projectId: id, maand: '2026-01', bronIntern: 'grootboek', bronExtern: 'afschrift', intern: [rij('A', 1), rij('B', 2)], extern: [rij('A', 1)] });
  assert.match(s.doe('periode', 'a', { projectId: id, meting: m }).error, /staat nog een afstemming open/);
  s.goed('afstemming-besluit', 'b', { projectId: id, afstemmingId: a.afstemmingId, verschilId: 'v1', reden: 'alsnog ontvangen' });
  s.goed('periode', 'a', { projectId: id, meting: { ...m, volume: 999999 } });
  assert.equal(s.o.projecten[id].perioden[0].meting.volume, 2, 'geteld, niet opgegeven');
});
