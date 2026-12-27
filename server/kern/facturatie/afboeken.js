/* De verkoper boekt een factuur af of herstelt zijn vergissing.
   Bevoegdheid, idempotentie en de bestaande duurzame bundel blijven behouden. */
'use strict';
module.exports = ({ store, nu, factuurSave, sseToSupplier, ctx }) => {
  /* Een openstaande factuur afboeken. Alleen de VERKOPER mag dat, want alleen
     hij weet of het geld binnen is; een koper die zijn eigen factuur op betaald
     zet, is geen betaling maar een bewering. Idempotent, en terugdraaien mag
     ook -- een vergissing hoort herstelbaar te zijn. */
  function factuurBetaald(id, verkoperCode, betaald) {
    const f = store().facturen.find(x => x.id === String(id || ''));
    if (!f) return { status: 404, error: 'Deze factuur bestaat niet.' };
    if (!verkoperCode || f.verkoper.code !== verkoperCode) {
      return { status: 403, error: 'Alleen de verkoper kan een factuur afboeken.' };
    }
    const naar = betaald !== false;
    const klaar = () => {
      factuurSave();
      if (sseToSupplier) for (const code of [f.verkoper.code, f.koper && f.koper.supplierCode]) if (code) sseToSupplier(code, 'sync', { scope: 'facturen' });
      return { status: 200, ok: true, betaald: naar };
    };
    if (f.documentSoort === 'creditnota') return { status: 409, error: 'Wikkel deze creditnota af via de oorspronkelijke factuur.' };
    /* De koper meldde dat hij heeft voldaan (./koperopgave.js) en de verkoper ziet geen geld: dan
       vervalt die melding, en mag er weer herinnerd worden. Daar wordt niets geboekt, dus het kan ook
       op een factuur die nog openstaat en op een waar Werk OS de historie van bijhoudt. */
    if (!naar && !f.betaald && f.koperVoldaanOp) { delete f.koperVoldaanOp; return klaar(); }
    if (f.afwikkelingen?.length || f.betaalregelingen?.length || f.herinneringen?.length) return { status: 409, error: 'Deze factuur heeft afwikkelingshistorie, een betaalafspraak of een herinnering. Gebruik de afwikkeling met correctiehistorie.' };
    if (!!f.betaald === naar) return { status: 200, ok: true, betaald: naar, ongewijzigd: true };
    f.betaald = naar;
    f.betaaldAt = naar ? nu() : null;
    if (!naar) delete f.koperVoldaanOp;
    return klaar();
  }

  // afboeken idem: de debiteurenlijst slaat een "betaalde" factuur over
  const factuurBetaaldVast = (id, verkoperCode, betaald) => ctx.vastleggen
    ? ctx.vastleggen.antwoord(() => factuurBetaald(id, verkoperCode, betaald))
    : Promise.resolve(factuurBetaald(id, verkoperCode, betaald));

  return { factuurBetaald, factuurBetaaldVast };
};
