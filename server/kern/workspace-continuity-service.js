/* The account owner executes the contract. Session references stay in trusted
   storage; the session registry only selects another session of the same owner. */
'use strict';
const create = require('./workspace-continuity-contract');
const { hash, clone, fail, ID } = require('./workspace-continuity-schema');
const audit = require('./workspace-audit');
const bindRetry = require('./workspace-continuity-retry');
const klok = require('../lib/klok');
const localPilot = () => ['test', 'development'].includes(process.env.NODE_ENV) &&
  !process.env.DATABASE_URL && !process.env.PG_URL;
const enabled = () => localPilot() && process.env.RTG_DROP_CONTINUITY_PILOT === '1';
module.exports = ({ accounts, sessieregister }) => {
  async function execute({ token, session, authority, idempotencyKey }, action, body) {
    const management = ['status', 'revoke', 'list'].includes(action);
    if (!management && !enabled()) return fail(403, 'continuity_disabled');
    try {
      if (typeof authority !== 'function' || authority() !== true) return fail(403, 'continuity_denied');
      const actor = accounts.maakSessiereferentie(token);
      if (!actor || session?.key !== 'user-' + actor.accountId || session?.sid !== actor.sid ||
        session?.account?.id !== actor.accountId) return fail(401, 'continuity_session_required');
      const context = { key: session.key, sid: actor.sid, sourceReference: actor };
      const state = accounts.getMemberState(actor.accountId, { streng: true }) || {};
      let source = actor;
      if (!['prepare', 'list'].includes(action)) {
        if (typeof body?.intentId !== 'string' || !ID.test(body.intentId)) return fail(400, 'continuity_invalid_input');
        const row = state.interface?.continuityIntents?.[body.intentId];
        if (!row || row.owner !== context.key || ![row.sourceSession, row.targetSession].includes(actor.sid) ||
          (row.state === 'DRAFT' && row.sourceSession !== actor.sid))
          return fail(404, 'continuity_unavailable');
        source = clone(row.sourceReference || null);
      }
      if (!await accounts.controleerSessiereferentie(actor)) return fail(403, 'continuity_denied');
      if (!management && (!source || !await accounts.controleerSessiereferentie(source)))
        return fail(403, 'continuity_source_session_closed');
      // Re-read under the existing account transaction after all asynchronous
      // checks. Every kernel boundary rechecks actor and the same source ref.
      return accounts.wijzigWorkspaceContinuity(actor.accountId, md => {
        const authorize = (c, a, row) => {
          if (authority() !== true || !accounts.sessiereferentieActueel(actor)) return false;
          if (!row || management) return true;
          if (!localPilot() || !source || hash(row.sourceReference) !== hash(source) ||
            source.accountId !== actor.accountId || source.sid !== row.sourceSession ||
            !accounts.sessiereferentieActueel(source)) return false;
          const target = sessieregister?.lees(row.targetSession);
          return !!target && target.lidKey === c.key && !accounts.sessieIngetrokken(row.targetSession);
        };
        if (!authorize(context, action, null)) return { bewaar: false, waarde: fail(403, 'continuity_denied') };
        const retry = bindRetry(md, context, action, body, idempotencyKey);
        if (retry.error) return { bewaar: false, waarde: retry };
        const before = hash(md.interface?.continuityIntents || null);
        const value = create({ authorize, enabled }).execute(md, context, action, body);
        if (value.error) return { bewaar: false, waarde: value };
        const changed = before !== hash(md.interface?.continuityIntents || null);
        const recorded = retry.record(value);
        if (recorded.error) return { bewaar: false, waarde: recorded };
        if (changed) {
          const noted = audit.noteer(md, { action: 'workspace.continuity.' + action, owner: 'workspace',
            phase: 'completed', workspaceId: value.intentId }, context.key, klok.datum().toISOString());
          if (noted.error) throw new Error('continuity_audit_unavailable');
        }
        return { bewaar: changed || recorded.changed, waarde: value };
      });
    } catch (_) { return fail(503, 'continuity_unavailable'); }
  }
  return { execute };
};

module.exports.enabled = enabled;
