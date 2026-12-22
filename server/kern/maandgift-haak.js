/* De maandgift van een lid gaat SAMEN MET ZIJN PAS (PRIJZEN.md par. 10.5).
   Deze haak hangt achter de afwikkeling van een bevestigde pastermijn
   (server.js, naAbonnementsbetaling) en zet daar de maandgift in gang langs
   kern/rtfos/gift-maand.js.

   TWEE REGELS:
   1. DE PASBETALING WACHT HIER NIET OP. De gift is een tweede, vrijwillige
      handeling; mislukt hij, dan is de pas nog steeds betaald. Daarom geen await
      en geen fout naar boven: wat er gebeurt, staat bij de maandgift zelf.
   2. EEN JAARTERMIJN IS TWAALF MAANDEN. Of een termijn een jaar dekt, komt uit
      het getekende aanbod (kern/commercie/contract/abonnement.js), niet uit het
      bedrag. */
'use strict';

function maandenVan(c, termijn) {
  const a = c && c.aanbod;
  if (!a || a.frequentie !== 'jaar') return 1;
  if (termijn === 1) return 12;
  return a.voorwaarden && a.voorwaarden.jaarVervolg === 'maand' ? 1 : 12;
}

function maakMaandgiftHaak({ db, accounts, gift, log }) {
  return function naPas(ctx) {
    try {
      const g = typeof gift === 'function' ? gift() : gift;
      if (!g || !g.maand || !ctx) return;
      const u = accounts && accounts.getUserById ? accounts.getUserById(ctx.accountId) : null;
      if (!u || !u.codename) return;
      const c = ((db.data && db.data.contracten) || []).find(x => x.id === ctx.contractId) || null;
      g.maand.naPasbetaling(u.codename, { contractId: ctx.contractId, termijn: ctx.termijn,
        maanden: maandenVan(c, ctx.termijn) })
        .catch(e => log && log.warn && log.warn('maandgift', String((e && e.message) || e)));
    } catch (e) {
      if (log && log.warn) log.warn('maandgift', String((e && e.message) || e));
    }
  };
}

module.exports = { maakMaandgiftHaak, maandenVan };
