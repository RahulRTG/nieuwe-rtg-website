/* Contracturen en tariefbewaking. Deze grens heeft alleen de bronlezers en
   opslag van het budget; zij plant geen diensten en kent geen personeelsdossier. */
'use strict';
module.exports = ({ defaults, kijk, vandaag, diensten, shiftVan, postVan, getal, save }) => {
  /* ---- budget: geplande uren x tarief tegen het contractbudget ---- */
  function bewakingsurenBudget(s, opts) {
    opts = opts || {};
    const b = kijk(s);
    const maand = opts.maand || vandaag(s).slice(0, 7);   // YYYY-MM
    const tarief = b.budget.tariefUur || 0;
    const budgetUren = b.budget.periodeUren || 0;
    const budgetBedrag = Math.round(budgetUren * tarief);
    const mijn = diensten().filter(d => d.supplierCode === s.code && d.datum.slice(0, 7) === maand && d.status !== 'geannuleerd');
    let urenGepland = 0;
    const perPost = {};
    for (const d of mijn) {
      const sh = shiftVan(d.shiftId); const u = sh ? sh.uren : 0;
      urenGepland += u;
      const pn = (postVan(s, d.postId) || {}).naam || 'Onbekende post';
      perPost[pn] = (perPost[pn] || 0) + u;
    }
    const bestedBedrag = Math.round(urenGepland * tarief);
    const restUren = budgetUren - urenGepland;
    const pct = budgetUren ? Math.round((urenGepland / budgetUren) * 100) : 0;
    const advies = pct >= 100
      ? 'Het budget is op: ' + urenGepland + ' van ' + budgetUren + ' uur gepland. Schrap diensten of vraag budget bij de klant.'
      : pct >= 85
        ? 'Bijna aan het budget (' + pct + '%). Plan de rest van de maand strak en houd overuren tegen.'
        : 'Ruimte in het budget: nog ' + restUren + ' uur (' + (100 - pct) + '%) te plannen deze maand.';
    return {
      maand, tariefUur: tarief, budgetUren, budgetBedrag,
      urenGepland, bestedBedrag, restUren, pct,
      overschrijding: urenGepland > budgetUren,
      perPost: Object.entries(perPost).map(([naam, uren]) => ({ naam, uren, bedrag: Math.round(uren * tarief) })).sort((a, b2) => b2.uren - a.uren),
      advies
    };
  }
  function zetBudget(s, data) {
    const b = defaults(s);
    b.budget.periodeUren = getal(data.periodeUren, 0, 1e6, b.budget.periodeUren || 0);
    b.budget.tariefUur = getal(data.tariefUur, 0, 1e5, b.budget.tariefUur || 0);
    save();
    return { status: 200, ok: true, budget: bewakingsurenBudget(s) };
  }

  return { budget: bewakingsurenBudget, zetBudget };
};
