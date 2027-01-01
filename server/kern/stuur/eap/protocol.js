/* EAP v1. The domain owns capabilities, authority and effects. This owner
   stores only execution envelopes. A claimed operation is NEVER executed again,
   including after a crash. Reconciliation is a read at the domain owner. */
'use strict';
const crypto = require('node:crypto');
const copy = x => JSON.parse(JSON.stringify(x));
const { canonical, binding: fingerprint, intact } = require('./contract');
const { transition } = require('./lifecycle');
const deadline = require('./deadline');
const assertRestoreReady = require('./restore-guard');
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
module.exports = ({ bewerkCollectie, resolve, now = Date.now, stepTimeoutMs = 15000, witness = null }) => {
  if (typeof bewerkCollectie !== 'function') throw new Error('EAP requires durable collection transactions');
  if (!Number.isInteger(stepTimeoutMs) || stepTimeoutMs < 1 || stepTimeoutMs > 120000)
    throw new Error('EAP step timeout must be between 1 and 120000 milliseconds');
  const step = work => deadline(work, stepTimeoutMs);
  const tx = work => bewerkCollectie({ edgeExecutions: 'kaart' }, all => work(all.edgeExecutions), { duurzaam: true });
  const visible = r => { const { owner, ...rest } = copy(r); return rest; };
  const owner = actor => { if (!actor || !actor.id) fail(401, 'Een geverifieerde identiteit is vereist.'); return actor.id; };
  function get(all, id, actor) {
    const r = Object.hasOwn(all, id) && all[id];
    if (!r || r.owner !== owner(actor)) fail(404, 'Uitvoering niet gevonden.');
    intact(r);
    return r;
  }
  const event = (r,state,reason) => transition(r,state,reason,now());
  async function adapter(r, actor) {
    const a = resolve(r.action);
    if (!a || a.contract.version !== r.version || canonical(a.contract) !== canonical(r.contract)) fail(409, 'Het actiecontract is gewijzigd. Bereid opnieuw voor.');
    const checkedAt = now();
    const allowed = await step(() => a.authorize(actor, copy(r.input))) === true;
    const observation = { decision: allowed ? 'allowed' : 'denied', checkedAt };
    if (!r.binding) r.authorization = observation;
    else await tx(all => {
      const current = get(all, r.id, actor);
      if (!current.authorization || current.authorization.checkedAt <= checkedAt)
        current.authorization = observation;
      if (!allowed && current.approvedAt != null && !current.executionHold)
        current.executionHold = { at: now(), reason: 'authority-denied' };
    });
    if(!allowed && witness && r.binding) await step(() => witness.hold(r));
    if (!allowed) fail(403, 'Uw huidige bevoegdheden staan deze actie niet toe.');
    return a;
  }
  async function prepare(actor, action, input) {
    assertRestoreReady();
    const who = owner(actor), a = resolve(action);
    if (!a) fail(404, 'Deze actie is niet aangesloten op EAP.');
    const normalized = a.normalize(copy(input == null ? null : input));
    if (JSON.stringify(normalized).length > 16000) fail(400, 'Te veel invoer.');
    const preparedAt = now();
    const recovery = witness ? { recoveryEpoch: await step(() => witness.epoch()) } : {};
    const r = { ...recovery, protocol: 1, id: crypto.randomUUID(), owner: who, action,
      version: a.contract.version, input: normalized, contract: copy(a.contract),
      state: 'prepared', revision: 1, createdAt: preparedAt, updatedAt: preparedAt, expiresAt: preparedAt + 300000,
      history: [{ state: 'prepared', at: preparedAt, reason: 'Wacht op expliciet akkoord' }], result: null, evidence: null };
    await adapter(r, actor);
    // Topology/availability validation belongs to the domain's preparation.
    await step(() => a.check(actor, copy(r)));
    await adapter(r, actor); // checks may yield across policy changes or deployments
    r.binding = fingerprint(r);
    if(witness) await step(() => witness.register(copy(r)));
    return tx(all => {
      assertRestoreReady();
      if (Object.values(all).filter(v => v.owner === who && v.state === 'prepared' && v.expiresAt > now()).length >= 8)
        fail(429, 'Er staan te veel voorstellen open. Trek eerst een voorstel in.');
      all[r.id] = r; return visible(r);
    });
  }
  async function status(actor, id) { return tx(all => visible(get(all, id, actor))); }
  async function list(actor) {
    const who = owner(actor);
    return tx(all => Object.values(all).filter(r => r.owner === who).sort((a,b) => b.createdAt-a.createdAt).slice(0,100).map(r=>{intact(r);return visible(r);}));
  }
  async function revoke(actor, id) {
    if(witness) await step(async () => witness.hold(await status(actor,id)));
    return tx(all => {
      const r = get(all, id, actor);
      if (!r.consentWithdrawal) r.consentWithdrawal = { at: now() };
      if (r.approvedAt != null && !r.executionHold)
        r.executionHold = { at: now(), reason: 'consent-withdrawn' };
      if (r.state === 'prepared') event(r, 'revoked', 'Door eigenaar ingetrokken');
      // Withdrawal is not proof of cancellation of an existing business effect.
      return visible(r);
    });
  }
  async function reconcile(actor, id) {
    const r = await status(actor, id), a = await adapter(r, actor);
    if (!['executing', 'uncertain', 'needs_review'].includes(r.state)) {
      if(witness && r.state==='succeeded') await step(() => witness.receipt(r));
      return status(actor,id);
    }
    // No claim reset, no effect call, no automatic compensation or retry.
    const proof = await step(() => a.reconcile(actor, copy(r)));
    await tx(all => {
      const current = get(all, id, actor);
      if (current.state === 'succeeded') return visible(current);
      if (proof && proof.verified === true && proof.operationId === id && proof.binding === current.binding && proof.evidence && proof.result) {
        a.validateResult(proof.result);
        current.result = copy(proof.result); current.evidence = copy(proof.evidence);
        event(current, 'succeeded', 'Uitkomst duurzaam teruggelezen bij domeineigenaar');
      } else if (current.state !== 'needs_review') {
        event(current, 'needs_review', 'Geen volledig bewijs; menselijke controle vereist, niet opnieuw uitvoeren');
      }
      return visible(current);
    });
    // Preserve a verified historical effect even if execution rights changed
    // during readback. Denied authority must not erase or undo that fact.
    if(witness) { const current = await status(actor,id); if(current.state==='succeeded') await step(() => witness.receipt(current)); }
    await adapter(r, actor);
    return status(actor, id);
  }
  async function confirm(actor, id, binding, consent) {
    assertRestoreReady();
    if (consent !== true) fail(400, 'Expliciet akkoord is vereist.');
    const snapshot = await status(actor, id), a = await adapter(snapshot, actor);
    await step(() => a.check(actor, copy(snapshot))); // fresh server checks, never trust client checks
    await adapter(snapshot, actor);
    const claimed = await tx(all => {
      assertRestoreReady();
      const r = get(all, id, actor);
      if (r.executionHold || r.consentWithdrawal) fail(409, 'Deze uitvoering is geblokkeerd; eerst domeinonderzoek.');
      if (r.state !== 'prepared') fail(409, 'Dit akkoord is al gebruikt of ingetrokken. Lees de uitvoeringsstatus.');
      if(now() < r.createdAt || now() < r.updatedAt) fail(409,'De serverklok is niet consistent. Uitvoering gepauzeerd.');
      if (r.expiresAt <= now()) { event(r,'expired','Toestemming verlopen'); return {expired:true}; }
      if (binding !== r.binding) fail(409, 'Invoer en akkoord komen niet overeen. Bereid opnieuw voor.');
      event(r, 'authorized', 'Eigenaar bevestigt de exacte invoer en contractversie');
      event(r, 'executing', 'Expliciet akkoord; eenmalige uitvoeringsclaim duurzaam vastgelegd');
      r.approvedAt = now(); return copy(r);
    });
    if(claimed.expired) fail(410,'Dit akkoord is verlopen. Bereid opnieuw voor.');
    try {
      // The adapter must enforce authority again at the actual mutation boundary.
      await adapter(claimed, actor); // the durable claim may have waited on a database lock
      assertRestoreReady();
      if(witness) await step(() => witness.dispatch(copy(claimed)));
      await step(() => a.execute(actor, claimed));
      return await reconcile(actor, id);
    } catch (e) {
      // Even if recording uncertainty fails, the durable claim remains. Never
      // report success and never release that claim for another execution.
      await tx(all => {
        const r = get(all, id, actor);
        if (r.state === 'executing') event(r, 'uncertain', 'Uitkomst onderbroken; eerst reconciliatie');
      });
      const current = await status(actor, id);
      if (current.state === 'succeeded' && (e.status || witness)) throw e;
      return current;
    }
  }
  return Object.freeze({ prepare, confirm, reconcile, revoke, status, list });
};
