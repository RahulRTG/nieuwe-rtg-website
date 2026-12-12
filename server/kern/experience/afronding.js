'use strict';
const { hash, kopie } = require('./canon');

// Bereken de volledige afronding zonder de aangeleverde Experience-stand te
// muteren. De opslageigenaar past haar synchroon toe binnen zijn commitgrens.
module.exports = ({ crypto, tijd }) => (r, { actor, previewId, idemKey, fingerprint, inhoud, basisResultaat }) => {
  const p = Object.hasOwn(r.previews, previewId) && r.previews[previewId];
  const sleutel = actor + ':' + String(idemKey);
  if (!p || p.actor !== actor || p.executedAt || p.fingerprint !== fingerprint ||
      Object.hasOwn(r.idempotency, sleutel)) return null;
  const data = kopie(inhoud);
  for (const k of ['id', 'version', 'chain', 'actor', 'recordedAt', 'previousHash', 'hash']) {
    if (data && Object.hasOwn(data, k)) throw new Error('Bewijsmetadata hoort bij de Experience-opslageigenaar.');
  }
  const laatste = !r.lastEvidenceHashByActor[actor] &&
    r.evidence.slice().reverse().find(e => e.actor === actor && e.version === 2);
  const bewijs = { ...data, id: 'xee_' + crypto.randomBytes(12).toString('hex'), version: 2,
    chain: 'ACTOR', actor, recordedAt: tijd(),
    previousHash: r.lastEvidenceHashByActor[actor] || (laatste && laatste.hash) || null };
  bewijs.hash = hash(crypto, bewijs);
  const resultaat = { ...kopie(basisResultaat),
    evidence: { id: bewijs.id, hash: bewijs.hash, recordedAt: bewijs.recordedAt }, replay: false };
  const ontvangst = { previewId, fingerprint, createdAt: bewijs.recordedAt, result: kopie(resultaat) };
  return { bewijs, resultaat, sleutel, ontvangst };
};
