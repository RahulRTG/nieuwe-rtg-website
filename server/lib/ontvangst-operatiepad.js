/* Deze duurzame ontvangsten moeten bij iedere retry actuele autorisatie en
   redactie controleren. Geen transportcache mag eerder antwoorden. */
'use strict';
const documentOperatie = require('./document-operatiepad');
const { isReisketenPad } = require('./idemsleutels-reisketen');
// Deze transportontvangsten worden pas na de actuele gastdeur hervat.
const gastPaden = new Set([
  '/api/gast/tafel', '/api/gast/aanschuiven', '/api/gast/kaart',
  '/api/gast/concierge', '/api/gast/bestel', '/api/gast/rekening',
  '/api/gast/waarom', '/api/gast/verdeel', '/api/gast/fooi',
  '/api/gast/logboek', '/api/gast/band', '/api/gast/verzoek/soorten',
  '/api/gast/verzoek', '/api/gast/verzoek/intrekken'
]);
const padVan = pad => String(pad || '').toLowerCase().replace(/\/$/, '');
const paden = new Set([
  // Link inspection must re-read source state and session even with a retry key.
  '/api/link/los',
  // The account owner rechecks continuity source/session/revocation on every retry.
  '/api/ik/workspace/continuity/prepare', '/api/ik/workspace/continuity/offer',
  '/api/ik/workspace/continuity/accept', '/api/ik/workspace/continuity/inspect',
  '/api/ik/workspace/continuity/read', '/api/ik/workspace/continuity/status',
  '/api/ik/workspace/continuity/revoke', '/api/ik/workspace/continuity/list',
  '/api/ik/workspace/continuity/review',
  // Consent reads and revocation must resolve current source state on every retry.
  '/api/toestemming', '/api/toestemming/intrek', '/api/toestemming/relaties',
  '/api/toestemming/relatie/gevolgen', '/api/toestemming/relatie/sluit',
  // De Experience-broker bezit de ontvangst en hercontroleert context/rechten.
  '/api/experience/intent/execute',
  // Betalen houdt zijn eigen duurzame domeinontvangst en actuele gastdeur.
  '/api/gast/betaal',
  // Boekingsbetaling en annulering herlezen gezag, claim en Pay-ontvangst.
  '/api/booking/pay', '/api/annuleer', '/api/supplier/booking/status',
  '/api/aanmelding/aanvraag', '/api/member/bureau/zaak/open',
  '/api/office/bank/rekening/open', '/api/werkplek/taak',
  '/api/labfonds/scheidsrechter', '/api/office/magnaat/scan',
  '/api/rtf/onboarding/teken'
]);
module.exports = pad => documentOperatie(pad) || isReisketenPad(pad) || paden.has(padVan(pad)) || gastPaden.has(padVan(pad));
module.exports.naGastToegang = pad => gastPaden.has(padVan(pad));
