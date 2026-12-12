/* Replay kan een achterlopende projectie herstellen. Ook dat herstel moet
   vóór het antwoord worden bevestigd, zonder het besluit opnieuw te boeken. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const context = require('../server/db/verzoekcontext');
const maak = require('../server/kern/magnaat-oefeneconomie');
const kopie = waarde => JSON.parse(JSON.stringify(waarde));

test('een herhaald besluit bevestigt projectieherstel zonder een tweede lening', () => {
  const bron = { magnaatWereld: {} };
  const db = { get data() { return context.dataVoor(bron); } };
  const ec = maak({ db, wereldState: () => db.data.magnaatWereld,
    save: () => context.noteerSave(), motorklant: { aan: false } });
  ec._state();
  const voor = kopie(bron.magnaatWereld.economie);
  const eerste = ec.beslis('lid', { lening: 1000 }, 'herstel-lening-1');
  assert.equal(eerste.strategie.schuld, 100000);
  const bewijs = kopie(bron.magnaatWereld.economie.besluitOntvangsten);
  const journaal = kopie(bron.magnaatJournaal);
  // Een andere worker leest de JSON uit PostgreSQL, zonder geheugen-freezes.
  bron.magnaatJournaal = kopie(journaal);
  bron.magnaatWereld.economie = { ...voor, besluitOntvangsten: bewijs };

  const verzoek = context.nieuw();
  context.voer(verzoek, () => {
    const replay = ec.beslis('lid', { lening: 1000 }, 'herstel-lening-1');
    assert.equal(replay.herhaald, true);
    assert.equal(replay.strategie.schuld, 100000);
    assert.equal(verzoek.opslaan, true, 'herstel is een mutatie die de responsepoort moet committen');
    assert.deepEqual(db.data.magnaatJournaal, journaal, 'geen tweede boeking');
    assert.deepEqual(db.data.magnaatWereld.economie.besluitOntvangsten, bewijs);
    assert.deepEqual(context.wijzigingen(verzoek).map(w => w.sleutel), ['magnaatWereld']);
  });
});
