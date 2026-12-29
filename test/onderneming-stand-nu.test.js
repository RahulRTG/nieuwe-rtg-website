/* De stand van de zaak NU: omzet naast dezelfde dagen van vorige maand, en de ploeg van
   vandaag. Beide mogen alleen iets beweren waar een bron voor is. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { omzetmaand: reken, maakOmzetVan } = require('../server/kern/onderneming/omzetmaand');
const { bonErbij, volledigSinds, HOUDT } = require('../server/kern/kassa/bonlade');
const maakPloeg = require('../server/kern/onderneming/ploeg');

const Z = { code: 'Z', type: 'restaurant' };
const b = (at, price, paid = true) => ({ supplierCode: 'Z', at, price, paid });
const omzetmaand = (boekingen, nu) => reken(Z, { boekingen }, nu);

test('vorige maand telt tot hetzelfde moment, niet tot haar laatste dag', () => {
  const rijen = [b('2026-12-03T10:00:00Z', 300), b('2026-11-10T10:00:00Z', 200), b('2026-11-15T11:00:00Z', 50),
    b('2026-11-15T13:00:00Z', 900), b('2026-11-28T10:00:00Z', 900), b('2026-12-04T10:00:00Z', 999, false),
    Object.assign(b('2026-12-05T10:00:00Z', 400), { refunded: true })];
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

test('elke weg waarlangs geld binnenkomt telt, en elke verkoop een keer', () => {
  const at = '2026-12-03T10:00:00Z', nu = Date.parse('2026-12-15T12:00:00Z');
  const orders = [{ supplierCode: 'Z', paid: true, paidAt: at, items: [{ name: 'Sushi', price: 10, qty: 2 }] },
    { supplierCode: 'ANDER', paid: true, paidAt: at, items: [{ name: 'Sushi', price: 999 }] }];
  const bon = (total, o) => Object.assign({ total, method: 'pin', items: null, at }, o);
  const kassabonnen = [bon(7), bon(20, { method: 'rtg' }), bon(20, { omzetElders: 'bestellingen' }), bon(30, { method: 'kamer' }), bon(5, { desc: 'Deurverkoop' })];
  const boekingen = [b(at, 100), Object.assign(b(at, 5), { deur: true }), Object.assign(b(at, 50), { status: 'geweigerd' })];
  const ritten = [{ supplierCode: 'Z', paid: true, paidAt: at, quote: 40 }];
  assert.equal(reken(Z, { orders, kassabonnen, boekingen, ritten }, nu).waarde, 20 + 7 + 5 + 100 + 40);
});

test('een terugstorting gaat af van de maand waarin zij gebeurde', () => {
  const orders = [{ supplierCode: 'Z', paid: true, paidAt: '2026-11-03T10:00:00Z', refunded: true, refundedAt: '2026-12-04T10:00:00Z', items: [{ price: 60 }] },
    { supplierCode: 'Z', paid: true, paidAt: '2026-12-05T10:00:00Z', items: [{ price: 100 }] }];
  const r = reken(Z, { orders }, Date.parse('2026-12-15T12:00:00Z'));
  assert.equal(r.waarde, 40);
  assert.equal(r.vorige.waarde, 60, 'de afgesloten maand verandert niet');
});

test('gaan de bronnen niet ver genoeg terug, dan geen vergelijking', () => {
  const nu = Date.parse('2026-12-15T12:00:00Z'), rijen = { boekingen: [b('2026-12-03T10:00:00Z', 70), b('2026-11-10T10:00:00Z', 5)] };
  assert.equal(reken(Z, rijen, nu, '2026-10-01T00:00:00Z').vorige.waarde, 5);
  assert.deepEqual(reken(Z, rijen, nu, '2026-11-05T00:00:00Z'), { waarde: 70, vorige: null });
  assert.match(reken(Z, rijen, nu, '2026-12-02T00:00:00Z').let, /kan hoger zijn/);
});

test('de bonlade houdt een drukke maand vast en verliest nooit een open rekening', () => {
  const nu = Date.now(), bon = (i, o) => Object.assign({ total: 1, method: 'pin', items: null, at: new Date(nu - 1000 * i).toISOString() }, o);
  let lade = Array.from({ length: 900 }, (_, i) => bon(i + 1));
  const omzetVan = l => maakOmzetVan({ db: { data: { posSales: { Z: l } } }, ordersVanZaak: () => [], boekingenVanZaak: () => [] })(Z, nu);
  lade = bonErbij(lade, bon(0));
  assert.equal(lade.length, 901);
  assert.match(omzetVan(lade).let, /niet allemaal bewaard/, 'een lade die ooit op 300 is afgekapt, bewijst geen hele maand');
  assert.equal(omzetVan(lade.slice(0, 299)).let, undefined);
  const vol = Array.from({ length: HOUDT }, (_, i) => bon(i + 1));
  vol[HOUDT - 1] = bon(HOUDT, { method: 'kamer' });
  const na = bonErbij(vol, bon(0));
  assert.equal(na.length, HOUDT + 1, 'de open kamerrekening blijft');
  assert.equal(bonErbij(na.map(x => Object.assign({}, x, { settled: true })), bon(0)).length, HOUDT);
  assert.equal(volledigSinds(na), na[HOUDT - 1].at);
});

const NU = Date.parse('2026-12-15T12:00:00Z'), DAG = '2026-12-15';
const AVOND = 'Avond 15:00-23:00';
function ploegVan({ rooster, afwezig = () => null, team = [{ id: 1 }, { id: 2 }, { id: 3 }], zaak = true }) {
  const s = { code: 'Z', roosterVast: rooster };
  return maakPloeg({ zaakVan: () => (zaak ? s : null), staffLijst: () => team, afwezigOp: afwezig }).ploeg({}, NU);
}

test('zonder vastgesteld rooster noemt hij geen bezetting, maar zegt hij waarom', () => {
  for (const rooster of [undefined, { '2026-12-14': { 1: AVOND } }]) {
    const p = ploegVan({ rooster });
    assert.equal(p.gemeten, false);
    assert.equal(p.ingepland, undefined);
    assert.match(p.reden, /geen rooster vastgesteld/);
  }
});

test('ingepland en uitgevallen worden echt geteld', () => {
  const p = ploegVan({ rooster: { [DAG]: { 1: AVOND, 2: 'Ochtend 07:00-15:00', 3: 'Vrij', 99: AVOND } },
    afwezig: (code, id, datum) => (code === 'Z' && datum === DAG && id !== 1 ? { inzetbaarheid: 'niet', wat: 'afwezig' } : null) });
  assert.deepEqual(p, { gemeten: true, datum: DAG, team: 3, ingepland: 2, open: 1 },
    'wie vrij is en wie niet meer in het team zit, is geen open dienst');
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
