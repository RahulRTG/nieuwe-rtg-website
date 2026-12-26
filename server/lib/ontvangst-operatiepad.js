/* Deze duurzame ontvangsten moeten bij iedere retry actuele autorisatie en
   redactie controleren. Geen transportcache mag eerder antwoorden. */
'use strict';
const documentOperatie = require('./document-operatiepad');
const { isReisketenPad } = require('./idemsleutels-reisketen');
const paden = new Set([
  // Consent reads and revocation must resolve current source state on every retry.
  '/api/toestemming', '/api/toestemming/intrek', '/api/toestemming/relaties',
  '/api/toestemming/relatie/gevolgen', '/api/toestemming/relatie/sluit',
  // De Experience-broker bezit de ontvangst en hercontroleert context/rechten.
  '/api/experience/intent/execute',
  '/api/aanmelding/aanvraag', '/api/member/bureau/zaak/open',
  '/api/office/bank/rekening/open', '/api/werkplek/taak',
  '/api/labfonds/scheidsrechter', '/api/office/magnaat/scan',
  '/api/rtf/onboarding/teken'
]);
module.exports = pad => documentOperatie(pad) || isReisketenPad(pad) || paden.has(String(pad || '').toLowerCase().replace(/\/$/, ''));
