'use strict';
module.exports = { SLEUTELS: {
  'POST /api/bestanden/drop/prepare': { velden: ['operationId'], waarom: 'Server-owned immutable synthetic intent; durable identity in bestanden; transport cache bypassed.' },
  'POST /api/bestanden/drop/offer': { velden: ['intentId'], waarom: 'One sender confirmation of the frozen intent.' },
  'POST /api/bestanden/drop/accept': { velden: ['intentId'], waarom: 'One recipient grant and receipt in the same source transaction.' },
  'POST /api/bestanden/drop/reject': { velden: ['intentId'], waarom: 'Monotone rejection of an offered intent.' },
  'POST /api/bestanden/drop/revoke': { velden: ['intentId'], waarom: 'Monotone revocation; repeating never reopens access.' },
  'POST /api/bestanden/drop/inspect': { leest: true },
  'POST /api/bestanden/drop/read': { leest: true },
  'POST /api/bestanden/drop/list': { leest: true },
  // Transport caches deliberately skip /actie; the durable domain receipt owns this identity.
  'POST /api/bestanden/actie': { velden: ['operationId'], waarom: 'Owner-scoped identity binds contract/version/resource/expectedVersion; changed input conflicts. Durable domain handler rechecks authority on every retry.' },
  // Declares duplicate identity only, not purge recovery or release proof.
  'POST /api/bestanden/wis': { velden: ['id'], waarom: 'Explicit legacy erasure of this owned trashed resource. A repeated id cannot erase another resource; crash/backup cleanup remains unproven and outside the pilot.' }
} };
