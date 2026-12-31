/* Ervaring-deel "tafel-bericht": de zaak hoort van een nieuwe tafel. Vraagt zij iets
   vooraf, dan pas als dat betaald is (./tafel-aanbetaling.js). */
'use strict';
module.exports = ({ notifySupplier, sseToSupplier, sseToOffice }) => r => {
  notifySupplier(r.supplierCode, { icon: 'table', title: 'Nieuwe reservering', body: r.customerCodename + ': ' + r.datum + ' ' + r.tijd + ', ' + r.personen + 'p' + (r.notitie ? ' · ' + r.notitie : '') + (r.perDirect ? ' · per direct' : r.lastMinute ? ' · last-minute' : ' · in bedenktijd') + (r.aanbetaling ? ' · vooraf betaald' : '') });
  sseToSupplier(r.supplierCode, 'sync', { scope: 'reserveringen' });
  sseToOffice('sync', { scope: 'orders' });
};
