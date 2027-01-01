/* EAP beoordeelt actor, toestemming en duurzame toestand bij ieder verzoek.
   Een generieke antwoordcache mag een eerder akkoord niet opnieuw afspelen.
   Domeindeellijst van idemsleutels-nooit-routes; geen uitvoeringsbevoegdheid. */
'use strict';
module.exports = {
  'POST /api/member/doe/eap/prepare':
    'nieuwe intentie, eigen duurzame binding; geen oud akkoord hergebruiken',
  'POST /api/member/doe/eap/confirm':
    'actor en akkoord opnieuw toetsen; replay blijft 409, geen gecachet succes',
  'POST /api/member/doe/eap/status':
    'actuele duurzame toestand en actorgrens opnieuw lezen',
  'POST /api/member/doe/eap/reconcile':
    'actueel domeinbewijs beoordelen; oud antwoord is geen herstelbewijs',
  'POST /api/member/doe/eap/revoke':
    'intrekking duurzaam bewaren; actor en toestand opnieuw toetsen',
  'POST /api/member/doe/eap/list':
    'actuele eigen uitvoeringen lezen; geen oude open voorstellen herhalen'
};
