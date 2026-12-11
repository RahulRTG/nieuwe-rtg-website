/* Selectie en integriteitscontrole van het bestaande actorbewijs.
   De opslag-eigenaar verzorgt initialisatie; deze laag voegt geen bewijs toe. */
'use strict';
const { hash, kopie } = require('./canon');
module.exports = ({ experienceWortel, actor, crypto, tijd }) => {
  function bewijsVoor(key, limiet) {
    return bewijsSelectieVoor(key, limiet, () => true).evidence;
  }
  function bewijsSelectieVoor(key, limiet, toegestaan) {
    const n = Math.min(100, Math.max(1, Number(limiet) || 25));
    const eigenBewijs = experienceWortel().evidence.filter(e => e.actor === actor(key));
    const zichtbaar = eigenBewijs.filter(toegestaan);
    return { evidence: zichtbaar.slice(-n).map(kopie), count: zichtbaar.length,
      filtered: zichtbaar.length !== eigenBewijs.length };
  }

  function bewijsIntegriteitVoor(key) {
    const wie = actor(key), r = experienceWortel(), actorBewijs = r.evidence.filter(e => e.actor === wie);
    let vorigV2 = r.evidenceCheckpointByActor[wie] || null, gezienV2 = false;
    const checkpoint = !!vorigV2;
    for (const e of actorBewijs) {
      const body = kopie(e), ontvangen = body.hash;
      delete body.hash;
      if (!ontvangen || hash(crypto, body) !== ontvangen)
        return { status: 'INVALID', valid: false, actor: wie, count: actorBewijs.length,
          failedEvidenceId: e.id || null, reason: 'HASH_MISMATCH' };
      if (e.version === 2) {
        if (e.previousHash !== vorigV2)
          return { status: 'INVALID', valid: false, actor: wie, count: actorBewijs.length,
            failedEvidenceId: e.id || null, reason: 'CHAIN_MISMATCH' };
        gezienV2 = true; vorigV2 = ontvangen;
      }
    }
    if (r.lastEvidenceHashByActor[wie] && r.lastEvidenceHashByActor[wie] !== vorigV2)
      return { status: 'INVALID', valid: false, actor: wie, count: actorBewijs.length,
        failedEvidenceId: null, reason: 'HEAD_MISMATCH' };
    return { status: actorBewijs.length ? (checkpoint ? 'VERIFIED_FROM_CHECKPOINT' : 'VERIFIED')
      : (checkpoint ? 'VERIFIED_FROM_CHECKPOINT' : 'EMPTY'),
      valid: true, actor: wie, count: actorBewijs.length,
      chainVersion: gezienV2 ? 2 : (actorBewijs.length ? 1 : null), headHash: vorigV2,
      checkpointed: checkpoint, verifiedAt: tijd() };
  }

  return { bewijsVoor, bewijsSelectieVoor, bewijsIntegriteitVoor };
};
