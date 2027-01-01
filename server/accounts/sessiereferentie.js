/* Interne livenessreferentie voor een eerder geverifieerde sessie. Geen token,
   geen credential en nooit autorisatie van een verzoek. Alleen de accounteigenaar
   mag deze referentie opslaan; clientinvoer mag hier niet als bewijs dienen. */
'use strict';
const kluis = require('./kluis');
const signaal = require('../kern/intreksignaal');
const { sessieDelen } = require('./tokenvorm');
const { voorGrens, uitgezet } = require('./sessiegrens');
const SID = /^[A-Za-z0-9_-]{12}$/;
const fields = ['version', 'accountId', 'sid', 'issuedAt', 'expiresAt', 'fingerprint', 'revocationHash'];
function geldig(r) {
  return r && typeof r === 'object' && !Array.isArray(r) &&
    Object.keys(r).length === fields.length && Object.keys(r).every(k => fields.includes(k)) &&
    r.version === 1 && Number.isSafeInteger(r.accountId) && r.accountId > 0 &&
    typeof r.sid === 'string' && SID.test(r.sid) &&
    Number.isSafeInteger(r.issuedAt) && r.issuedAt > 0 &&
    Number.isSafeInteger(r.expiresAt) && r.expiresAt > r.issuedAt &&
    typeof r.fingerprint === 'string' && /^[a-f0-9]{64}$/.test(r.fingerprint) &&
    typeof r.revocationHash === 'string' && /^[a-f0-9]{32}$/.test(r.revocationHash);
}
module.exports = ({ verifyToken, getUserById, tokenSleutelsIngetrokken, sessieIngetrokken }) => {
  function maakSessiereferentie(token) {
    const user = verifyToken(token);
    if (!user) return null;
    const [id, exp, issued, sid] = sessieDelen(Buffer.from(token.split('.')[0], 'base64url').toString()) || [];
    const ref = { version: 1, accountId: Number(id), sid, issuedAt: Number(issued), expiresAt: Number(exp),
      fingerprint: signaal.vingerVanToken(token), revocationHash: kluis.sign(token) };
    return geldig(ref) && ref.accountId === user.id ? ref : null;
  }
  async function controleerSessiereferentie(input) {
    if (!geldig(input)) return false;
    const ref = { ...input };
    try {
      // Ook na herstart en zonder Redis uit de bestaande duurzame bron lezen.
      if (process.env.DATABASE_URL || process.env.PG_URL || process.env.REDIS_URL)
        await signaal.controleerVingerGedeeld(ref.fingerprint, ref.sid);
      return sessiereferentieActueel(ref);
    } catch (_) { return false; }
  }
  // Synchrone hercontrole aan de effectgrens. Dit vervangt de verse gedeelde
  // lezing hierboven niet; de aanroeper mag daartussen geen referentie wisselen.
  function sessiereferentieActueel(ref) {
    if (!geldig(ref)) return false;
    try {
      const user = getUserById(ref.accountId);
      return !!user && ref.expiresAt > Date.now() && !voorGrens(user, ref.issuedAt) && !uitgezet(user) &&
        !tokenSleutelsIngetrokken(ref.fingerprint, ref.revocationHash) && !sessieIngetrokken(ref.sid);
    } catch (_) { return false; }
  }
  return { maakSessiereferentie, controleerSessiereferentie, sessiereferentieActueel };
};
