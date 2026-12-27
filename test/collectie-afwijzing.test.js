'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const afwijzing = require('../server/db/collectie-afwijzing');
const maak = require('../server/db/collectie-bewerken');
test('collectieafwijzing: JSON publiceert en bewaart geen verworpen mutatie', () => {
  const db = { writable: true, data: { werk: ['bestaand'] } }, antwoord = { status: 409, error: 'Andere opdracht.' };
  const bewerk = maak({ db, store: 'json', save: () => assert.fail('geen save'), saveDuurzaam: () => assert.fail('geen duurzame save') });
  let e;
  assert.throws(() => bewerk({ werk: 'lijst' }, s => {
    s.werk.push('ongewenst'); afwijzing.weiger(antwoord);
  }, { duurzaam: true }), x => { e = x; return afwijzing.afgewezen(x); });
  antwoord.error = 'later gewijzigd';
  const uit = afwijzing.uitkomst(e); assert.equal(uit.error, 'Andere opdracht.');
  uit.error = 'gewijzigde kopie'; assert.equal(afwijzing.uitkomst(e).error, 'Andere opdracht.');
  assert.deepEqual(db.data, { werk: ['bestaand'] });
});
test('collectieafwijzing: foutvelden en nog niet teruggedraaide weigering zijn geen bewijs', () => {
  for (const e of [null, undefined, {}, { bevestigd: true, status: 409 }, Error('callback')]) {
    assert.equal(afwijzing.afgewezen(e), false); assert.equal(afwijzing.uitkomst(e), null);
  }
  assert.throws(() => afwijzing.weiger({ status: 409 }), e => !afwijzing.afgewezen(e));
});

test('collectieafwijzing: oude bevestiging uit JSON-schrijver is geen nieuwe domeinweigering', () => {
  let oud;
  const db = { writable: true, data: {} };
  const bewerk = maak({ db, store: 'json', save() { throw oud; }, saveDuurzaam() { throw oud; } });
  assert.throws(() => bewerk({ werk: 'lijst' }, () => afwijzing.weiger({ status: 409 })), e => {
    oud = e; return afwijzing.afgewezen(e);
  });
  assert.throws(() => bewerk({ werk: 'lijst' }, s => { s.werk.push('nieuw'); }, { duurzaam: true }), e => e === oud);
  assert.equal(afwijzing.uitkomst(oud), null); assert.deepEqual(db.data, {});
});
