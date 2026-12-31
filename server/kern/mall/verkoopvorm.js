/* EEN MALL-BESTELLING BIJ EEN BOER ALS VERKOOP, in de vorm die de commissierekening en
   de maandboekhouding al kennen. Alleen lezen en alleen wat via RTG Pay is betaald: van
   een oude bestelling die bij de boer werd afgerekend weet RTG niet of er geld kwam.

   De verkoop telt als hij is afgerond, want tot dan kan alles terug. Een retour is een
   eigen gebeurtenis op zijn eigen datum. RTG's eigen merk hoort hier niet: RTG rekent
   zichzelf geen commissie. */
'use strict';
const rond = o => (o.verloop || []).filter(v => v.status === 'afgerond').map(v => v.at).pop() || o.at;
const vanZaak = (rijen, code) => (rijen || []).filter(o => o && o.leverancier && o.leverancier === code && o.betaling);
const items = o => [{ name: o.productNaam, price: o.betaling.centen / 100 / o.aantal, qty: o.aantal }];

// voor de commissie; de uitkomst komt op de bestelling zelf te staan
function mallverkopen(rijen, code) {
  return vanZaak(rijen, code).map(o => {
    const v = { ref: o.id, supplierCode: code, at: o.at, customerTier: o.betaling.pas || null, paid: true, paidAt: o.betaling.op,
      status: o.status === 'afgerond' ? 'opgehaald' : o.status, items: items(o), total: o.betaling.centen / 100,
      refunded: !!(o.terugbetaald || o.retour), ...(o.retour ? { terugbetaling: { bedrag: o.retour.centen / 100 } } : {}) };
    for (const veld of ['verkoopcommissie', 'koperBesluit'])
      Object.defineProperty(v, veld, { enumerable: true, get: () => o[veld], set: x => { o[veld] = x; } });
    return { soort: 'bestelling', v };
  });
}
// voor de maandboekhouding: de verkoop, en een retour als eigen negatieve post
const mallomzet = (rijen, code) => vanZaak(rijen, code).filter(o => o.status === 'afgerond').flatMap(o => [
  { supplierCode: code, paid: true, paidAt: rond(o), items: items(o) },
  ...(o.retour ? [{ supplierCode: code, paid: true, paidAt: o.retour.op, items: [{ name: o.productNaam, price: -o.retour.centen / 100, qty: 1 }] }] : [])]);

module.exports = { mallverkopen, mallomzet };
