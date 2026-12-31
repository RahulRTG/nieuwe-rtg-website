/* Tijdelijke projectie van het oudere orderkanaal; opslag blijft onaangeraakt. */
'use strict';
const { hoofdfase, FASE_TEKST } = require('./orderbeeld-basis');
const DEFINITIEF = new Set(['geleverd','bezorgd','opgehaald','geserveerd','geweigerd','terugbetaald','geannuleerd','retour']);

module.exports = function projecteerLegacy(order) {
  const levering = order.levering === 'bezorgen' ? 'bezorging' : 'afhaal';
  const status = String(order.status || 'nieuw');
  const productie = status === 'nieuw' ? 'wacht' : status === 'in bereiding' ? 'in-bereiding'
    : status === 'klaar' ? 'klaar' : DEFINITIEF.has(status) || ['onderweg','niet thuis'].includes(status) ? 'overgedragen' : 'wacht';
  const fulfillment = status === 'onderweg' ? 'onderweg' : status === 'niet thuis' ? 'niet-thuis' : status === 'retour' ? 'retour' : status === 'bezorgd' ? 'geleverd'
    : ['opgehaald','geserveerd'].includes(status) ? 'opgehaald' : status === 'klaar' ? 'klaar-voor-overdracht'
      : levering === 'bezorging' ? 'bezorging-gepland' : 'afhaal-gepland';
  const assen = { acceptatie:status === 'geweigerd' ? 'geweigerd' : status === 'nieuw' ? 'ontvangen' : 'geaccepteerd',
    productie, fulfillment, betaling:order.refunded ? 'terugbetaald' : order.paid ? 'betaald' : 'openstaand',
    incident:status === 'geweigerd' ? 'open' : 'geen' };
  const fase = hoofdfase(assen), tekst = FASE_TEKST[fase] || FASE_TEKST.ontvangen;
  return { id:'legacy:' + order.ref, bron:'legacy-order', ref:order.ref,
    zaak:{ code:order.supplierCode, naam:order.supplierName || order.supplierCode },
    klant:{ codenaam:order.customerCodename || 'Gast' }, kanaal:levering, code:order.pickup || null,
    aangemaaktAt:order.at, producten:(order.items || []).map(i => ({ itemId:i.id, naam:i.name,
      aantal:i.qty, centen:Math.round(Number(i.price || 0) * 100), opties:i.opties || [] })),
    prijs:{ totaal:Math.round(Number(order.total || 0) * 100),
      /* `paid` zegt dat er betaald IS; `refunded` dat het geld niet meer bij de
         zaak ligt. Voor een bedragbeeld tellen ze allebei -- een teruggestorte
         bon is niet betaald en ook niet openstaand, dus beide nul. Regel 15
         hierboven deed dit al goed (refunded eerst); deze twee niet. */
      betaald:order.paid && !order.refunded ? Math.round(Number(order.total || 0) * 100) : 0,
      openstaand:order.paid || order.refunded ? 0 : Math.round(Number(order.total || 0) * 100), valuta:'EUR' },
    statussen:assen, fase, status:{ sleutel:fase, label:tekst[0], uitleg:tekst[1] },
    allergieControle:!!order.allergyNote, wijzigingen:[], _legacy:order };
};
