'use strict';
const { kopie } = require('./canon');

/* Eén bewijs-/ontvangstafronding voor alle brokeradapters. De aanroeper
   bezit de commit die ook het domeineffect bevat. */
module.exports = ({ opslag }) => (key, p, idemKey, uitgevoerd) => {
  if (!uitgevoerd || uitgevoerd.error)
    return uitgevoerd || { error: 'De runtime kon de actie niet uitvoeren.', status: 500, code: 'EXECUTION_FAILED' };
  const at = opslag.tijd(), objectRef = kopie(uitgevoerd.objectRef || p.objectRef);
  const result = opslag.actieAfronden(key, p.id, idemKey, p.fingerprint, {
    type: 'ExperienceActionExecuted', intent: { id: p.intent, version: p.version },
    runtime: p.runtime, previewId: p.id, idempotencyKey: idemKey,
    world: p.world, contextId: p.contextId, objectRef,
    policyDecision: p.policyDecision, confirmation: { confirmed: true, at },
    result: kopie(uitgevoerd.result || {})
  }, { ok: true, intent: p.intent, ...(uitgevoerd.result || {}), objectRef,
    ...(p.intent === 'workos.command.execute' ? { contextId: p.contextId } : {}) });
  if (!result && p.intent === 'workos.command.execute')
    throw new Error('Zakelijke uitvoering zonder gezamenlijke ontvangst moet worden teruggedraaid.');
  return result || { error: 'De actie kon niet atomair worden afgerond.', status: 500, code: 'FINALIZATION_FAILED' };
};
