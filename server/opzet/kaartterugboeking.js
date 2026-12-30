/* Kaartwebhooks (deelmodule van ./kaartwebhooks.js): de bank haalt een betaling terug. Hier alleen
   de vertaling van het bericht van de aanbieder; wat het betekent staat in
   ../kern/betaalwaarheid/terugboeking.js. */
'use strict';
const ADYEN = ['NOTIFICATION_OF_CHARGEBACK', 'CHARGEBACK', 'SECOND_CHARGEBACK', 'CHARGEBACK_REVERSED'];

module.exports = (betaalWaarheid) => ({
  // elk ander bericht laat deze twee met rust
  async stripe(evt, soort, p) {
    if (!p || !p.id || !String(soort || '').startsWith('charge.dispute.')) return;
    /* De kaarthouder haalt geld terug via zijn bank. Dit bericht werd
       gelogd en weggegooid; de betaling bleef BEVESTIGD. */
    const stand = String(p.status || '').toLowerCase();
    await betaalWaarheid.providerTerugboeking({ eventId: evt.id, aanbieder: 'stripe',
      providerGeschilId: p.id,
      providerPaymentId: typeof p.payment_intent === 'string' ? p.payment_intent
        : p.payment_intent && p.payment_intent.id,
      referentie: p.metadata && p.metadata.referentie,
      centen: Math.round(Number(p.amount) || 0), valuta: p.currency, reden: p.reason,
      fase: soort === 'charge.dispute.closed' ? (stand === 'won' ? 'gewonnen' : stand === 'lost' ? 'verloren' : 'gesloten')
        : soort.slice('charge.dispute.'.length) });
  },
  async adyen(item, { eventId, soort, bedrag, valuta }) {
    if (!ADYEN.includes(soort)) return;
    await betaalWaarheid.providerTerugboeking({ eventId, aanbieder: 'adyen',
      providerGeschilId: item.originalReference || item.pspReference,
      providerPaymentId: item.originalReference, referentie: item.merchantReference,
      centen: bedrag, valuta, reden: item.reason,
      fase: soort === 'CHARGEBACK_REVERSED' ? 'gewonnen' : soort.toLowerCase() });
  }
});
