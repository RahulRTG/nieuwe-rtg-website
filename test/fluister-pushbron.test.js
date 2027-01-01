'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const context = require('../server/db/verzoekcontext');
const { koppel } = require('../server/db/achtergrondverzoek');
const datum = require('../server/kern/fluister/datumtaal');
const maakSeintjes = require('../server/kern/fluister/seintjes');
// stand.js initialiseert de bestaande DB-module; doe dat vóór de testkoppeling.
require('../server/db');

// Echte seintjes, klokbeurt, herkansing en na-commithaken; alleen de
// opslagverbinding is een double. Geen bewijs voor twee echte PG-processen.
for (const wijziging of ['verwijderd', 'gewijzigd', 'ongewijzigd']) {
  test('seintjes na commitbotsing: reservering ' + wijziging, async t => {
    t.after(() => koppel(null));
    const basis = {
      fluister: { lid: { weetjes: [], focus: {}, geseind: {} } },
      reserveringen: [{ customerKey: 'lid', status: 'bevestigd',
        datum: datum.vandaag(), tijd: '20:00', supplierName: 'Oude privébestemming' }]
    };
    const db = { data: structuredClone(basis) }, bezorgd = [];
    let commits = 0, herlezingen = 0;
    koppel({ actief: () => true, commits: {
      teCommitten: c => c.opslaan,
      async commit() {
        if (++commits === 1) throw Object.assign(new Error('gelijktijdige bronwijziging'), { code: 'PG_REQUEST_CONFLICT' });
      },
      async leesBij() {
        herlezingen++;
        db.data = structuredClone(basis);
        if (wijziging === 'verwijderd') db.data.reserveringen = [];
        if (wijziging === 'gewijzigd') db.data.reserveringen[0].supplierName = 'Nieuwe bestemming';
      }
    } });
    const { fluisterPushAlle } = maakSeintjes({
      db, save: () => context.noteerSave(), nu: () => 'nu',
      van: k => db.data.fluister[k], kijk: k => db.data.fluister[k],
      ...datum, notify(k, melding) {
        assert.equal(k, 'lid');
        assert.equal(context.haakNaCommit(() => bezorgd.push(melding.body)), true);
      }
    });
    const uit = await fluisterPushAlle();
    assert.equal(herlezingen, 1, 'de eerste poging is verworpen en de opslag herlezen');
    assert.equal(uit.gepusht, wijziging === 'verwijderd' ? 0 : 1);
    assert.equal(bezorgd.length, wijziging === 'verwijderd' ? 0 : 1, 'alleen vastgelegde meldingen bezorgd');
    if (wijziging === 'gewijzigd') assert.match(bezorgd[0], /Nieuwe bestemming/);
    if (wijziging === 'ongewijzigd') assert.match(bezorgd[0], /Oude privébestemming/);
    if (wijziging !== 'ongewijzigd') assert.doesNotMatch(JSON.stringify(db.data.fluister.lid.geseind), /Oude privébestemming/);
    assert.deepEqual(await fluisterPushAlle(), { ok: true, gepusht: 0 }, 'geen dubbele bezorging');
  });
}
