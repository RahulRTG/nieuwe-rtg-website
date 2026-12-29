'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { saldoOpDatum } = require('../server/kern/facturatie/saldo-op-datum');
const factuur = extra => ({ id: 'F1', datum: '2026-01-01', totaal: 100, betaald: false, verkoper: { code: 'S1' }, ...extra });
const ontvangst = extra => ({ id: 'o1', soort: 'ontvangst', bedragMinor: 4000, datum: '2026-01-10', at: '2026-01-12T12:00:00Z', ...extra });
const bekend = (f, dag, n) => assert.deepEqual(saldoOpDatum(f, dag), { bekend: true, saldoMinor: n });
const onbekend = (f, ...dagen) => assert.deepEqual(saldoOpDatum(f, dagen.length ? dagen[0] : '2026-01-31'), { bekend: false, saldoMinor: null });

test('lege historie bewaart open bedrag; een oude betaalnotitie vraagt een echte datum', () => {
  bekend(factuur(), '2026-01-31', 10000);
  bekend(factuur({ afwikkelingen: [] }), '2026-01-31', 10000);
  for (const betaald of [true, undefined]) onbekend(factuur({ betaald }));
  const f = factuur({ betaald: true, betaaldAt: '2026-02-01T00:00:00Z' });
  bekend(f, '2026-01-31', 10000);
  bekend(f, '2026-02-01', 0);
});

test('ontbrekende, genormaliseerde en ongeldige tijdstippen leveren geen historische zekerheid', () => {
  for (const at of [undefined, null, false, 0, 1790000000000, '', '2026-01-10', '2026-01-10rommel',
    '2026-02-30T12:00:00Z', '2026-01-10T24:00:00Z', '2026-01-10T00:00:00', '2026-01-10T12:60:00Z']) {
    onbekend(factuur({ betaald: true, betaaldAt: at }));
    onbekend(factuur({ afwikkelingBasis: { ontvangenMinor: 10000, at } }));
    onbekend(factuur({ afwikkelingen: [ontvangst({ datum: undefined, at })] }));
  }
  onbekend(factuur({ betaald: true, betaaldAt: '2025-12-31T22:59:59Z' }));
  onbekend(factuur({ afwikkelingen: [ontvangst({ datum: '2026-02-30' })] }));
  onbekend(factuur({ afwikkelingen: [ontvangst({ datum: null })] }));
});

test('factuurdatum, peildag, valuta, bedragen en historievorm worden niet stilzwijgend aangevuld', () => {
  for (const datum of [null, undefined, '2026-02-30', '2026-1-01', '2026-01-01T00:00:00Z']) onbekend(factuur({ datum }));
  for (const dag of [null, undefined, '2026-02-30', '2025-12-31']) onbekend(factuur(), dag);
  for (const totaal of [undefined, null, NaN, Infinity, '100', -1, 0.001, Number.MAX_SAFE_INTEGER]) onbekend(factuur({ totaal }));
  for (const afwikkelingen of [null, {}, false]) onbekend(factuur({ afwikkelingen }));
  onbekend(factuur({ valuta: 'USD' }));
  onbekend(factuur({ documentSoort: 'creditnota' }));
  bekend(factuur({ totaal: 0.29 }), '2026-01-31', 29);
});

test('ontvangst, credit, terugbetaling en latere herstelopgaven blijven per dag te volgen', () => {
  const f = factuur({ afwikkelingen: [
    ontvangst({ bedragMinor: 10000 }),
    { id: 'c1', soort: 'creditnota', bedragMinor: 2500, at: '2026-01-31T22:59:59.999Z' },
    { id: 't1', soort: 'terugbetaling', bedragMinor: 2500, datum: '2026-02-01', at: '2026-02-01T10:00:00Z' },
    { id: 'h1', soort: 'terugbetaling-herstel', correctieVan: 't1', bedragMinor: 2500, at: '2026-02-02T10:00:00Z' },
    { id: 'h2', soort: 'herstel', correctieVan: 'o1', bedragMinor: 10000, at: '2026-02-03T10:00:00Z' }
  ] });
  const voor = structuredClone(f);
  for (const [dag, bedrag] of [['2026-01-09', 10000], ['2026-01-10', 0], ['2026-01-30', 0],
    ['2026-01-31', -2500], ['2026-02-01', 0], ['2026-02-02', -2500], ['2026-02-03', 7500]]) bekend(f, dag, bedrag);
  assert.deepEqual(f, voor, 'historische lezingen wijzigen geen factuur of betaalopgave');
});

test('huidige opgaven mogen een oudere ontvangstdatum noemen; een herstel wordt niet teruggedateerd', () => {
  const f = factuur({ afwikkelingen: [ontvangst({ datum: '2026-01-31', at: '2026-02-02T10:00:00Z' }),
    { id: 'h1', soort: 'herstel', correctieVan: 'o1', bedragMinor: 4000, at: '2026-02-03T10:00:00Z' }] });
  bekend(f, '2026-01-31', 6000);
  bekend(f, '2026-02-02', 6000);
  bekend(f, '2026-02-03', 10000);
  onbekend({ ...f, afwikkelingen: [f.afwikkelingen[0], { ...f.afwikkelingen[1], datum: '2026-01-31' }] });
});

test('de dag is die van het huis, net als de factuurdatum; een bestaande beginstand telt eenmaal', () => {
  const f = factuur({ betaald: true, afwikkelingBasis: { ontvangenMinor: 10000, at: '2026-02-01T00:30:00+01:00' },
    afwikkelingen: [{ id: 'c1', soort: 'creditnota', bedragMinor: 2500, at: '2026-01-31T23:30:00-01:00' }] });
  bekend(f, '2026-01-31', 10000);   // half een 's nachts in Nederland is al 1 februari, ook als UTC nog januari zegt
  bekend(f, '2026-02-01', -2500);
  for (const basis of [null, {}, { ontvangenMinor: -1 }, { ontvangenMinor: '10000' }]) onbekend(factuur({ afwikkelingBasis: basis }));
  // een bon van 00:30 Nederlandse tijd, meteen betaald: UTC noemt de dag ervoor en vond hem dus onbekend
  bekend(factuur({ datum: '2026-07-10', betaald: true, betaaldAt: '2026-07-09T22:30:00Z' }), '2026-07-10', 0);
});

test('beschadigde of onbekende geldhistorie blijft onbekend, ook na de gevraagde periode', () => {
  const fout = extra => onbekend(factuur({ afwikkelingen: [ontvangst({ datum: '2026-02-01', ...extra })] }));
  for (const bedragMinor of [null, undefined, '4000', 0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) fout({ bedragMinor });
  for (const soort of ['nieuw-geldtype', 'toString', '__proto__']) fout({ soort });
  for (const id of [null, undefined, '']) fout({ id });
  onbekend(factuur({ afwikkelingen: [null] }));
  onbekend(factuur({ afwikkelingen: [ontvangst(), ontvangst()] }));
  onbekend(factuur({ afwikkelingen: [ontvangst({ datum: '2025-12-31' })] }));
});

test('herstel vereist de juiste eerdere opgave, hetzelfde bedrag en een eigen latere datum', () => {
  const h = { id: 'h1', soort: 'herstel', correctieVan: 'o1', bedragMinor: 4000, at: '2026-01-15T12:00:00Z' };
  for (const extra of [{ correctieVan: 'ander' }, { bedragMinor: 3999 }, { soort: 'terugbetaling-herstel' },
    { at: '2026-01-09T12:00:00Z' }, { at: null }]) onbekend(factuur({ afwikkelingen: [ontvangst(), { ...h, ...extra }] }));
  onbekend(factuur({ afwikkelingen: [h, ontvangst()] }));
  onbekend(factuur({ afwikkelingen: [ontvangst(), h, { ...h, id: 'h2' }] }));
});

test('betwisting verandert de vordering niet en onveilige rekenuitkomsten worden geweigerd', () => {
  const f = factuur({ afwikkelingen: [ontvangst(), { id: 'b1', soort: 'betwisting', bedragMinor: 3000, reden: 'Nog niet geleverd' }] });
  bekend(f, '2026-01-31', 6000);
  onbekend(factuur({ afwikkelingen: [ontvangst({ soort: 'terugbetaling', bedragMinor: Number.MAX_SAFE_INTEGER })] }));
  for (const r of f.afwikkelingen) Object.freeze(r);
  Object.freeze(f.afwikkelingen); Object.freeze(f);
  bekend(f, '2026-01-31', 6000);
});
