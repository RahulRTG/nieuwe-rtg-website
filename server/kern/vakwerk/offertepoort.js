/* Offertemutaties gebruiken dezelfde duurzame collectiepoort als boekingen.
   Meldingen volgen pas na geslaagde opslag; ze zijn geen uitvoeringsbewijs. */
'use strict';
const { laatOfferteLos } = require('../mall/aanvraag-acties');
module.exports = ctx => async (actie, actor, body, opties) => {
  if (!['offerteVraag', 'offerteAntwoord', 'offerteWeiger', 'offerteIntrek'].includes(actie)) return { status: 400, error: 'Onbekende offertehandeling.' };
  const meldingen = [];
  const r = await ctx.boekingsWerk(opties, (w, vind, agenda) => {
    const stil = { ...ctx, db: { data: w, capsVan: ctx.db.capsVan }, save() {}, findSupplier: vind, offerteAgenda: agenda };
    for (const naam of ['notify', 'notifySupplier', 'sseToCustomer', 'sseToSupplier']) stil[naam] = (...args) => meldingen.push([naam, args]);
    const uit = require('./pro')(stil)[actie](actor, body);
    if (!uit.error && ['offerteWeiger', 'offerteIntrek'].includes(actie)) {
      const o = w.vakOffertes.find(x => x.id === String((body || {}).id || '')), a = o && o.aanvraagId && laatOfferteLos(w.mallAanvragen, o);
      if (a) stil.notify(a.key, { icon: 'store', title: 'Uw aanvraag staat weer open', body: 'De offerte van ' + o.supplierName + ' gaat niet door. Uw aanvraag is weer zichtbaar voor andere zaken; u vindt haar in Mijn Mall.', scope: 'orders' });
    }
    return uit;
  }, { vakOffertes: 'lijst', mallAanvragen: 'lijst' });
  if (!r.error) for (const [naam, args] of meldingen) ctx[naam](...args);
  return r;
};
