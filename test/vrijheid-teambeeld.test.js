'use strict';
/* VRIJHEID: het teambeeld uit de bestaande bronnen, en de instellingen die
   nergens anders wonen. De nepbronnen hebben de VORM van de echte (een rij uit
   supplier_staff, een employmentBeeld, een vestiging, scheduleFor, een getoond
   vakbewijs) -- een fixture die de vorm aanneemt die de code verwacht, bewijst
   niets (CLAUDE.md over keyVanCodenaam). De montage zelf wordt bij het
   opstarten nagelopen in server/opzet/kernlaag5g.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const maakEigen = require('../server/kern/eigencollectie');
const huisVan = require('../server/kern/vrijheid/huis');

const VANDAAG = '2026-10-05'; // maandag
const plus = (n) => new Date(Date.parse(VANDAAG) + n * 86400000).toISOString().slice(0, 10);

function bronnen(extra) {
  const staff = [
    { id: 1, role: 'manager', member_id: 101, supplier_code: 'KIKUNOI' },
    { id: 2, role: 'staff', member_id: 102, supplier_code: 'KIKUNOI' },
    { id: 3, role: 'staff', member_id: 103, supplier_code: 'KIKUNOI' },
    { id: 4, role: 'staff', member_id: null, supplier_code: 'KIKUNOI' },  // geen eigen account
    { id: 5, role: 'staff', member_id: 105, supplier_code: 'KIKUNOI' }    // geen dienstverband
  ];
  const dienstverband = { 'user-101': 'ENT1', 'user-102': 'ENT1', 'user-103': 'ENT1', 'user-105': 'ANDERE' };
  const bron = Object.assign({
    accounts: { listStaff: (code) => code === 'KIKUNOI' ? staff : [] },
    findSupplier: () => ({ roosterVast: Object.fromEntries([0, 1, 2].map(n => [plus(n),
      Object.fromEntries(staff.map(s => [s.id, n === 2 && s.id === 3 ? 'Vrij' : 'Ochtend 07:00-15:00']))])) }),
    vestigingVanUnit: (code) => code === 'KIKUNOI' ? { id: 'V1', entiteit: 'ENT1', units: ['KIKUNOI'] } : null,
    employmentVanPersoon: (p) => dienstverband[p] ? [{ id: 'e-' + p, persoon: p, entiteit: dienstverband[p], van: '2025-01-01', tot: null, actief: true }] : [],
    scheduleFor: () => ({ days: [0, 1, 2].map(n => ({ date: plus(n), staff: staff.map(s => ({ id: s.id, shift: n === 2 && s.id === 3 ? 'Vrij' : 'Ochtend 07:00-15:00' })) })) }),
    vakbewijzenVan: (sleutel) => sleutel === 'lid:103'
      ? [{ wat: 'kassa_l3', tot: '2027-01-01', geldig: true, afgetekend: { door: 'Kantoor RTG' } }] : []
  }, extra || {});
  const { vestigingVanUnit, employmentVanPersoon, ...overig } = bron;
  return { ...overig, concernPlanning: { vestigingVanUnit, employmentVanPersoon } };
}

function huis(extra) {
  const db = { data: {} };
  return { h: huisVan({ db, save: () => {}, kern: () => bronnen(extra) }), db };
}

test('het teambeeld komt uit de bronnen, en zegt wat ontbreekt', () => {
  const { h } = huis();
  const t = h.teambeeld('KIKUNOI');
  assert.equal(t.organisatie, 'KIKUNOI');
  assert.deepEqual(t.managers, ['1']);
  const dienst = (id) => t.mensen.find(m => m.id === id).inDienst;
  assert.deepEqual(dienst('2'), { van: '2025-01-01', tot: null });
  assert.equal(dienst('4'), null, 'zonder account geen dienstverband');
  assert.equal(dienst('5'), null, 'een dienstverband bij een andere entiteit telt niet');
  assert.ok(t.mensen.every(m => !('lid' in m)), 'het ledennummer gaat niet mee in het beeld');
  const d = t.diensten.find(x => x.persoon === '2' && x.datum === VANDAAG);
  assert.deepEqual([d.van, d.tot, d.bron], ['07:00', '15:00', 'vastgesteld']);
  assert.ok(t.diensten.every(x => x.bron === 'vastgesteld'));
  assert.ok(!t.diensten.some(x => x.persoon === '3' && x.datum === plus(2)), 'Vrij is geen dienst');
  assert.deepEqual(t.kwalificaties, [{ persoon: '3', code: 'KASSA_L3', geldigTot: '2027-01-01', afgetekendDoor: 'rtg:Kantoor RTG' }]);
  const velden = t.ontbreekt.map(o => o.veld);
  for (const v of ['inDienst', 'diensten', 'eisen', 'feestdagen', 'verantwoordelijkheden']) assert.ok(velden.includes(v), v);
  assert.equal(t.verantwoordelijkheden.length, 0, 'niets verzonnen');
});

test('een zaak zonder entiteit heeft niemand in dienst, met de reden', () => {
  const { h } = huis({ vestigingVanUnit: () => null });
  const t = h.teambeeld('KIKUNOI');
  assert.ok(t.mensen.every(m => m.inDienst === null));
  assert.match(t.ontbreekt[0].reden, /geen vestiging van een entiteit/);
});

test('instellingen: de verjaardag geeft alleen de mens zelf op, de bezetting alleen een leidinggevende', () => {
  const { h, db } = huis();
  const i = h.instellingen;
  assert.deepEqual(i.lees('KIKUNOI').eisen, []);
  assert.equal(db.data.vrijheidInstellingen, undefined, 'lezen schept niets');
  assert.equal(i.zetVerjaardag('KIKUNOI', '2', '10-06', '1').status, 403, 'de manager zet geen verjaardag van een ander');
  assert.equal(i.zetVerjaardag('KIKUNOI', '2', '13-40', '2').status, 400);
  assert.ok(i.zetVerjaardag('KIKUNOI', '2', '10-06', '2').ok);
  assert.equal(h.teambeeld('KIKUNOI').mensen.find(m => m.id === '2').verjaardag, '10-06');
  assert.ok(i.zetVerjaardag('KIKUNOI', '2', null, '2').ok, 'en hij haalt hem ook weer weg');
  assert.equal(h.teambeeld('KIKUNOI').mensen.find(m => m.id === '2').verjaardag, undefined);
  const eis = { weekdag: 1, van: '07:00', tot: '15:00', minBezetting: 2, vereist: { KASSA_L3: 1 } };
  assert.equal(i.zetEisen('KIKUNOI', [eis], { door: '2', leidinggevende: false }).status, 403);
  assert.equal(i.zetEisen('KIKUNOI', [{ ...eis, weekdag: 9 }], { door: '1', leidinggevende: true }).status, 422);
  assert.ok(i.zetEisen('KIKUNOI', [eis], { door: '1', leidinggevende: true }).ok);
  assert.equal(i.zetFeestdagen('KIKUNOI', ['2026-12-25'], { leidinggevende: false }).status, 403);
  assert.ok(i.zetFeestdagen('KIKUNOI', ['2026-12-25', '2026-12-25'], { leidinggevende: true }).ok);
  assert.deepEqual(i.lees('KIKUNOI').feestdagen, ['2026-12-25']);
});

test('van teambeeld tot besluit: wie geen dienstverband heeft krijgt BLOCKED, een ander kan', () => {
  const { h } = huis();
  h.instellingen.zetEisen('KIKUNOI', [{ weekdag: 1, van: '07:00', tot: '15:00', minBezetting: 2, vereist: { KASSA_L3: 1 } }], { door: '1', leidinggevende: true });
  const t = h.teambeeld('KIKUNOI');
  const beleid = h.beleidVoor('KIKUNOI', true);
  const vraag = (p) => h.motor.vraag('KIKUNOI', t, { soort: 'VRIJE_DAG', categorie: 'RTG_DAY', persoon: p, datum: VANDAAG }, { door: p, beleid });
  assert.equal(vraag('5').verzoek.uitkomst, 'BLOCKED_BY_LAW_OR_POLICY');
  assert.equal(vraag('2').verzoek.uitkomst, 'AUTO_APPROVED', 'drie in dienst, minimum twee, de kassa blijft gedekt');
  const specialist = vraag('3').verzoek;
  assert.notEqual(specialist.uitkomst, 'AUTO_APPROVED', 'de enige met KASSA_L3 kan niet zomaar weg');
  assert.match(specialist.stappen.find(s => s.stap === 'QUALIFICATION_COVERAGE').uitleg, /KASSA_L3/);
});

test('een andere zaak leent het beleid van RTG niet', () => {
  const { h } = huis();
  assert.equal(h.beleidVoor('KIKUNOI', true).waarde('rtgDag.perJaar').waarde, 10);
  assert.ok(h.beleidVoor('KIKUNOI', false).waarde('rtgDag.perJaar').open);
});

test('de opslag is een eigen collectie en geen losse db.data-schrijver', () => {
  const db = { data: {} };
  const eigen = maakEigen({ db, domein: 'toets', bezit: { iets: 'kaart' } });
  assert.throws(() => eigen.bak('vrijheid'), /staat niet in wat dit domein/);
  const { h, db: echt } = huis();
  h.motor.planVerjaardagen('KIKUNOI', h.teambeeld('KIKUNOI'), 2026, { beleid: h.beleidVoor('KIKUNOI', true) });
  assert.ok(echt.data.vrijheid && echt.data.vrijheid.KIKUNOI, 'de motor schrijft in de collectie vrijheid');
});


test('buiten het waargenomen rooster blijft verlof onbeslist en zonder afschrijving', () => {
  const { h, db } = huis();
  const t = h.teambeeld('KIKUNOI');
  const beleid = h.beleidVoor('KIKUNOI', true);
  const verzoek = { soort: 'VRIJE_DAG', categorie: 'RTG_DAY', persoon: '2', datum: plus(20) };
  const gevraagd = h.motor.vraag('KIKUNOI', t, verzoek, { door: '2', beleid, sleutel: 'toekomst' });
  assert.equal(gevraagd.verzoek.uitkomst, 'UNKNOWN');
  assert.equal(gevraagd.verzoek.code, 'rooster-onbekend');
  assert.equal(gevraagd.verzoek.stand, 'HUMAN_REVIEW');
  assert.match(gevraagd.verzoek.stappen.at(-1).uitleg, /rooster.*niet bekend/);
  const voor = JSON.stringify(db.data);
  const besluit = h.motor.beoordeelMens('KIKUNOI', t, gevraagd.verzoek.id, { door: '1', besluit: 'APPROVED' });
  assert.equal(besluit.status, 409, 'een mens kan geen onbekende dienst wegtekenen');
  assert.equal(JSON.stringify(db.data), voor, 'geen uren, roosterhandeling of besluit bij ontbrekende bron');
  assert.equal(h.motor.vraag('KIKUNOI', t, verzoek, { door: '2', beleid, sleutel: 'toekomst' }).herhaling, true);
  assert.deepEqual(db.data.vrijheid.KIKUNOI.boekingen, []);
  assert.deepEqual(h.motor.teamBeeld('KIKUNOI', t).afwezig, []);
  assert.equal(h.motor.trekIn('KIKUNOI', gevraagd.verzoek.id, '3').status, 403);
  assert.equal(h.motor.trekIn('KIKUNOI', gevraagd.verzoek.id, '2').ok, true);
});

test('een waargenomen vrije dag verschilt van een ontbrekende persoonsregel', () => {
  const bekend = huis();
  const t = bekend.h.teambeeld('KIKUNOI');
  const vraag = (h, beeld) => h.motor.vraag('KIKUNOI', beeld,
    { soort: 'VRIJE_DAG', categorie: 'RTG_DAY', persoon: '3', datum: plus(2) },
    { door: '3', beleid: h.beleidVoor('KIKUNOI', true) });
  assert.equal(vraag(bekend.h, t).verzoek.code, 'geen-dienst');
  const ontbrekend = huis({ scheduleFor: () => ({ days: [{ date: plus(2), staff: [] }] }) });
  assert.equal(vraag(ontbrekend.h, ontbrekend.h.teambeeld('KIKUNOI')).verzoek.code, 'rooster-onbekend');
});


test('wachtend verlof hervat op hetzelfde verzoek met het actuele rooster', () => {
  const datum = plus(20);
  let days = [];
  const { h, db } = huis({ scheduleFor: () => ({ days }),
    findSupplier: () => ({ roosterVast: Object.fromEntries(days.map(d => [d.date,
      Object.fromEntries(d.staff.map(s => [s.id, s.shift]))])) }) });
  const beleid = h.beleidVoor('KIKUNOI');
  const verzoek = { soort: 'VRIJE_DAG', categorie: 'SCHEDULE_FLEXIBILITY', persoon: '2', datum };
  const v = h.motor.vraag('KIKUNOI', h.teambeeld('KIKUNOI'), verzoek,
    { door: '2', beleid, sleutel: 'wacht-en-hervat' }).verzoek;
  assert.equal(v.code, 'rooster-onbekend');
  const beoordeel = () => h.motor.beoordeelMens('KIKUNOI', h.teambeeld('KIKUNOI'), v.id,
    { door: '1', besluit: 'APPROVED' });
  assert.equal(beoordeel().status, 409);
  days = [{ date: datum, staff: [1, 2, 3].map(id => ({ id, shift: 'Ochtend 07:00-15:00' })) }];
  h.instellingen.zetEisen('KIKUNOI', [{ weekdag: require('../server/kern/vrijheid/tijd').weekdag(datum),
    van: '07:00', tot: '15:00', minBezetting: 3 }], { door: '1', leidinggevende: true });
  assert.equal(beoordeel().status, 409, 'nieuwe bron met te weinig dekking keurt niets goed');
  assert.equal(db.data.vrijheid.KIKUNOI.boekingen.length, 0);
  assert.equal(v.stand, 'HUMAN_REVIEW');
  h.instellingen.zetEisen('KIKUNOI', [{ weekdag: require('../server/kern/vrijheid/tijd').weekdag(datum),
    van: '07:00', tot: '15:00', minBezetting: 2 }], { door: '1', leidinggevende: true });
  assert.equal(beoordeel().ok, true);
  assert.equal(v.stand, 'SCHEDULED');
  assert.equal(v.uren, 8);
  assert.equal(v.code, undefined);
  assert.equal(v.eerdereBeoordeling.uitkomst, 'UNKNOWN');
  assert.notEqual(v.rosterVersie, v.eerdereBeoordeling.rosterVersie);
  assert.equal(beoordeel().status, 409, 'een tweede bevestiging plant niet nogmaals');
  assert.equal(db.data.vrijheid.KIKUNOI.boekingen.length, 1);
  const replay = h.motor.vraag('KIKUNOI', h.teambeeld('KIKUNOI'), verzoek,
    { door: '2', beleid, sleutel: 'wacht-en-hervat' });
  assert.equal(replay.herhaling, true);
  assert.equal(replay.verzoek.id, v.id);
});


test('een standaardpatroon bewijst geen vrije dag, werkdienst of dekking voor verlof', () => {
  const { h, db } = huis({ findSupplier: () => ({ roosterVast: {} }) });
  const t = h.teambeeld('KIKUNOI');
  assert.deepEqual(t.diensten, []);
  assert.deepEqual(t.roosterBekend, []);
  for (const datum of [VANDAAG, plus(2)]) {
    const r = h.motor.vraag('KIKUNOI', t,
      { soort: 'VRIJE_DAG', categorie: 'RTG_DAY', persoon: '3', datum },
      { door: '3', beleid: h.beleidVoor('KIKUNOI', true) });
    assert.equal(r.verzoek.code, 'rooster-onbekend');
    assert.equal(r.verzoek.stand, 'HUMAN_REVIEW');
    assert.equal(h.motor.beoordeelMens('KIKUNOI', t, r.verzoek.id,
      { door: '1', besluit: 'APPROVED' }).status, 409);
  }
  assert.deepEqual(db.data.vrijheid.KIKUNOI.boekingen, []);
});

test('een vastgesteld eigen rooster krijgt geen dekking van onbevestigde collega-diensten', () => {
  const { h, db } = huis({ findSupplier: () => ({ roosterVast: {
    [VANDAAG]: { 2: 'Ochtend 07:00-15:00' }
  } }) });
  h.instellingen.zetEisen('KIKUNOI', [{ weekdag: 1, van: '07:00', tot: '15:00',
    minBezetting: 2, vereist: { KASSA_L3: 1 } }], { door: '1', leidinggevende: true });
  const t = h.teambeeld('KIKUNOI');
  const r = h.motor.vraag('KIKUNOI', t,
    { soort: 'VRIJE_DAG', categorie: 'RTG_DAY', persoon: '2', datum: VANDAAG },
    { door: '2', beleid: h.beleidVoor('KIKUNOI', true) });
  assert.notEqual(r.verzoek.uitkomst, 'AUTO_APPROVED');
  assert.notEqual(r.verzoek.stand, 'SCHEDULED');
  assert.deepEqual(db.data.vrijheid.KIKUNOI.boekingen, []);
});
