'use strict';
// Closed synthetic pilot; the register describes coverage, not a production attestation.
const CONTRACTEN = {};
for (const action of ['prepare', 'offer', 'accept', 'reject', 'revoke', 'inspect', 'read', 'list']) {
  CONTRACTEN['POST /api/bestanden/drop/' + action] = {
    mutatieId: 'documents.drop.' + action + '.pilot1', herkomst: 'mens',
    semantiek: { klasse: action === 'prepare' ? 'sleutelVereist' : ['inspect', 'read', 'list'].includes(action) ? 'idempotent' : 'hooguitEens' },
    toegang: { klasse: 'AUTHENTICATED' }, stand: 'BLOCKED_BY_TEST_FIXTURE',
    waarom: 'Bestanden owns the immutable synthetic intent and receipt; authorization is rechecked inside the storage transaction. No legacy file grant is created.',
    watErMoetKomen: 'Full PostgreSQL HTTP/audit and backup recovery evidence, real browser/accessibility matrix, source policy and retention integration, and candidate-bound full CI before wider release. See docs/rtg-drop-pilot.md.',
    nagekeken: 'Codex 2026-12-27; unit, SQLite, PostgreSQL process/crash and HTTP coverage in test/bestanden-drop*.test.js; only a closed synthetic pilot.',
    afgetekend: { door: 'Codex implementation review; no human release attestation', op: '2026-12-26' }
  };
}
module.exports = { CONTRACTEN };
