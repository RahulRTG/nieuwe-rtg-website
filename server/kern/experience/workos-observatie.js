'use strict';

// Hergebruik de bestaande waarnemers, maar meld succes pas na de buitencommit.
// Dit is best-effort schaduwtelemetrie, niet de duurzame zakelijke ontvangst.
module.exports = ({ crypto, opslag, trustPlane }) => {
  const meting = require('./broker-meting')({ opslag, trustPlane });
  const bewijs = require('./broker-evidence')({ crypto, opslag, trustPlane });
  function onthoudWorkosObservatie(key, soort, invoer, resultaat) {
    if (!resultaat?.ok || resultaat.replay) return null;
    try {
      const p = soort === 'preview' ? resultaat.preview : opslag.previewLees(key, invoer.previewId);
      if (!p) return null;
      // Geen bevestigingscode, vrije bedoeling of overige planparameters meenemen.
      return { id: p.id, intent: p.intent, version: p.version, world: p.world,
        objectRef: p.objectRef, fingerprint: p.fingerprint, policyDecision: p.policyDecision };
    } catch (e) { return null; }
  }
  function klaar(timer, key, soort, invoer, uit, p) {
    const b = uit.body || {}, ok = uit.status === 200 && b.ok === true;
    const id = soort === 'preview' ? b.preview?.id : invoer?.idempotencyKey;
    meting.finish(timer, { ...b, status: uit.status }, ok,
      ok ? (soort === 'preview' ? 'PREVIEW_ALLOWED' : 'ACTION_EXECUTED') : (b.code || 'WORK_REQUEST_DENIED'),
      ok && id ? 'experience-' + soort + ':' + id : null);
    if (!ok || b.replay || !p) return;
    if (soort === 'preview') bewijs.preview(key, p);
    else bewijs.execute(key, p, b.objectRef, invoer.idempotencyKey);
  }
  return { start: key => { try { return meting.start(key); } catch (e) { return null; } }, onthoud: onthoudWorkosObservatie, klaar,
    mislukt: timer => meting.finish(timer, { status: 500, code: 'WORK_COMMIT_EXCEPTION' }, false, 'WORK_REQUEST_FAILED') };
};
