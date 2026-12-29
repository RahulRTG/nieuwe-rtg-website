/* Link carries only an immutable reference. The account owner rechecks every
   inspection; neither code issuance nor scanning accepts or releases a checkpoint. */
'use strict';
const { ID, POLICY, shape, missing, fail } = require('./workspace-continuity-schema');
module.exports = () => {
  const referenceValid = r => shape(r, ['intentId', 'expectedVersion', 'confirmationDigest']) &&
    typeof r.intentId === 'string' && ID.test(r.intentId) && r.expectedVersion === 2 &&
    typeof r.confirmationDigest === 'string' && ID.test(r.confirmationDigest);
  async function current(reference, actor, role) {
    if (!referenceValid(reference)) return missing();
    const ctx = actor?.continuityContext, inspect = ctx?.inspect, key = actor?.key;
    if (actor?.soort !== 'lid' || !key || ctx?.key !== key || typeof inspect !== 'function') return missing();
    try {
      const r = await inspect({ intentId: reference.intentId });
      if (actor.key !== key || actor.continuityContext !== ctx || ctx.key !== key || ctx.inspect !== inspect) return missing();
      if (r?.error && r.status >= 500) return fail(503, 'continuity_unavailable');
      if (r?.ok !== true || r.protocol !== 'rxp/pilot-1' || r.policy !== POLICY || r.verb !== 'CONTINUITY' ||
        r.role !== role || r.status !== 'OFFERED' || r.epoch !== 0 || r.intentId !== reference.intentId ||
        r.version !== reference.expectedVersion || r.confirmationDigest !== reference.confirmationDigest) return missing();
      return { ok: true, expiresAt: r.expiresAt, revision: r.object.revision };
    } catch (_) { return fail(503, 'continuity_unavailable'); }
  }
  return {
    id: 'workspace.inspectie', wat: 'Werkruimte voortzetten', uitgever: ['lid'],
    aanvaarder: ['lid'],
    ttlMs: 120000, eenmalig: false, alleenInspectie: true,
    async lees(input, issuer) {
      const { handeling, ...reference } = input || {};
      if (!referenceValid(reference)) return fail(400, 'continuity_invalid_reference');
      const r = await current(reference, issuer, 'sender');
      return r.ok === true ? { ...reference } : r;
    },
    beschrijf: () => ({ wat: 'Werkruimte voortzetten', waarom: 'Alleen inspectie; bevestiging blijft bij uw werkruimte.', gegevens: [] }),
    async inspect(reference, viewer) {
      const r = await current(reference, viewer, 'recipient');
      if (r.ok !== true) return r;
      // The continuation opens inspection only; target confirmation remains separate.
      return { ok: true, vervolg: 'continuity.inspectie', kaart: { handeling: 'workspace.inspectie', wat: 'Werkruimte voortzetten',
        waarom: 'Inspectie geeft geen toegang tot de indeling en past niets toe.', gegevens: [],
        velden: [{ naam: 'Bronrevisie', waarde: String(r.revision) }, { naam: 'Geldig tot', waarde: r.expiresAt }],
        continuity: { intentId: reference.intentId, expectedVersion: reference.expectedVersion,
          confirmationDigest: reference.confirmationDigest } } };
    },
    doe: async () => fail(403, 'continuity_separate_confirmation')
  };
};
