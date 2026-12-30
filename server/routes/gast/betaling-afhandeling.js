/* Wat er met een bestelling gebeurt als de bank de betaling bevestigt (deelmodule van
   ./betalen-buiten.js, dat de betaling start en volgt). Pas hier gaat de keuken open. */
'use strict';
module.exports = ({ kern, horeca, orderlaag, betaalWaarheid, rekeningVan, maakVrij }) => {
  const { save, sseToSupplier } = kern;

  betaalWaarheid.registreerAfhandeling('horeca-bestelling', async (waarheid) => {
    const c = waarheid.context || {};
    const rek = rekeningVan(c.zaakcode, c.rekeningId, waarheid.actor);
    if (!rek) throw new Error('De horecarekening van deze betaling is niet gevonden.');
    if (!(rek.betalingen || []).some(x => x.waarheidId === waarheid.id)) {
      const open = horeca.openstaand(rek);
      const gestopt = !!rek.stopt || !['open', 'betaald'].includes(rek.status);
      if (!gestopt && open !== waarheid.centen) throw new Error('Het openstaande rekeningbedrag wijkt af van de bevestigde betaling.');
      rek.betalingen.push({ id: 'bw:' + waarheid.id, waarheidId: waarheid.id,
        providerId: waarheid.providerId, wijze: waarheid.provider === 'mollie' ? 'Mollie' :
          waarheid.provider === 'stripe' ? 'Stripe' : waarheid.provider === 'adyen' ? 'Adyen' : 'Magnaat Test',
        centen: waarheid.centen, at: horeca.nu() });
      // de bestelling stopte terwijl de bank nog bezig was: dit geld gaat terug (kern/eten/stoppen.js)
      if (gestopt) kern.rtgEten.lus.laatGeld(rek, rek.betalingen[rek.betalingen.length - 1]);
    }
    if (rek.stopt || !['open', 'betaald'].includes(rek.status)) { delete rek.betaalSlot; save(); return; }
    if (horeca.openstaand(rek) <= 0) {
      rek.status = 'betaald'; rek.geslotenAt = rek.geslotenAt || horeca.nu();
      kern.rtgEten.lus.voorraad.boekRekeningAf(rek, kern.findSupplier(c.zaakcode), 'RTG Eten ' + rek.id);
    }
    rek.betaalStatus = 'bevestigd';
    delete rek.betaalSlot;
    maakVrij(rek);
    orderlaag.audit(rek, { actor: waarheid.actor, bron: 'betaalwaarheid',
      wat: 'online-betaling', van: 'wacht', naar: 'bevestigd', reden: waarheid.provider });
    kern.rtgEten.lus.nieuweBestelling(c.zaakcode, rek);
    save();
    try { sseToSupplier(c.zaakcode, 'sync', { scope: 'horeca' }); } catch (e) {}
  });
};
