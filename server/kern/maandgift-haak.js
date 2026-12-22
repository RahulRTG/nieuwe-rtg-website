/* De maandgift van een lid gaat SAMEN MET ZIJN PAS (PRIJZEN.md par. 10.5).
   Deze haak hangt achter de afwikkeling van een bevestigde pastermijn
   (server.js, naAbonnementsbetaling -> kern.pasAfgewikkeld) en zet daar de
   maandgift in gang langs kern/rtfos/gift-maand.js.

   TWEE REGELS:
   1. DE PASBETALING WACHT HIER NIET OP. De gift is een tweede, vrijwillige
      handeling; mislukt hij, dan is de pas nog steeds betaald. Daarom geen await
      en geen fout naar boven: wat er gebeurt, staat bij de maandgift zelf.
   2. EEN JAARTERMIJN IS TWAALF MAANDEN. Of een termijn een jaar dekt, komt uit
      het getekende aanbod (kern/commercie/contract/abonnement.js), niet uit het
      bedrag.
   3. WORDT EEN TERMIJN OVERGESLAGEN, DAN HOORT HET LID DAT. Een keer per
      termijn, met de reden, op de eigen sleutel van het lid. Een gelukte gift
      staat al in zijn RTG Pay-overzicht en krijgt hier geen bericht. */
'use strict';

function maandenVan(c, termijn) {
  const a = c && c.aanbod;
  if (!a || a.frequentie !== 'jaar') return 1;
  if (termijn === 1) return 12;
  return a.voorwaarden && a.voorwaarden.jaarVervolg === 'maand' ? 1 : 12;
}

function berichtVan(r) {
  return { icon: 'pay', scope: 'pay', title: 'Je maandgift is overgeslagen',
    body: r.bedrag + ' aan de RTFoundation in ' + r.stad + ' is deze termijn niet gegeven. ' + r.reden +
      ' Je hoeft niets te doen: we halen dit niet in.' };
}

function maakMaandgiftHaak({ contractVan, accounts, gift, log, meld }) {
  return function naPas(ctx) {
    try {
      const g = typeof gift === 'function' ? gift() : gift;
      if (!g || !g.maand || !ctx) return;
      const u = accounts && accounts.getUserById ? accounts.getUserById(ctx.accountId) : null;
      if (!u || !u.codename) return;
      const c = typeof contractVan === 'function' ? contractVan(ctx.contractId) : null;
      g.maand.naPasbetaling(u.codename, { contractId: ctx.contractId, termijn: ctx.termijn,
        maanden: maandenVan(c, ctx.termijn) })
        .then(r => { if (meld && r && r.status === 'overgeslagen' && r.nieuw) meld('user-' + ctx.accountId, berichtVan(r)); })
        .catch(e => log && log.warn && log.warn('maandgift', String((e && e.message) || e)));
    } catch (e) {
      if (log && log.warn) log.warn('maandgift', String((e && e.message) || e));
    }
  };
}

/* Wie geeft samen met zijn pas? Wie een lopende, getekende pas heeft. */
const lopendePas = kern => accountId => kern.aanmeldingen.contracten.rij().some(c =>
  c.accountId === accountId && c.automatischAbonnement && ['ACTIEF', 'OPZEGGEND'].includes(c.status));

/* De afwikkeling van een pastermijn, met de maandgift erachter. Hij geeft terug
   wat de afwikkeling teruggaf, ongewijzigd: de gift verandert die uitkomst niet. */
function maakPasAfgewikkeld(kern, { accounts, log }) {
  const naPas = maakMaandgiftHaak({ accounts, log,
    meld: (sleutel, note) => kern.meldLid && kern.meldLid(sleutel, note),
    contractVan: id => kern.aanmeldingen.contracten.vind(id),
    gift: () => (kern.rtfos && kern.rtfos.gift) || null });
  return async function pasAfgewikkeld(ctx) {
    const uit = await kern.aanmeldingen.automatisch.afgewikkeld(ctx.accountId, ctx.contractId, ctx.termijn);
    if (uit && uit.ok === true) naPas(ctx);
    return uit;
  };
}

module.exports = { maakMaandgiftHaak, maakPasAfgewikkeld, lopendePas, maandenVan };
