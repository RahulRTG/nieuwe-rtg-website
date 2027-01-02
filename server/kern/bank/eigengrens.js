/* RTG Bank, deel "eigengrens": de geldgrens die het LID zelf stelt, ook op de rekening.

   Het scherm belooft dat deze grens over al zijn potjes samen geldt en niet te omzeilen is.
   Hij hing alleen aan RTG Pay, dus wie van zijn RTG Rekening overboekte of met de pas
   betaalde, ging er ongemerkt langs. Nu vraagt de bankguard hem voor elke afschrijving, en
   tellen Pay en Bank elkaars uitgaven mee (kern/pay/poort.js). Het oordeel zelf blijft in
   kern/waarde/policy.js: er is een regel en geen tweede.

   Wat GEEN uitgave is staat hieronder bij naam; al het andere is het wel. Zo valt een
   nieuwe boekingssoort vanzelf onder de grens. */
'use strict';
const { toets } = require('../waarde/policy');

// terug van een mislukking, kosten van RTG, een verplichting uit een lening, geld naar de eigen wallet
const GEEN_UITGAVE = new Set(['terug', 'tarief', 'kredietrente', 'aflossing', 'naar-wallet', 'wisselgeld']);

module.exports = ({ rekMeta, rekeningen, grootboek, isExtern, nu }) => {
  let grensVan = null, elders = null;
  /* Late binding: het geldbeleid en de bank weten niets van elkaars mountvolgorde. */
  function koppel(fn, andere) {
    grensVan = typeof fn === 'function' ? fn : null;
    elders = typeof andere === 'function' ? andere : null;
  }
  const uitgave = (van, naar, soort, codenaam) => {
    if (GEEN_UITGAVE.has(soort)) return false;
    const m = isExtern(naar) ? null : rekMeta(naar);
    return !(m && m.codenaam === codenaam);          // naar een eigen rekening schuiven is geen uitgave
  };

  function besteed(codenaam) {
    const eigen = new Set(Object.values(rekeningen()).filter(m => m && m.codenaam === codenaam).map(m => m.iban));
    if (!eigen.size) return { dag: 0, maand: 0 };
    const nuIso = new Date(nu()).toISOString(), maandS = nuIso.slice(0, 7), dagS = nuIso.slice(0, 10);
    const retour = new Map();
    let dag = 0, maand = 0;
    for (const r of grootboek()) {
      const at = new Date(r.at || 0).toISOString();
      if (at.slice(0, 7) !== maandS) break;          // nieuwste eerst
      /* Een SEPA-betaling die terugkwam is niet uitgegeven. De teruggang staat boven de
         betaling en draagt haar boekingsnummer. */
      if (r.soort === 'sepa-terug' && r.ref) { retour.set(r.ref, true); continue; }
      if (!eigen.has(r.van) || retour.has(r.id) || !uitgave(r.van, r.naar, r.soort, codenaam)) continue;
      maand += r.centen;
      if (at.slice(0, 10) === dagS) dag += r.centen;
    }
    return { dag, maand };
  }

  function weiger({ van, naar, c, soort, alvast = 0 }) {
    if (!grensVan || isExtern(van)) return null;
    const m = rekMeta(van), wie = m && m.codenaam;
    if (!wie || !uitgave(van, naar, soort, wie)) return null;
    const beleid = grensVan(wie, null);
    if (!beleid) return null;
    const hier = besteed(wie), daar = elders ? elders(wie) : { dag: 0, maand: 0 };
    const o = toets({}, { centen: c, nu: nu(), dagBestedTotaal: hier.dag + daar.dag + alvast, maandBestedTotaal: hier.maand + daar.maand + alvast }, beleid);
    return o.mag ? null : { status: 403, error: o.uitleg, code: 'eigen-grens', eigenGrens: o.eigenGrens };
  }
  return { koppel, besteed, weiger };
};
