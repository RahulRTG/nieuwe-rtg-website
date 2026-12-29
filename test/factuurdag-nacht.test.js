/* VANDAAG IS OVERAL DEZELFDE DAG, OOK OM HALF EEN 'S NACHTS.

   Een factuur krijgt de Nederlandse kalenderdag (kern/facturatie/motor.js). Vier plekken legden
   daar "vandaag" in UTC naast. In het uur na middernacht, en in de zomer twee uur lang, was het
   bij hen nog gisteren. Op `main` gemeten in de nacht van 28 december 2026:
     - een verse factuur stond in de kasprognose een week te laat, en telde als "morgen";
     - de verkoper kon een ontvangst of betaalafspraak van vandaag niet boeken ("niet in de
       toekomst");
     - een herinnering uit Werk OS kreeg de dag van gisteren, dus zag de marketingbalie hem niet
       en stuurde een tweede.
   De btw deed hetzelfde. De factuur van 1 oktober 00:30 draagt 1 oktober en hoort bij het
   vierde kwartaal, maar het maandbeeld van de zaak telde de bon in september, en de aangifte, de
   controle vooraf, de herinnering en de belastingdienst zaten nog een kwartaal terug.
   Overdag is er niets te zien, en daarom staat hier elk moment vast.
   Draai los: node --test test/factuurdag-nacht.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { herinnering: herinneringNu } = require('../server/kern/marketing/nogwaar');
const ouderdom = require('../server/kern/onderneming/ouderdom');

/* [het moment, de dag in Nederland, de dag erna]; in alle drie is het in UTC nog een dag eerder. */
const NACHT = [
  ['2026-12-27T23:30:00.000Z', '2026-12-28', '2026-12-29'],
  ['2026-07-14T22:30:00.000Z', '2026-07-15', '2026-07-16'],
  ['2026-12-31T23:00:00.000Z', '2027-01-01', '2027-01-02']
];
const verkoper = { code: 'ZAAK', naam: 'Zaak' }, wie = { factuurId: 'f1', verkoperCode: 'ZAAK', actor: 'u1' };
const factuur = (datum, vervaldatum) => ({ id: 'f1', nummer: 'F-1', documentSoort: 'factuur', totaal: 120, datum, vervaldatum, betaald: false, verkoper, koper: { codenaam: 'Stille Reiger' } });
function facturatie(f, nu) {
  const deps = { vind: (x) => (x === f.id ? f : null), save: () => {}, crypto, nu: () => nu, inBundel: () => true };
  return { af: require('../server/kern/facturatie/afwikkeling')(deps), regel: require('../server/kern/facturatie/betaalregeling')(deps), herinner: require('../server/kern/facturatie/herinnering')(deps) };
}

for (const [nu, vandaag, morgen] of NACHT) {
  test(nu + ': een post die vandaag vervalt is vandaag aan de beurt', () => {
    const over = (vervaldatum) => ouderdom.dagenOver({ vervaldatum }, Date.parse(nu));
    assert.deepEqual([over(vandaag), over(morgen)], [0, -1]);
  });

  test(nu + ': een ontvangst en een betaalafspraak van vandaag mogen, van morgen niet', () => {
    const boek = (datum) => facturatie(factuur(vandaag, morgen), nu).af.afwikkelInBundel({ ...wie, versie: 0, soort: 'ontvangst', bedragMinor: 4000, datum, referentie: 'R-1', reden: 'bank nagekeken', akkoord: true });
    assert.equal(boek(vandaag).ok, true, JSON.stringify(boek(vandaag)));
    assert.match(boek(morgen).error, /niet in de toekomst/);
    const spreek = (afgesprokenOp) => facturatie(factuur(vandaag, morgen), nu).regel.regelingVoorbeeld({ ...wie, soort: 'regeling-vastleggen', reden: 'in twee keer', afgesprokenOp, klantBevestiging: 'per mail', termijnen: [{ datum: morgen, bedragMinor: 12000 }] });
    assert.equal(spreek(vandaag).ok, true, JSON.stringify(spreek(vandaag)));
    assert.match(spreek(morgen).error, /niet in de toekomst/);
  });

  test(nu + ': een herinnering uit Werk OS draagt de dag van vandaag, en de marketingbalie ziet hem', () => {
    const f = factuur('2026-06-01', '2026-06-15'), beeld = facturatie(f, nu).herinner.herinnering(f);
    assert.deepEqual([beeld.datum, beeld.bedragMinor], [vandaag, 12000]);
    /* Hetzelfde uur: de balie legde dit voorstel al klaar, en daarna ging Werk OS voor. */
    const nog = { posten: [{ bedrag: 120, vervaldatum: '2026-06-15' }], laatsteHerinnering: beeld.datum, origineel: 120 };
    const v = { op: nu, concept: 'Er staat nog € 120,00 open.', factuur: { nummer: 'F-1', bedrag: 120, sinds: '2026-06-15' } };
    assert.match(herinneringNu(nog, v, new Date(nu)).error, /al een herinnering uit via Werk OS/);
  });

  test(nu + ': wat vandaag vervalt is nog niet te laat voor een herinnering', () => {
    const f = factuur(vandaag, vandaag), b = facturatie(f, nu).herinner.herinnering(f);
    assert.deepEqual([b.mogelijk, b.bedragMinor], [false, 0]);
  });
}

/* ------------------------------------------------------------ de btw volgt de factuur */
const { datumIn } = require('../server/kern/tijdzone');
const { maakBtwTelling, periodeVak } = require('../server/kern/fiscaal/btwtelling');
const zaak = { code: 'ZAAK', name: 'Zaak', type: 'restaurant', country: 'NL' };
const verkocht = (at) => ({ id: 'v' + at, nummer: 'F-' + at, at, datum: datumIn(at), verkoper, koper: {}, totaal: 109, btwBedrag: 9, subtotaal: 100,
  regels: [{ omschrijving: 'Menu', aantal: 1, stuk: 109, incl: 109, btw: 9 }] });
const LEEG = { caps: [], orders: [], kassabonnen: [], ritten: [], boekingen: [] };
const boeken = (maand, bronnen, tariefOp = () => 9) => require('../server/kern/fiscaal/maandomzet')({ regelbron: { tariefOp } })(zaak, 'NL', maand, { ...LEEG, ...bronnen });
const btwCent = (potten) => potten.reduce((som, p) => som + Math.round(p.btw * 100), 0);

/* [de eerste tel van de maand in Nederland, die maand, de maand ervoor]: zomertijd, wintertijd,
   en 1 april, drie dagen nadat de klok verzet is. */
for (const [grens, maand, vorige] of [
  ['2026-09-30T22:00:00.000Z', '2026-10', '2026-09'],
  ['2026-12-31T23:00:00.000Z', '2027-01', '2026-12'],
  ['2026-03-31T22:00:00.000Z', '2026-04', '2026-03']
]) {
  test(maand + ': de boeken en de aangifte leggen de maandgrens op dezelfde tel', () => {
    for (const [ms, hoort, niet] of [[-1, vorige, maand], [0, maand, vorige], [30 * 60000, maand, vorige]]) {
      const at = new Date(Date.parse(grens) + ms).toISOString();
      const telling = (m) => maakBtwTelling({ db: { data: { facturen: [verkocht(at)] } } }).telFacturen('ZAAK', periodeVak(m)).verkoopSom;
      assert.deepEqual([telling(hoort), telling(niet)], [900, 0], 'de aangifte, ' + at);
      const regel = { items: [{ name: 'Menu', price: 109, qty: 1 }] }, van = { supplierCode: 'ZAAK', paid: true };
      for (const [wat, bronnen, cent] of [
        ['een kassabon', { kassabonnen: [{ at, method: 'pin', total: 109 }] }, 900],
        ['een betaalde bestelling', { orders: [{ ...van, ...regel, at: '2026-01-05T12:00:00.000Z', paidAt: at }] }, 900],
        ['een terugstorting', { orders: [{ ...van, ...regel, paidAt: '2026-01-05T12:00:00.000Z', refunded: true, refundedAt: at }] }, -900],
        ['een rit', { ritten: [{ ...van, quote: 109, paidAt: at }] }, 900],
        ['een boeking', { boekingen: [{ ...van, price: 109, paidAt: at }] }, 900]
      ]) assert.deepEqual([btwCent(boeken(hoort, bronnen)), btwCent(boeken(niet, bronnen))], [cent, 0], wat + ', ' + at);
    }
  });
}

test('verandert een tarief om middernacht, dan volgt de bon de dag die op zijn factuur staat', () => {
  const gevraagd = [], tariefOp = (land, cat, dag) => { gevraagd.push(dag); return dag >= '2026-10-15' ? 12 : 9; };
  const bon = (at) => ({ at, method: 'pin', total: 100 });
  const potten = boeken('2026-10', { kassabonnen: [bon('2026-10-14T21:30:00.000Z'), bon('2026-10-14T22:30:00.000Z'), bon('2026-10-14T22:45:00.000Z')] }, tariefOp);
  assert.deepEqual(gevraagd, ['2026-10-14', '2026-10-15', '2026-10-15']);
  assert.deepEqual(potten.map((p) => [p.tarief, p.omzet]), [[12, 200], [9, 100]]);
});

/* Een uur voor en een halfuur na middernacht: het derde kwartaal is net nog bezig, en net voorbij. */
const VOOR = '2026-09-30T21:00:00.000Z', NA = '2026-09-30T22:30:00.000Z';
const augustus = () => ({ data: { facturen: [verkocht('2026-08-10T10:00:00.000Z')] } });

test('de aangifte: om half een op 1 oktober is K3 in te dienen en K4 op te maken, een uur eerder niet', () => {
  const kantoor = (nu) => require('../server/kern/fiscaal/btwaangifte').maakBtwAangifte({ db: augustus(), save: () => {}, crypto, nu: () => nu }).btwAangifte;
  const voor = kantoor(VOOR), na = kantoor(NA);
  assert.match(voor.maak(zaak, '2026K4', 'Baas').error, /nog niet begonnen/);
  assert.equal(na.maak(zaak, '2026K4', 'Baas').aangifte.periodeLoopt, true);
  const [a, b] = [voor, na].map((k) => k.maak(zaak, '2026K3', 'Baas').aangifte);
  assert.deepEqual([a.periodeLoopt, b.periodeLoopt, 'let' in b], [true, false, false]);
  assert.match(voor.dienIn(a.id, 'Baas', 'KENMERK1').error, /loopt nog/);
  assert.equal(na.dienIn(b.id, 'Baas', 'KENMERK1').ok, true);
});

test('de controle vooraf en het maandbeeld lezen dezelfde klok als de aangifte', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(VOOR) });
  const { maakPreflight } = require('../server/kern/fiscaal/preflight'), { maakFiscaal } = require('../server/kern/fiscaal');
  const db = { capsVan: () => [], data: { orders: [], rides: [], boekingen: [], giftcards: [{ supplierCode: 'ZAAK', at: NA, bedrag: 50, saldo: 50 }],
    posSales: { ZAAK: [{ at: NA, method: 'pin', total: 109 }] }, klok: { ZAAK: [{ in: NA, out: '2026-09-30T23:30:00.000Z' }] } } };
  const { preflight } = maakPreflight({ db: augustus() });
  const beeld = maakFiscaal({ db, rondEuro: (n) => Math.round(n * 100) / 100, btwSplit: () => ({}) }).financeVoor;
  const k3 = { code: 'ZAAK', van: '2026-07-01', tot: '2026-09-30', verschuldigdCenten: 900, voorbelastingCenten: 0, saldoCenten: 900 };
  const loopt = () => preflight.keur('btw.indienen', { aangifte: k3, kenmerk: 'K' }).redenen.some((r) => /loopt nog/.test(r));
  assert.equal(loopt(), true);
  assert.equal(beeld(zaak).maand, '2026-09');
  t.mock.timers.setTime(Date.parse(NA));
  assert.equal(loopt(), false);
  const nu = beeld(zaak);
  assert.equal(nu.maand, '2026-10');
  assert.deepEqual([nu.btw.map((p) => p.omzet), nu.giftcards.verkocht, nu.personeel.uren], [[109], 50, 1]);
});

test('de belastingdienst en de herinnering zijn om half een ook een kwartaal verder', () => {
  const toezicht = (nu) => require('../server/kern/overheid/btwtoezicht')({ db: augustus(), nu: () => nu, seed: () => {}, telPerZaak: () => new Map() });
  assert.deepEqual([toezicht(VOOR).vorigeBtwPeriode(), toezicht(NA).vorigeBtwPeriode()], ['2026K2', '2026K3']);
  const post = (nu) => require('../server/kern/automatisering')({ rtmail: { normAdres: (x) => x, systeemStuur: () => ({}) }, db: augustus(), nu: () => nu });
  assert.notEqual((post(VOOR).btwStand('ZAAK') || {}).periode, '2026K3');
  const stand = post(NA).btwStand('ZAAK');
  assert.deepEqual([stand.periode, stand.deadline], ['2026K3', '2026-10-31']);
});

test('het belastingjaar begint met het jaar op de factuur, en dan op dag een', () => {
  const jaar = (at) => require('../server/kern/onderneming/belasting')({ db: { data: { facturen: [verkocht(at)] } }, zaakVan: () => zaak })
    .belasting({ rechtsvorm: 'eenmanszaak' }, Date.parse(at));
  const oud = jaar('2026-12-31T22:30:00.000Z'), nieuw = jaar('2026-12-31T23:30:00.000Z');
  assert.deepEqual([oud, nieuw].map((b) => [b.jaar, b.btw.facturenUit, b.reservering.extrapolatie.basis]), [
    [2026, 1, '365 van de 365 dagen van 2026 zijn voorbij'], [2027, 1, '1 van de 365 dagen van 2027 zijn voorbij']]);
});
