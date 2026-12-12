'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { maakVrijheid } = require('../server/kern/vrijheid');
const { maakBeleid } = require('../server/kern/vrijheid/beleid');
const DATUM = '2027-01-11';
const beleid = dagen => maakBeleid({ RTG_ADDITIONAL_BENEFIT: {
  'rtgDag.perJaar': { waarde: dagen, bron: 'testbeleid' }
} });

function fixture() {
  const data = {}, events = [];
  let huidigBeleid = beleid(2), lezingen = 0;
  const team = { organisatie: 'ZAAK', managers: ['manager'], mensen: ['lid', 'collega'].map(id => ({
    id, inDienst: { van: '2025-01-01', tot: null }
  })), diensten: ['lid', 'collega'].map(persoon => ({ persoon, datum: DATUM, van: '09:00', tot: '17:00' })),
  roosterBekend: ['lid', 'collega'].map(persoon => ({ persoon, datum: DATUM })), eisen: [], kwalificaties: [] };
  const motor = maakVrijheid({ opslag: { bak: n => data[n] || (data[n] = {}), kijk: n => data[n] || {} },
    meld: (...e) => events.push(e), nu: () => '2026-12-11T12:00:00.000Z',
    beoordelingsbron: () => { lezingen++; return { beleid: huidigBeleid }; } });
  const vraag = (extra = {}, opties = {}) => motor.vraag('ZAAK', team,
    { persoon: 'lid', soort: 'VRIJE_DAG', categorie: 'RTG_DAY', datum: DATUM, ...extra },
    { door: 'lid', beleid: huidigBeleid, ...opties });
  const besluit = id => motor.beoordeelMens('ZAAK', team, id, { door: 'manager', besluit: 'APPROVED' });
  return { data, events, team, motor, vraag, besluit, lezingen: () => lezingen,
    beleidZet: b => { huidigBeleid = b; } };
}

for (const [naam, wijzig] of [
  ['ingetrokken recht', f => f.beleidZet(beleid(0))],
  ['verdwenen rooster', f => { f.team.diensten = []; f.team.roosterBekend = []; }],
  ['beëindigd dienstverband', f => { f.team.mensen[0].inDienst.tot = '2026-12-31'; }]
]) test('menselijke goedkeuring herleest ook een eerder bekende dienst: ' + naam, () => {
  const f = fixture(), v = f.vraag().verzoek;
  assert.equal(v.stand, 'HUMAN_REVIEW');
  assert.equal(v.uren, 8);
  wijzig(f);
  const voor = JSON.stringify(f.data), meldingen = f.events.length;
  assert.equal(f.besluit(v.id).status, 409);
  assert.equal(f.lezingen(), 1);
  assert.equal(JSON.stringify(f.data), voor, 'geen half besluit of afschrijving');
  assert.equal(f.events.length, meldingen, 'geen goedkeuringsmelding');
});

test('een gewijzigde geldige dienst boekt de actuele uren precies eenmaal', () => {
  const f = fixture(), v = f.vraag().verzoek;
  f.team.diensten[0].tot = '13:00';
  f.team.rosterVersie = 'nieuw';
  assert.equal(f.besluit(v.id).ok, true);
  assert.equal(v.uren, 4);
  assert.equal(v.rosterVersie, 'nieuw');
  assert.equal(f.data.vrijheid.ZAAK.boekingen[0].uren, 4);
  assert.equal(f.besluit(v.id).status, 409);
  assert.equal(f.data.vrijheid.ZAAK.boekingen.length, 1);
});

test('ontbrekend beleid wordt geweigerd voordat een aanvraag of melding ontstaat', () => {
  const f = fixture();
  assert.equal(f.vraag({}, { beleid: undefined, sleutel: 'zonder-beleid' }).status, 422);
  assert.deepEqual(f.data, {});
  assert.deepEqual(f.events, []);
});

test('herbeoordeling bewaart oorspronkelijke ruilinvoer en toetst rust opnieuw', () => {
  const f = fixture();
  f.team.diensten = [];
  f.team.roosterBekend = [];
  const nieuweDienst = { datum: DATUM, van: '20:00', tot: '23:00' };
  const v = f.vraag({ soort: 'SHIFT_SWAP', categorie: 'SCHEDULE_FLEXIBILITY', ruilMet: 'collega', nieuweDienst }).verzoek;
  assert.equal(v.stand, 'HUMAN_REVIEW');
  nieuweDienst.van = '12:00';
  assert.equal(v.aanvraag.nieuweDienst.van, '20:00', 'de aanvraag bezit een kopie');
  f.team.diensten = ['lid', 'collega'].map(persoon => ({ persoon, datum: DATUM, van: '09:00', tot: '17:00' }));
  f.team.roosterBekend = ['lid', 'collega'].map(persoon => ({ persoon, datum: DATUM }));
  f.team.eisen = [{ datum: DATUM, van: '09:00', tot: '17:00', minBezetting: 1 }];
  f.beleidZet(maakBeleid({ LEGAL_BASELINE: { 'rust.minUurTussenDiensten': { waarde: 11, bron: 'testbeleid' } } }));
  const voor = JSON.stringify(f.data);
  // Te weinig rust mag niet verdwijnen doordat de ruilinvoer ontbreekt.
  assert.equal(f.besluit(v.id).status, 409);
  assert.equal(JSON.stringify(f.data), voor);
});


test('oude ruil zonder oorspronkelijke invoer blijft zonder mutatie wachten', () => {
  const f = fixture(), v = f.vraag({ soort: 'SHIFT_SWAP', categorie: 'SCHEDULE_FLEXIBILITY',
    ruilMet: 'collega', nieuweDienst: { datum: DATUM, van: '20:00', tot: '23:00' } }).verzoek;
  delete v.aanvraag;
  f.team.eisen = [{ datum: DATUM, van: '09:00', tot: '17:00', minBezetting: 1 }];
  const voor = JSON.stringify(f.data);
  assert.equal(f.besluit(v.id).status, 409);
  assert.equal(JSON.stringify(f.data), voor);
});

test('dezelfde herhalingssleutel bindt ook aan de gekozen ruilpartner en dienst', () => {
  const f = fixture(), v = { soort: 'SHIFT_SWAP', ruilMet: 'collega', nieuweDienst: { datum: DATUM, van: '20:00', tot: '23:00' } };
  assert.equal(f.vraag(v, { sleutel: 'ruil' }).ok, true);
  assert.equal(f.vraag(v, { sleutel: 'ruil' }).herhaling, true);
  const voor = JSON.stringify(f.data);
  assert.equal(f.vraag({ ...v, nieuweDienst: { ...v.nieuweDienst, van: '21:00' } }, { sleutel: 'ruil' }).status, 409);
  assert.equal(f.vraag({ ...v, ruilMet: 'ander' }, { sleutel: 'ruil' }).status, 409);
  assert.equal(JSON.stringify(f.data), voor);
});
