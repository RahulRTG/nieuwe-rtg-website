/* De enige muterende weg vanuit het Experience Plane. De broker kent geen
   domeinopslag: hij resolveert intent, context, authority, policy, bevestiging
   en idempotentie en roept daarna precies één runtime-adapter aan. */
'use strict';
const { hash, kopie } = require('./canon');
const registry = require('./intent-registry');
const { veiligGelijk } = require('../util');

function fout(error, status, code, extra) { return { error, status, code, ...(extra || {}) }; }

module.exports = function maakBroker({ crypto, opslag, projecteer, contexten, kern, commit, commitAttention = commit, network, trustPlane }) {
  const meting = require('./broker-meting')({ trustPlane, opslag });
  const evidence = require('./broker-evidence')({ trustPlane, opslag, crypto });
  const rondAf = require('./broker-afronden')({ opslag });
  const uitvoeringslot = require('./broker-uitvoeringslot')({ actor: opslag.actor });
  const { contextVoor, bevoegd, velden } = require('./broker-grenzen')({ contexten });
  const verlopen = p => {
    const einde = Date.parse(p.expiresAt), nu = Date.parse(opslag.tijd());
    return !Number.isFinite(einde) || !Number.isFinite(nu) || einde <= nu;
  };
  const workos = require('./broker-workos')({ crypto, kern, opslag, contexten, contextVoor, bevoegd });
  const handlers = {
    [workos.INTENT]: workos.handler,
    'attention.acknowledge': require('./action-attention')({ projecteer, opslag }),
    'schedule.item.create': require('./action-schedule')({ kern }),
    'network.plan.save': require('./action-network')({ kern, network })
  };
  for (const action of Object.keys(require('../living-world/actions').definitions)) {
    handlers['living-world.' + action] = require('./action-living-world')({ kern, action });
  }
  const herbevestig = (key, idemKey, fingerprint) => opslag.idemBevestig(key, idemKey, fingerprint)
    || fout('Het eerdere resultaat kon niet worden herbevestigd.', 409, 'IDEMPOTENCY_CONFLICT');
  const commitVoor = intent => intent === workos.INTENT ? workos.commit : intent === 'attention.acknowledge' ? commitAttention : commit;

  function previewIntern(key, invoer, economicPrincipalRef) {
    const b = invoer || {}, definition = registry.haal(b.intent, b.version);
    if (!definition) return fout('Onbekende of verouderde intentie.', 400, 'UNKNOWN_INTENT');
    const parameters = b.parameters || {};
    const world = String(b.world || parameters.world || '').toLowerCase();
    if (!definition.worlds.includes(world))
      return fout('Deze intentie is in deze wereld niet beschikbaar.', 403, 'WORLD_NOT_ALLOWED');
    const ontbreekt = velden(definition, parameters); if (ontbreekt) return ontbreekt;
    const context = contextVoor(key, world, b.contextId); if (context.error) return context;
    const geenGezag = bevoegd(context, definition); if (geenGezag) return geenGezag;
    const handler = handlers[definition.id];
    if (!handler) return fout('De runtime voor deze intentie is niet beschikbaar.', 503, 'RUNTIME_UNAVAILABLE');
    const voorbereid = handler.prepare({ key, world, context, parameters, economicPrincipalRef });
    if (!voorbereid || voorbereid.error)
      return voorbereid || fout('De actie kon niet worden voorbereid.', 500, 'PREVIEW_FAILED');

    const createdAt = opslag.tijd();
    const fingerprint = hash(crypto, { intent: definition.id, version: definition.version,
      world, contextId: context.id, economicPrincipalRef: economicPrincipalRef || null,
      parameters: voorbereid.parameters });
    const policy = voorbereid.policy || {};
    const policyDecision = {
      decisionId: 'xpd_' + hash(crypto, { fingerprint, policy }).slice(0, 24),
      policyId: policy.policyId || 'policy:experience-default',
      policyVersion: policy.version || 'v1', inputHash: fingerprint,
      decision: policy.decision || 'DENY', reasonCodes: kopie(policy.reasonCodes || []),
      actor: opslag.actor(key), timestamp: createdAt
    };
    if (!String(policyDecision.decision).startsWith('ALLOW'))
      return fout('De geldende policy staat deze actie niet toe.', 403, 'POLICY_DENIED', { policyDecision });
    const expiresAt = new Date(Date.parse(createdAt) + 5 * 60000).toISOString();
    const p = {
      id: 'xpv_' + crypto.randomBytes(12).toString('hex'),
      intent: definition.id, version: definition.version, runtime: definition.runtime,
      world, contextId: context.id, parameters: kopie(voorbereid.parameters),
      economicPrincipalRef: economicPrincipalRef || null,
      objectRef: kopie(voorbereid.objectRef || null), fingerprint, createdAt, expiresAt,
      policyDecision, confirmation: kopie(voorbereid.confirmation),
      consequence: kopie(voorbereid.consequence)
    };
    opslag.previewZet(key, p);
    if (p.intent !== workos.INTENT) evidence.preview(key, p);
    return { ok: true, preview: p };
  }

  function executeIntern(key, invoer) {
    const b = invoer || {}, idemKey = String(b.idempotencyKey || '');
    if (!/^[a-zA-Z0-9._:-]{8,120}$/.test(idemKey))
      return fout('Een geldige idempotencyKey van minimaal acht tekens is verplicht.', 400, 'IDEMPOTENCY_REQUIRED');
    const eerder = opslag.idemLees(key, idemKey);
    if (eerder) {
      const denied = workos.voorReplay(key, eerder); if (denied) return denied;
      const herhaal = () => commitVoor(eerder.result.intent)(() => herbevestig(key, idemKey, eerder.fingerprint));
      if (eerder.previewId === b.previewId) return herhaal();
      const ander = opslag.previewLees(key, String(b.previewId || ''));
      if (!ander || !veiligGelijk(eerder.fingerprint, ander.fingerprint))
        return fout('Deze idempotencyKey hoort al bij een andere actie.', 409, 'IDEMPOTENCY_CONFLICT');
      return herhaal();
    }
    const p = opslag.previewLees(key, String(b.previewId || ''));
    if (!p) return fout('Deze preview bestaat niet of hoort niet bij deze gebruiker.', 404, 'PREVIEW_NOT_FOUND');
    if (p.executedAt)
      return fout('Deze preview is al uitgevoerd. Gebruik dezelfde idempotencyKey.', 409, 'PREVIEW_USED');
    if (verlopen(p))
      return fout('Deze preview is verlopen; bekijk de actie opnieuw.', 409, 'PREVIEW_EXPIRED');
    if (p.confirmation && p.confirmation.required && b.confirmed !== true)
      return fout('Menselijke bevestiging ontbreekt.', 409, 'CONFIRMATION_REQUIRED');
    const definition = registry.haal(p.intent, p.version);
    const handler = definition && handlers[definition.id];
    if (!definition || !handler)
      return fout('De runtime voor deze preview bestaat niet meer.', 409, 'RUNTIME_CHANGED');
    const context = contextVoor(key, p.world, p.contextId); if (context.error) return context;
    const geenGezag = bevoegd(context, definition); if (geenGezag) return geenGezag;

    const resultaat = commitVoor(p.intent)(() => {
      // Herlees binnen de commit. De opslagbundel is op zichzelf geen slot;
      // execute bewaakt gelijktijdigheid binnen deze brokerinstantie.
      const replay = opslag.idemLees(key, idemKey);
      if (replay) return veiligGelijk(replay.fingerprint, p.fingerprint)
        ? herbevestig(key, idemKey, p.fingerprint)
        : fout('Deze sleutel hoort bij een andere actie.', 409, 'IDEMPOTENCY_CONFLICT');
      const current = opslag.previewLees(key, p.id);
      if (!current || current.executedAt)
        return fout('Deze preview is al uitgevoerd.', 409, 'PREVIEW_USED');
      if (verlopen(current))
        return fout('Deze preview is verlopen.', 409, 'PREVIEW_EXPIRED');
      const activeContext = contextVoor(key, p.world, p.contextId);
      if (activeContext.error) return activeContext;
      const denied = bevoegd(activeContext, definition); if (denied) return denied;
      const uitgevoerd = handler.execute({ key, context: activeContext, preview: current,
        economicPrincipalRef: p.economicPrincipalRef });
      const afronden = uit => rondAf(key, p, idemKey, uit);
      return uitgevoerd && typeof uitgevoerd.then === 'function' ? uitgevoerd.then(afronden) : afronden(uitgevoerd);
    });
    const naCommit = uit => {
      if (uit && uit.ok && !uit.replay && p.intent !== workos.INTENT) evidence.execute(key, p, uit.objectRef, idemKey);
      return uit;
    };
    return resultaat && typeof resultaat.then === 'function' ? resultaat.then(naCommit) : naCommit(resultaat);
  }

  function preview(key, invoer, economicPrincipalRef) {
    const timer = meting.start(key);
    try {
      const result = previewIntern(key, invoer, economicPrincipalRef), ok = !!(result && result.ok);
      meting.finish(timer, result, ok, ok ? 'PREVIEW_ALLOWED' : ((result && result.code) || 'PREVIEW_DENIED'),
        ok ? 'experience-preview:' + result.preview.id : null);
      return result;
    } catch (e) {
      meting.finish(timer, { status: 500, code: 'PREVIEW_EXCEPTION' }, false, 'PREVIEW_FAILED');
      throw e;
    }
  }

  async function execute(key, invoer) {
    const timer = meting.start(key);
    try {
      const result = await uitvoeringslot(key, invoer, () => executeIntern(key, invoer)), ok = !!(result && result.ok);
      const idemKey = invoer && invoer.idempotencyKey;
      meting.finish(timer, result, ok, ok ? 'ACTION_EXECUTED' : ((result && result.code) || 'ACTION_DENIED'),
        ok && idemKey ? 'experience-execute:' + idemKey : null);
      return result;
    } catch (e) {
      meting.finish(timer, { status: 500, code: 'EXECUTION_EXCEPTION' }, false, 'ACTION_FAILED');
      throw e;
    }
  }

  return { preview, execute, registry: registry.publiek,
    previewBinnenWerkruimte: (key, b) => workos.preview(key, b, previewIntern),
    executeBinnenWerkruimte: (key, b) => workos.execute(key, b, executeIntern) };
};
