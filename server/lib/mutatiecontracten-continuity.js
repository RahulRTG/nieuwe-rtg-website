'use strict';
// Code-level classification only; this pilot is not a production attestation.
const CONTRACTEN = {};
for (const action of ['prepare', 'offer', 'accept', 'inspect', 'read', 'status', 'revoke', 'list', 'review']) {
  CONTRACTEN['POST /api/ik/workspace/continuity/' + action] = {
    mutatieId: 'workspace.continuity.' + action + '.pilot1', herkomst: 'mens',
    semantiek: { klasse: action === 'prepare' ? 'sleutelVereist' : ['inspect', 'read', 'status', 'list', 'review'].includes(action) ? 'idempotent' : 'hooguitEens' },
    toegang: { klasse: 'AUTHENTICATED' }, stand: 'BLOCKED_BY_TEST_FIXTURE',
    waarom: 'The existing account owner binds a pinned layout to two authenticated sessions; state, receipt and workspace audit share its transaction. Every retry rechecks authority.',
    watErMoetKomen: 'PostgreSQL request/audit and restart qualification, full app/PWA recovery, retention and candidate-bound full CI. Production remains closed.',
    nagekeken: 'Codex 2026-12-27; test/workspace-continuity-http.test.js and workspace-continuity-service.test.js exercise real SQLite and member HTTP plus boundary fault injection.',
    afgetekend: { door: 'Codex implementation review; no human release attestation', op: '2026-12-27' }
  };
}
module.exports = { CONTRACTEN };
