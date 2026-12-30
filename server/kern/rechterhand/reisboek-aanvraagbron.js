/* Alleen de eigenaar van Reisboek bepaalt of een bronverwijzing bestaat.
   De aanvrager en zijn actuele pas komen uit de geauthenticeerde sessie. */
'use strict';
const leven = require('../levensdossier');
module.exports = (collectie, sess, id) => {
  if (!sess || !['lifestyle', 'business'].includes(sess.tier))
    return { status: 403, error: 'Deze voorbereiding vereist toegang tot uw Reisboek.' };
  if (typeof id !== 'string' || !/^[a-f0-9]{8}$/.test(id))
    return { status: 400, error: 'Ongeldige Reisboek-verwijzing.' };
  const reis = leven.opCollectie(collectie).voor('rechterhand').leesVeld(sess.key, 'reizen').find(r => r.id === id);
  if (!reis) return { status: 404, error: 'Deze voorbereiding is niet meer beschikbaar in uw Reisboek.' };
  return { verwijzing: { soort: 'reisboek', id: reis.id } };
};
