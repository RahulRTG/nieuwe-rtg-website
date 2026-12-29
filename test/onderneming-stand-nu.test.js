/* De stand van de zaak NU: omzet naast dezelfde dagen van vorige maand, en de ploeg van
   vandaag. Beide mogen alleen iets beweren waar een bron voor is. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { omzetmaand } = require('../server/kern/onderneming/omzetmaand');
const maakPloeg = require('../server/kern/onderneming/ploeg');

const b = (at, price, paid = true) => ({ at, price, paid });

test('vorige maand telt tot hetzelfde moment, niet tot haar laatste dag', () => {
  const rijen = [b('2026-12-03T10:00:00Z', 300), b('2026-11-10T10:00:00Z', 200), b('2026-11-15T11:00:00Z', 50),
    b('2026-11-15T13:00:00Z', 900), b('2026-11-28T10:00:00Z', 900), b('2026-12-04T10:00:00Z', 999, false)];
  const r = omzetmaand(rijen, Date.parse('2026-12-15T12:00:00Z'));
  assert.deepEqual(r, { waarde: 300, vorige: { waarde: 250, van: '2026-11-01', tot: '2026-11-15', procent: 20 } });
});

test('op 31 maart telt heel februari mee en geen dag van maart', () => {
  const r = omzetmaand([b('2026-02-28T22:00:00Z', 100), b('2026-03-01T10:00:00Z', 80)], Date.parse('2026-03-31T10:00:00Z'));
  assert.deepEqual(r, { waarde: 80, vorige: { waarde: 100, van: '2026-02-01', tot: '2026-02-28', procent: -20 } });
});

test('zonder verleden geen vergelijking, en na een lege maand geen percentage', () => {
  const nu = Date.parse('2026-01-15T12:00:00Z');
  assert.deepEqual(omzetmaand([b('2026-01-03T10:00:00Z', 70)], nu), { waarde: 70, vorige: null });
  assert.deepEqual(omzetmaand([b('2026-01-03T10:00:00Z', 70), b('2025-10-03T10:00:00Z', 5)], nu).vorige,
    { waarde: 0, van: '2025-12-01', tot: '2025-12-15', procent: null });
});

const NU = Date.parse('2026-12-15T12:00:00Z'), DAG = '2026-12-15';
const AVOND = 'Avond 15:00-23:00';
function ploegVan({ rooster, klok = [], afwezig = () => null, team = [{ id: 1 }, { id: 2 }, { id: 3 }], zaak = true }) {
  const s = { code: 'Z', roosterVast: rooster };
  return maakPloeg({ db: { data: { klok: { Z: klok } } }, zaakVan: () => (zaak ? s : null), staffLijst: () => team, afwezigOp: afwezig }).ploeg({}, NU);
}

test('zonder vastgesteld rooster noemt hij geen bezetting, maar zegt hij waarom', () => {
  for (const rooster of [undefined, { '2026-12-14': { 1: AVOND } }]) {
    const p = ploegVan({ rooster });
    assert.equal(p.gemeten, false);
    assert.equal(p.ingepland, undefined);
    assert.match(p.reden, /geen rooster vastgesteld/);
  }
});

test('ingepland, uitgevallen en nu binnen worden echt geteld', () => {
  const p = ploegVan({ rooster: { [DAG]: { 1: AVOND, 2: 'Ochtend 07:00-15:00', 3: 'Vrij', 99: AVOND } },
    afwezig: (code, id, datum) => (code === 'Z' && datum === DAG && id !== 1 ? { inzetbaarheid: 'niet', wat: 'afwezig' } : null),
    klok: [{ staffId: 1, in: '2026-12-15T08:00:00Z' }, { staffId: 2, in: '2026-12-15T06:00:00Z', out: '2026-12-15T10:00:00Z' },
      { staffId: 3, in: '2026-12-10T08:00:00Z' }] });
  assert.deepEqual(p, { gemeten: true, datum: DAG, team: 3, binnen: 1, ingepland: 2, open: 1 },
    'wie vrij is en wie niet meer in het team zit, is geen open dienst; een vergeten uitklok is niet "binnen"');
});

test('een onleesbaar verzuimregister is geen nul open diensten', () => {
  const p = ploegVan({ rooster: { [DAG]: { 1: AVOND } }, afwezig: () => { throw new Error('dicht'); } });
  assert.equal(p.ingepland, 1);
  assert.equal(p.open, null);
});

test('zonder zaak of zonder team is er geen ploeg', () => {
  assert.equal(ploegVan({ zaak: false }), null);
  assert.equal(ploegVan({ team: [] }), null);
});
