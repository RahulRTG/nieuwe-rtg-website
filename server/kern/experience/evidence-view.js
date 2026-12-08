'use strict';
const { HANDELINGEN } = require('../../bedrijf/handeling-lijst');

// Selectie verandert nooit de append-only keten. Een gefilterde weergave is
// nadrukkelijk geen zelfstandig verifieerbare export van die volledige keten.
module.exports = ({ opslag, contexten }) => {
  const zakelijk = e => String(e.intent?.id || e.intent || '').startsWith('workos.') ||
    String(e.runtime || '').startsWith('workos.') || !!e.result?.actiebon ||
    e.policyDecision?.policyId === 'policy:workos-command';
  function lees(key, limiet, toegestaan, scope) {
    const bron = opslag.bewijsIntegriteitVoor(key);
    // Corrupte labels mogen geen zakelijke regel tot een persoonlijke maken.
    if (!bron.valid) return { ok: true, evidence: [], scope, integrity: {
      status: 'INVALID', valid: false, reason: bron.reason, scope: 'ACTOR_SOURCE_CHAIN',
      independentlyVerifiable: false } };
    const selectie = opslag.bewijsSelectieVoor(key, limiet, toegestaan);
    const beperkt = selectie.filtered || scope.kind === 'WORKSPACE';
    return { ok: true, evidence: selectie.evidence, scope,
      integrity: beperkt ? { status: 'VERIFIED_FILTERED_VIEW', valid: true,
        scope: 'ACTOR_SOURCE_CHAIN', count: selectie.count, chainVersion: bron.chainVersion,
        verifiedAt: bron.verifiedAt, independentlyVerifiable: false, projectionComplete: false }
        : bron };
  }
  function werkruimte(key, limiet, contextId) {
    const g = contexten.huidigeWerkruimte(), c = contexten.kies(key, 'work', contextId);
    if (!g || g.directie || g.alleenLezen || g.l?.rtgKey !== key ||
        !Array.isArray(g.rechten) || !c || (contextId && c.id !== contextId) ||
        !c.authorityScope?.includes('workos.command.execute'))
      return { status: 403, error: 'Een actuele zakelijke bewijsbevoegdheid is vereist.', code: 'WORK_EVIDENCE_DENIED' };
    return lees(key, limiet, e => {
      const bon = e.result?.actiebon;
      return zakelijk(e) && e.contextId === c.id && bon?.lidId === g.l.id &&
        Object.hasOwn(HANDELINGEN, bon.handeling) && g.rechten.includes(HANDELINGEN[bon.handeling].recht);
    }, { kind: 'WORKSPACE', contextId: c.id });
  }
  return { persoonlijk: (key, limiet) => lees(key, limiet, e => !zakelijk(e), { kind: 'PERSONAL' }), werkruimte };
};
