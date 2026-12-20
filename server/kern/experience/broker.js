/* De enige muterende weg vanuit het Experience Plane. De broker kent geen
   domeinopslag: hij resolveert intent, context, authority, policy, bevestiging
   en idempotentie en roept daarna precies één runtime-adapter aan. */
'use strict';
const registry = require('./intent-registry');
const authority = require('./broker-authority');
const { veiligGelijk } = require('../util');

function fout(error, status, code, extra) { return { error, status, code, ...(extra || {}) }; }

module.exports = function maakBroker({ crypto, opslag, projecteer, contexten, kern, commit, commitAttention = commit, network, trustPlane }) {
  const meting = require('./broker-meting')({ trustPlane, opslag });
  const evidence = require('./broker-evidence')({ trustPlane, opslag, crypto });
  const rondAf = require('./broker-afronden')({ opslag });
  const uitvoeringslot = require('./broker-uitvoeringslot')({ actor: opslag.actor });
  const { contextVoor, bevoegd } = require('./broker-grenzen')({ contexten });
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

  // WorkOS krijgt gezag uitsluitend uit de door zijn opslagpoort gebonden
  // werkcontext. Persoonlijke intenties blijven het actuele routebeleid lezen.
  const controleerGezag = (intent, routeBeleid, key) => intent === workos.INTENT
    ? workos.gezag(key) : authority.check(intent, routeBeleid);
  const previewIntern = require('./broker-preview')({ crypto, opslag, contexten, handlers,
    evidence: { preview: (key, p) => { if (p.intent !== workos.INTENT) evidence.preview(key, p); } },
    controleerGezag });

  function executeIntern(key, invoer, routeBeleid) {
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
    /* alleen een eigen `confirmed`: een die ERBIJ hangt aan Object.prototype, als gewoon veld of als
       getter, bevestigt niets. De execute-route (routes/experience.js) geeft alleen een eigen body door. */
    if (p.confirmation && p.confirmation.required && !(Object.hasOwn(b, 'confirmed') && b.confirmed === true))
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
      const domeinDicht = controleerGezag(definition.id, routeBeleid, key); if (domeinDicht) return domeinDicht;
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

  function preview(key, invoer, economicPrincipalRef, routeBeleid) {
    const timer = meting.start(key);
    try {
      const result = previewIntern(key, invoer, economicPrincipalRef, routeBeleid), ok = !!(result && result.ok);
      meting.finish(timer, result, ok, ok ? 'PREVIEW_ALLOWED' : ((result && result.code) || 'PREVIEW_DENIED'),
        ok ? 'experience-preview:' + result.preview.id : null);
      return result;
    } catch (e) {
      meting.finish(timer, { status: 500, code: 'PREVIEW_EXCEPTION' }, false, 'PREVIEW_FAILED');
      throw e;
    }
  }

  async function execute(key, invoer, routeBeleid) {
    const timer = meting.start(key);
    try {
      const result = await uitvoeringslot(key, invoer, () => executeIntern(key, invoer, routeBeleid)), ok = !!(result && result.ok);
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
