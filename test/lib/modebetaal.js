/* Een modebezorging BETALEN zoals de ledenapp het doet: eerst noemt de server het
   bedrag (409 BEVESTIG_BEDRAG), daarna bevestigt het lid precies dat bedrag en wordt
   er via RTG Pay betaald (server/kern/modebezorg/betaling.js). */
'use strict';
module.exports = async function modeBetaal(post, body, lid) {
  const vraag = await post('/api/mode/bezorg/aanvraag', body, lid);
  if (vraag.status !== 409 || vraag.body.code !== 'BEVESTIG_BEDRAG') return vraag;
  return post('/api/mode/bezorg/aanvraag', { ...body, totaal: vraag.body.totaal }, lid);
};
