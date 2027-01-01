/* EEN MODEBEZORGING ALS VERKOOP, in de vorm die de commissierekening en de maandboekhouding
   al kennen. Alleen lezen. De verkoop telt als hij is afgeleverd; een retour is een eigen
   gebeurtenis op zijn eigen datum. Bezorgkosten zijn omzet, maar er komt geen commissie over.

   GEEN TERUGWERKENDE COMMISSIE: `koperPas` staat op de bestelling sinds deze regel geldt
   (31 december 2026). Ontbreekt het veld, dan is de bestelling van ervoor. */
'use strict';
const vanZaak = (rijen, code) => (rijen || []).filter(b => b && b.supplierCode === code && b.betaling);
const items = b => b.items.map(i => ({ name: i.naam, price: i.prijs, qty: i.aantal || 1 }));
const terugVan = b => (b.retouren || []).reduce((n, r) => n + r.centen - (r.bezorgCenten || 0), 0); // alleen de artikelen
/* Wat ../commerce/retourbezorg.js van de bestelling moet weten: de artikelen, wanneer ze aankwamen en
   wat het lid voor de bezorging betaalde. */
const bezorging = (rijen, ref, code) => {
  const b = vanZaak(rijen, code).find(x => x.ref === ref && x.status === 'afgeleverd' && !x.terugbetaald);
  return b ? { centen: Math.round((b.kosten || 0) * 100), geleverdAt: b.afgeleverdAt || null,
    delen: b.items.map(i => ({ koopbaarId: 'artikel:' + code + ':' + i.artikelId, vsku: i.vsku, aantal: i.aantal || 1 })) } : null;
};

function modeverkopen(rijen, code) {
  return vanZaak(rijen, code).filter(b => b.koperPas !== undefined).map(b => {
    const terug = Math.min(terugVan(b), Math.round(b.waarde * 100));
    const v = { ref: b.ref, supplierCode: code, at: b.at, customerTier: b.koperPas, paid: true, paidAt: b.betaling.op,
      status: b.status === 'afgeleverd' ? 'bezorgd' : b.status, items: items(b), total: b.waarde,
      refunded: !!b.terugbetaald || terug > 0, ...(terug > 0 ? { terugbetaling: { bedrag: terug / 100 } } : {}) };
    for (const veld of ['verkoopcommissie', 'koperBesluit'])
      Object.defineProperty(v, veld, { enumerable: true, get: () => b[veld], set: x => { b[veld] = x; } });
    return { soort: 'bestelling', v };
  });
}
const modeomzet = (rijen, code) => vanZaak(rijen, code).filter(b => b.status === 'afgeleverd').flatMap(b => [
  { supplierCode: code, paid: true, paidAt: b.afgeleverdAt || b.betaling.op, items: items(b).concat(b.kosten > 0 ? [{ name: 'Bezorgkosten', price: b.kosten, qty: 1 }] : []) },
  ...(b.retouren || []).map(r => ({ supplierCode: code, paid: true, paidAt: r.op, items: [{ name: 'Retour', price: -r.centen / 100, qty: 1 }] }))]);

module.exports = { modeverkopen, modeomzet, bezorging };
