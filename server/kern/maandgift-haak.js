/* De maandgift van een lid gaat SAMEN MET ZIJN PAS (PRIJZEN.md par. 10.5).
   Deze haak hangt achter de afwikkeling van een bevestigde pastermijn
   (server.js, naAbonnementsbetaling -> kern.pasAfgewikkeld) en zet daar de
   maandgift in gang langs kern/rtfos/gift-maand.js.

   DRIE REGELS:
   1. EEN MISLUKTE GIFT RAAKT DE PASBETALING NIET. Er wordt wel OP GEWACHT, want
      in PostgreSQL hoort de gift in dezelfde requestcommit als de afwikkeling:
      zonder wachten sluit die, en landt de gift in een dode kopie. Wachten kost
      weinig: er wordt alleen uit het saldo geboekt, nooit bijgeladen.
   2. EEN JAARTERMIJN IS TWAALF MAANDEN. Of een termijn een jaar dekt, komt uit
      het getekende aanbod (kern/commercie/contract/abonnement.js), niet uit het
      bedrag.
   3. WORDT EEN TERMIJN OVERGESLAGEN, DAN HOORT HET LID DAT. Een keer per
      termijn, met de reden, op de eigen sleutel van het lid. Een gelukte gift
      staat al in zijn RTG Pay-overzicht en krijgt hier geen bericht. */
'use strict';

const { termijn, tussen } = require('./commercie/contract/abonnement');

function berichtVan(r) {
  return { icon: 'pay', scope: 'pay', title: 'Je maandgift is overgeslagen',
    body: r.bedrag + ' aan de RTFoundation in ' + r.stad + ' is deze termijn niet gegeven. ' + r.reden +
      ' Je hoeft niets te doen: we halen dit niet in.' };
}

function maakMaandgiftHaak({ contractVan, accounts, gift, log, meld }) {
  return async function naPas(ctx) {
    try {
      const g = typeof gift === 'function' ? gift() : gift;
      if (!g || !g.maand || !ctx) return;
      const u = accounts && accounts.getUserById ? accounts.getUserById(ctx.accountId) : null;
      if (!u || !u.codename) return;
      const c = typeof contractVan === 'function' ? contractVan(ctx.contractId) : null;
      const t = c ? termijn(c, ctx.termijn) : {};
      const r = await g.maand.naPasbetaling(u.codename, { contractId: ctx.contractId, termijn: ctx.termijn,
        maanden: t.frequentie === 'jaar' ? 12 : 1, van: t.van, tot: t.tot });
      if (meld && r && r.status === 'overgeslagen' && r.nieuw) meld('user-' + ctx.accountId, berichtVan(r));
    } catch (e) {
      if (log && log.warn) log.warn('maandgift', String((e && e.message) || e));
    }
  };
}

/* Wie geeft samen met zijn pas? Wie een lopende, getekende pas heeft. */
const passenVan = (kern, accountId) => kern.aanmeldingen.contracten.rij().filter(c =>
  c.accountId === accountId && c.automatischAbonnement && ['ACTIEF', 'OPZEGGEND'].includes(c.status));
const lopendePas = kern => accountId => passenVan(kern, accountId).length > 0;

/* Wanneer begint zijn eerstvolgende pastermijn? Null als er geen meer komt. */
const volgendePas = kern => accountId => {
  const nu = new Date(), ver = new Date(nu.getTime() + 400 * 24 * 60 * 60 * 1000).toISOString();
  return passenVan(kern, accountId).map(c => tussen(c, nu.toISOString(), ver)[0])
    .filter(Boolean).map(t => t.van).sort()[0] || null;
};

/* De afwikkeling van een pastermijn, met de maandgift erachter. Hij geeft terug
   wat de afwikkeling teruggaf, ongewijzigd: de gift verandert die uitkomst niet. */
function maakPasAfgewikkeld(kern, { accounts, log }) {
  const naPas = maakMaandgiftHaak({ accounts, log,
    meld: (sleutel, note) => kern.meldLid && kern.meldLid(sleutel, note),
    contractVan: id => kern.aanmeldingen.contracten.vind(id),
    gift: () => (kern.rtfos && kern.rtfos.gift) || null });
  return async function pasAfgewikkeld(ctx) {
    const uit = await kern.aanmeldingen.automatisch.afgewikkeld(ctx.accountId, ctx.contractId, ctx.termijn);
    if (uit && uit.ok === true) await naPas(ctx);
    return uit;
  };
}

module.exports = { maakMaandgiftHaak, maakPasAfgewikkeld, lopendePas, volgendePas };
