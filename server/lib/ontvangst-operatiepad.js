/* Deze duurzame ontvangsten moeten bij iedere retry actuele autorisatie en
   redactie controleren. Geen transportcache mag eerder antwoorden. */
'use strict';
const documentOperatie = require('./document-operatiepad');
const { isReisketenPad } = require('./idemsleutels-reisketen');
const paden = new Set([
  // De Experience-broker bezit de ontvangst en hercontroleert context/rechten.
  '/api/experience/intent/execute',
  // Een gastbetaalbewijs vraagt bij elke herhaling een actuele accountsessie.
  '/api/gast/betaal',
  // Boekingsbetaling en annulering herlezen gezag, claim en Pay-ontvangst.
  '/api/booking/pay', '/api/annuleer', '/api/supplier/booking/status',
  '/api/aanmelding/aanvraag', '/api/member/bureau/zaak/open',
  '/api/office/bank/rekening/open', '/api/werkplek/taak',
  '/api/labfonds/scheidsrechter', '/api/office/magnaat/scan',
  '/api/rtf/onboarding/teken'
]);
module.exports = pad => documentOperatie(pad) || isReisketenPad(pad) || paden.has(String(pad || '').toLowerCase().replace(/\/$/, ''));
