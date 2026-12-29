/* De gedeelde dispatch voor collecties met een bewezen mergecontract.

   Zowel een requestcommit als de LISTEN/poll-leeskant moet exact dezelfde
   betekenis gebruiken. Twee losse lijsten zouden bij de eerste nieuwe
   meetcollectie weer uiteenlopen en kunnen dan readiness sluiten. */
'use strict';

const { voegSpoorSamen } = require('./verzoeksporen');
const { voegKostenSamen } = require('./verzoekmeters');
const { voegRtgaiSamen } = require('./verzoekrtgai');
const { voegSchaduwSamen } = require('./verzoekschaduw');
const directpay = require('./verzoekdirectpay');
const { mergeSecurity, mergeActiviteit } = require('./verzoekinlog');
const { voegBewijsSamen } = require('./verzoekbewijs');
const { voegScannerSamen } = require('./verzoekscanner');
const { voegKortingSamen } = require('./verzoekkorting');

/* `bekend` komt van een vastlegging, en geeft de basis zoals de database haar kende (./verzoekbasis.js). Wie alleen
   inleest heeft hem niet: voor het bewijs geldt daar wat de ander vastlegde, en botst er niets. */
function voegBijzonderSamen(sleutel, basis, ons, hun, bekend) {
  if (sleutel === 'securityLog') return mergeSecurity(basis, ons, hun);
  if (sleutel === 'supplierActivity') return mergeActiviteit(basis, ons, hun);
  if (sleutel === 'kosten') return voegKostenSamen(basis, ons, hun);
  if (sleutel === 'rtgai') return voegRtgaiSamen(basis, ons, hun);
  if (sleutel === 'av') return voegScannerSamen(basis, ons, hun);
  if (sleutel === 'etenKortingGebruik') return voegKortingSamen(basis, ons, hun);
  if (sleutel === 'schaduwregels') return voegSchaduwSamen(basis, ons, hun);
  if (sleutel === 'trustEvidence' && bekend) return voegBewijsSamen(bekend(), ons, hun);
  if (sleutel === 'directBetalingen') return directpay.betalingen(basis, ons, hun);
  if (sleutel === 'directOntvangsten' && ons && hun) return directpay.ontvangsten(basis, ons, hun);
  return voegSpoorSamen(sleutel, basis, ons, hun);
}

module.exports = { voegBijzonderSamen };
