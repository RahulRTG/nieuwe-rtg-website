/* Facturatie (deelmodule): wie iets hoort als een factuur geboekt is: de schermen van beide partijen,
   de melding aan het lid dat koopt, en het facturen-draaiboek. Hier wordt niets opgeslagen. De motor
   roept dit aan NA zijn save, en bij de factuur van een mens NA de commit (boekVast in ./motor.js
   zegt waarom). */
'use strict';
module.exports = (ctx) => {
  const { notify, sseToCustomer, sseToSupplier } = ctx;
  return function seinNaBoeking(f) {
    // beide partijen seinen: de verkoper en (indien lid) de koper
    if (f.verkoper.code && sseToSupplier) sseToSupplier(f.verkoper.code, 'sync', { scope: 'facturen' });
    if (f.koper.supplierCode && sseToSupplier) sseToSupplier(f.koper.supplierCode, 'sync', { scope: 'facturen' });
    if (f.koper.key) {
      if (sseToCustomer) sseToCustomer(f.koper.key, 'sync', { scope: 'facturen' });
      // De eigen save van de motor omvat de factuur en alle eerdere callerwrites.
      if (notify) (notify.alleenMelding || notify)(f.koper.key, { icon: 'rekening', title: 'Nieuwe factuur', body: f.verkoper.naam + ': € ' + f.totaal.toFixed(2), scope: 'facturen' });
    }
    // facturen-draaiboek: een RTMAIL-seintje naar beide kanten (over de rail)
    try {
      if (ctx.automatisering) ctx.automatisering.factuurGeboekt({ verkoperCode: f.verkoper.code, verkoperNaam: f.verkoper.naam,
        koperCodenaam: f.koper.codenaam, koperZaakCode: f.koper.supplierCode, nummer: f.nummer, totaal: f.totaal,
        openTot: f.betaald ? null : f.vervaldatum });
    } catch (e) {}
  };
};
