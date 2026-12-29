/* Account-owned RXP continuity state transitions. Invoke under the account
   transaction with fresh server authorization; transport does not own state. */
'use strict';
const { randomBytes } = require('node:crypto');
const klok = require('../lib/klok');
const { POLICY, TTL, MAX, ID, SID, hash, clone, fail, missing, shape, revision,
  checkpoint, digest, view, valid } = require('./workspace-continuity-schema');
module.exports = function createContinuity({ authorize, enabled, now = klok.nu,
  makeId = () => randomBytes(32).toString('hex') } = {}) {
  function execute(md, context, action, body) {
    const b = body || {}, c = context || {};
    if (typeof c.key !== 'string' || typeof c.sid !== 'string' || !/^user-\d+$/.test(c.key) || !SID.test(c.sid))
      return fail(401, 'continuity_session_required');
    const fields = action === 'list' ? [] : action === 'prepare' ? ['operationId', 'targetSession', 'expectedRevision'] :
      ['offer', 'accept', 'review'].includes(action) ? ['intentId', 'expectedVersion', 'confirmationDigest'] : ['intentId'];
    if (!['prepare', 'offer', 'accept', 'inspect', 'read', 'status', 'revoke', 'list', 'review'].includes(action) || !shape(b, fields))
      return fail(400, 'continuity_invalid_input');
    if (!['prepare', 'list'].includes(action) && (typeof b.intentId !== 'string' || !ID.test(b.intentId))) return fail(400, 'continuity_invalid_input');
    if (['offer', 'accept', 'review'].includes(action) && (!revision(b.expectedVersion) ||
      typeof b.confirmationDigest !== 'string' || !ID.test(b.confirmationDigest)))
      return fail(400, 'continuity_invalid_confirmation');
    try {
      if (!['status', 'revoke', 'list'].includes(action) && (typeof enabled !== 'function' || enabled() !== true)) return fail(403, 'continuity_disabled');
      if (typeof authorize !== 'function' || authorize(c, action, null) !== true) return fail(403, 'continuity_denied');
      const currentTime = now();
      if (!Number.isSafeInteger(currentTime) || currentTime < 0) return fail(503, 'continuity_clock_unavailable');
      if (!md || typeof md !== 'object' || Array.isArray(md) || (md.interface !== undefined &&
        (!md.interface || typeof md.interface !== 'object' || Array.isArray(md.interface)))) return fail(503, 'continuity_state_unavailable');
      const records = md.interface?.continuityIntents;
      if (records !== undefined && (!records || typeof records !== 'object' || Array.isArray(records)))
        return fail(503, 'continuity_state_unavailable');
      const all = records || {};
      if (action === 'list') {
        if (Object.keys(all).length > MAX) return fail(503, 'continuity_state_unavailable');
        const items = [];
        for (const [id, row] of Object.entries(all)) {
          if (!row || row.id !== id || !ID.test(id) || !valid(row, c.key)) return fail(503, 'continuity_state_unavailable');
          if (![row.sourceSession, row.targetSession].includes(c.sid) ||
            (row.state === 'DRAFT' && row.sourceSession !== c.sid)) continue;
          if (authorize(c, action, clone(row)) !== true) return fail(403, 'continuity_denied');
          items.push({ ok: true, ...view(row, c.sid),
            status: row.state !== 'REVOKED' && Date.parse(row.expiresAt) <= currentTime ? 'EXPIRED' : row.state });
        }
        if (authorize(c, action, null) !== true) return fail(403, 'continuity_denied');
        return { ok: true, items: items.sort((a, b) => b.expiresAt.localeCompare(a.expiresAt) || a.intentId.localeCompare(b.intentId)) };
      }
      if (action === 'prepare') {
        if (typeof b.operationId !== 'string' || typeof b.targetSession !== 'string' ||
          !/^[A-Za-z0-9_-]{16,100}$/.test(b.operationId) || !SID.test(b.targetSession) ||
          b.targetSession === c.sid || !revision(b.expectedRevision)) return fail(400, 'continuity_invalid_input');
        const old = Object.values(all).find(r => r.operationId === b.operationId);
        if (old) {
          if (old.owner !== c.key || old.sourceSession !== c.sid || old.targetSession !== b.targetSession ||
            old.checkpoint.sourceRevision !== b.expectedRevision) return fail(409, 'continuity_operation_conflict');
          const previous = inspect(old);
          return previous.error ? previous : { ...previous, checkpoint: clone(old.checkpoint) };
        }
        if (Object.keys(all).length >= MAX) return fail(503, 'continuity_capacity');
        const cp = checkpoint(md);
        if (!cp) return fail(503, 'continuity_source_unavailable');
        if (cp.sourceRevision !== b.expectedRevision) return fail(409, 'continuity_source_changed');
        const r = { id: makeId(), owner: c.key, sourceSession: c.sid, targetSession: b.targetSession,
          sourceReference: c.sourceReference ? clone(c.sourceReference) : null,
          checkpoint: cp, operationId: b.operationId, policy: POLICY, version: 1, epoch: 0,
          expiresAt: new Date(currentTime + TTL).toISOString(), state: 'DRAFT' };
        if (typeof r.id !== 'string' || !ID.test(r.id) || Object.hasOwn(all, r.id)) return fail(503, 'continuity_id_unavailable');
        r.digest = digest(r);
        if (authorize(c, action, clone(r)) !== true) return fail(403, 'continuity_denied');
        if (enabled() !== true) return fail(403, 'continuity_disabled');
        if (hash(checkpoint(md)) !== hash(cp)) return fail(409, 'continuity_source_changed');
        if (!fresh(r)) return fail(410, 'continuity_expired');
        if (!md.interface) md.interface = {};
        md.interface.continuityIntents = { ...all, [r.id]: r };
        return { ok: true, ...view(r, c.sid), checkpoint: clone(cp) };
      }
      const r = Object.hasOwn(all, b.intentId) && all[b.intentId];
      if (!r || r.owner !== c.key || ![r.sourceSession, r.targetSession].includes(c.sid)) return missing();
      if (r.id !== b.intentId || !valid(r, c.key)) return fail(503, 'continuity_state_unavailable');
      if (r.state === 'DRAFT' && c.sid !== r.sourceSession) return missing();
      if (action === 'status') {
        if (authorize(c, action, clone(r)) !== true) return fail(403, 'continuity_denied');
        return { ok: true, ...view(r, c.sid), effectStatus: r.state,
          status: r.state !== 'REVOKED' && Date.parse(r.expiresAt) <= currentTime ? 'EXPIRED' : r.state };
      }
      if (action === 'revoke') {
        if (authorize(c, action, clone(r)) !== true) return fail(403, 'continuity_denied');
        if (r.state !== 'REVOKED') { r.state = 'REVOKED'; r.epoch += 1; r.version += 1; }
        return { ok: true, ...view(r, c.sid) };
      }
      const checked = inspect(r); if (checked.error) return checked;
      if (action === 'inspect') return checked;
      if (action === 'review') {
        if (c.sid !== r.sourceSession || r.state !== 'DRAFT') return fail(409, 'continuity_wrong_step');
        if (b.expectedVersion !== r.version || b.confirmationDigest !== r.digest) return fail(409, 'continuity_confirmation_changed');
        return { ...checked, checkpoint: clone(r.checkpoint) };
      }
      if (action === 'read') {
        if (c.sid !== r.targetSession || r.state !== 'ACCEPTED') return fail(409, 'continuity_not_accepted');
        return { ...checked, checkpoint: clone(r.checkpoint) };
      }
      const source = action === 'offer';
      if (c.sid !== (source ? r.sourceSession : r.targetSession)) return fail(403, 'continuity_wrong_session');
      if (b.confirmationDigest !== r.digest) return fail(409, 'continuity_confirmation_changed');
      // Replays return the original result, without incrementing state again.
      if (source && ['OFFERED', 'ACCEPTED'].includes(r.state) && b.expectedVersion === 1) return checked;
      if (!source && r.state === 'ACCEPTED' && b.expectedVersion === 2) return checked;
      if (b.expectedVersion !== r.version || r.state !== (source ? 'DRAFT' : 'OFFERED'))
        return fail(409, 'continuity_version_conflict');
      if (authorize(c, action, clone(r)) !== true) return fail(403, 'continuity_denied');
      if (enabled() !== true) return fail(403, 'continuity_disabled');
      if (hash(checkpoint(md)) !== hash(r.checkpoint)) return fail(409, 'continuity_source_changed');
      const effectAt = now();
      if (!fresh(r, effectAt)) return fail(410, 'continuity_expired');
      r.version += 1; r.state = source ? 'OFFERED' : 'ACCEPTED';
      if (!source) r.receipt = { capability: 'workspace.continuity.accept', intentId: r.id,
        confirmationDigest: r.digest, acceptedAt: new Date(effectAt).toISOString(),
        epoch: r.epoch, effect: 'CHECKPOINT_AVAILABLE', appliedOnDevice: false };
      return { ok: true, ...view(r, c.sid) };

      function inspect(row) {
        if (!valid(row, c.key)) return fail(503, 'continuity_state_unavailable');
        if (row.state === 'REVOKED') return fail(410, 'continuity_revoked');
        if (!Number.isFinite(Date.parse(row.expiresAt)) || Date.parse(row.expiresAt) <= currentTime)
          return fail(410, 'continuity_expired');
        if (authorize(c, action, clone(row)) !== true) return fail(403, 'continuity_denied');
        const cp = checkpoint(md);
        if (!cp || hash(cp) !== hash(row.checkpoint)) return fail(409, 'continuity_source_changed');
        if (enabled() !== true) return fail(403, 'continuity_disabled');
        if (!fresh(row)) return fail(410, 'continuity_expired');
        return { ok: true, ...view(row, c.sid) };
      }
      function fresh(row, time = now()) {
        return Number.isSafeInteger(time) && time >= currentTime && Date.parse(row.expiresAt) > time;
      }

    } catch (_) { return fail(503, 'continuity_unavailable'); }
  }
  return { execute };
};
module.exports.POLICY = POLICY;
module.exports.TTL = TTL;
module.exports.MAX = MAX;
