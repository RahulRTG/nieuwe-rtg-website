'use strict';
const { hash } = require('./canon');

/* Interne adapter, nog niet in het publieke intentregister. werkContext levert
   uitsluitend de door de WorkOS-poort gebonden context BINNEN de gezamenlijke
   commit. De broker blijft eigenaar van preview, menselijke bevestiging en
   ontvangst. Deze adapter voert geen HTTP-request en geen eigen commit uit. */
module.exports = ({ crypto, bedrijfVoor, werkContext }) => {
  const fout = (error, status = 403, code = 'WORK_CONTEXT_REQUIRED') => ({ error, status, code });
  function gebonden(key, context) {
    const g = werkContext();
    if (!g || !g.w || !g.l || g.l.rtgKey !== key || g.directie ||
        !context || context.world !== 'work' ||
        context.bindings?.workspace?.id !== g.w.code ||
        context.bindings?.membership?.id !== g.l.id ||
        !context.authorityScope?.includes('workos.command.execute')) return null;
    return g;
  }
  const vingerafdruk = p => hash(crypto, { id: p.id, werkruimte: p.werkruimte,
    handeling: p.handeling, velden: p.velden, recht: p.recht, lidId: p.lidId,
    door: p.door, bedoeling: p.bedoeling, samenvatting: p.samenvatting, raakt: p.raakt, at: p.at });
  function prepare({ key, world, context, parameters }) {
    const g = gebonden(key, context);
    if (!g || world !== 'work') return fout('Een actuele zakelijke werkcontext is vereist.');
    const runtime = bedrijfVoor()?.werkCommand;
    if (!runtime) return fout('De bestaande WorkOS-commandoruntime ontbreekt.', 503, 'RUNTIME_UNAVAILABLE');
    if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters))
      return fout('Geef één ondersteund zakelijk voorstel.', 400, 'INVALID_INPUT');
    const tekst = typeof parameters.bedoeling === 'string' &&
      Object.keys(parameters).every(k => k === 'bedoeling');
    const regel = typeof parameters.regelsVersie === 'string' && parameters.regelVoorstel &&
      typeof parameters.regelVoorstel === 'object' && !Array.isArray(parameters.regelVoorstel) &&
      Object.keys(parameters).every(k => k === 'regelsVersie' || k === 'regelVoorstel');
    if (!tekst && !regel)
      return fout('Kies een bedoeling of een versiegebonden regelvoorstel, niet beide.', 400, 'INVALID_INPUT');
    const uit = runtime.maakVoorstel(g, tekst ? { bedoeling: parameters.bedoeling } :
      { regelsVersie: parameters.regelsVersie, regelVoorstel: parameters.regelVoorstel });
    if (uit.status === 200 && !uit.body.plan)
      return fout('Geen ondersteunde werkhandeling herkend.', 400, 'WORK_NO_COMMAND');
    if (uit.status !== 200 || !uit.body.plan)
      return fout(uit.body.error || 'Geen ondersteunde werkhandeling herkend.', uit.status === 200 ? 400 : uit.status, 'WORK_PREVIEW_DENIED');
    const p = uit.body.plan, plan = g.w.handelplannen[p.id];
    return { ok: true,
      parameters: { planId: p.id, confirmationToken: p.bevestiging, planHash: vingerafdruk(plan) },
      objectRef: { domain: 'work', type: 'command-plan', id: p.id },
      policy: { decision: 'ALLOW_WITH_CONFIRMATION', policyId: 'policy:workos-command', version: 'v1',
        reasonCodes: ['CURRENT_WORKSPACE_MEMBERSHIP', 'CURRENT_WORKOS_RIGHT'] },
      confirmation: { required: true, text: p.samenvatting },
      consequence: { changesDomainTruth: true, changesExperienceState: false,
        createsFinancialCommitment: false, reversible: false, notificationSent: false } };
  }
  function executeWorkos({ key, context, preview }) {
    const g = gebonden(key, context);
    if (!g) return fout('De zakelijke werkcontext is niet meer geldig.');
    const p = preview && preview.parameters, plannen = g.w.handelplannen;
    const plan = p && plannen && Object.hasOwn(plannen, p.planId) ? plannen[p.planId] : null;
    if (!plan || vingerafdruk(plan) !== p.planHash)
      return fout('Het zakelijke voorstel is gewijzigd of verbruikt. Beoordeel een nieuw voorstel.', 409, 'WORK_PLAN_CHANGED');
    const runtime = bedrijfVoor()?.werkCommand;
    if (!runtime) return fout('De bestaande WorkOS-commandoruntime ontbreekt.', 503, 'RUNTIME_UNAVAILABLE');
    const uit = runtime.voerOpdrachtUit(g, { planId: p.planId, bevestiging: p.confirmationToken });
    if (uit.status !== 200) return fout(uit.body.error, uit.status, 'WORK_EXECUTION_DENIED');
    const bon = uit.body.actiebon;
    return { ok: true, objectRef: { domain: 'work', type: bon.resultaat.soort, id: bon.resultaat.id },
      result: { actiebon: bon, resultaat: uit.body.resultaat } };
  }
  return { prepare, execute: executeWorkos };
};
