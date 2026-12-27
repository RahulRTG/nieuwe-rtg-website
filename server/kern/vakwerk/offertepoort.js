/* Offertemutaties gebruiken dezelfde duurzame collectiepoort als boekingen.
   Meldingen volgen pas na geslaagde opslag; ze zijn geen uitvoeringsbewijs. */
'use strict';
module.exports = ctx => async (actie, actor, body, opties) => {
  if (!['offerteVraag', 'offerteAntwoord', 'offerteWeiger', 'offerteIntrek'].includes(actie)) return { status: 400, error: 'Onbekende offertehandeling.' };
  const meldingen = [];
  const r = await ctx.boekingsWerk(opties, (w, vind, agenda) => {
    const stil = { ...ctx, db: { data: w, capsVan: ctx.db.capsVan }, save() {}, findSupplier: vind, offerteAgenda: agenda };
    for (const naam of ['notify', 'notifySupplier', 'sseToCustomer', 'sseToSupplier']) stil[naam] = (...args) => meldingen.push([naam, args]);
    return require('./pro')(stil)[actie](actor, body);
  }, { vakOffertes: 'lijst' });
  if (!r.error) for (const [naam, args] of meldingen) ctx[naam](...args);
  return r;
};
