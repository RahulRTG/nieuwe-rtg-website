'use strict';
// Duplicate identity belongs to the account contract; no cached authority.
module.exports = { SLEUTELS: {
  'POST /api/ik/workspace/continuity/list': { leest: true },
  'POST /api/ik/workspace/continuity/review': { leest: true },
  'POST /api/ik/workspace/continuity/prepare': { velden: ['operationId'], waarom: 'Same account, source session, target session and revision bind the durable intent.' },
  'POST /api/ik/workspace/continuity/offer': { velden: ['intentId'], waarom: 'One source confirmation of the frozen intent.' },
  'POST /api/ik/workspace/continuity/accept': { velden: ['intentId'], waarom: 'One target confirmation and receipt in the account transaction.' },
  'POST /api/ik/workspace/continuity/revoke': { velden: ['intentId'], waarom: 'Monotone revocation; retries cannot reopen the checkpoint.' },
  'POST /api/ik/workspace/continuity/inspect': { leest: true },
  'POST /api/ik/workspace/continuity/read': { leest: true },
  'POST /api/ik/workspace/continuity/status': { leest: true }
} };
