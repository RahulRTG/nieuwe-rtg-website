/* Boekingsbetaling gebruikt de bestaande Pay-ontvangst en het afhandelplan.
   De Vakwerk-eigenaar sluit capaciteit duurzaam voordat Pay kan wachten. */
'use strict';
module.exports = ctx => {
  const { rekenAf, metBetaalslot } = require('./afrekenen')(ctx);
  const onzeker = () => ({ status: 503, code: 'BOEKING_BETAALAFHANDELING',
    error: 'De betaaluitkomst wordt nog gecontroleerd. De afspraak blijft gereserveerd.' });
  async function betaalBoekingVoor(session, body, opties = {}) {
    return metBetaalslot(session, async () => {
      if (typeof opties.actueel !== 'function' || opties.actueel() !== true)
        return { status: 403, error: 'Uw bevoegdheid voor deze betaling is veranderd.' };
      if (!ctx.pay?.betaalZaak || !ctx.pay?.ontvangstZaak)
        return { status: 503, error: 'RTG Pay is niet beschikbaar.' };
      const ref = String(body?.ref || ''), idem = 'boeking:' + ref;
      const codenaam = ctx.liveCodename(session);
      const claim = await ctx.vakwerk.betaalClaim(session, ref, idem, { ...opties, codenaam,
        ontvangst: (w, b) => ctx.pay.ontvangstZaak({ codenaam, supplierCode: b.supplierCode, idem, ref }, w) });
      if (claim.error) return claim;
      const b = claim.boeking;
      if (b.betaalClaim.codenaam !== codenaam) return { status: 409, error: 'De betaalidentiteit van deze boeking vereist controle.' };
      if (claim.ontvangst?.error) return claim.ontvangst;
      if (claim.reedsBetaald) {
        const factuur = await ctx.boekingFactuur.afronden(session, b, opties);
        if (opties.actueel() !== true) return { status: 403, error: 'Uw bevoegdheid voor deze betaling is veranderd.' };
        return { ok: true, herhaald: true, boeking: b, ...factuur };
      }
      // Een tweede worker weet zonder ontvangst niet of de eerste Pay al
      // bereikte. Geen nieuwe poging, sleutel of tijdgestuurde vrijgave.
      if (!claim.nieuw && !claim.ontvangst) return onzeker();
      let geld;
      try {
        geld = await rekenAf({ session, supplierCode: b.supplierCode, supplierNaam: b.supplierName,
          bedrag: b.price || 0, soort: 'boeking', ref, idem, onderwerpen: [b], collectie: 'boekingen',
          actueel: opties.actueel });
      } catch (e) {
        require('../../log').log.uitzondering(e, { bron: 'boeking-betaling', ref });
        // Een commitworp kan ook NA een werkelijke geldboeking komen.
        return onzeker();
      }
      if (geld.error) {
        // Deze bestaande Pay-code weigert vóór metIdem en vóór enige geldstap.
        // Alle overige fouten blijven conservatief bij hun bestaande claim.
        if (claim.nieuw && geld.code === 'boeking-te-groot')
          await ctx.vakwerk.claimVrij(session, ref, b.betaalClaim.poging, opties);
        return geld;
      }
      if (opties.actueel() !== true) return { status: 403, error: 'Uw bevoegdheid voor deze betaling is veranderd.' };
      const betaald = ctx.boekingMetRef(ref);
      if (!betaald?.paid || betaald.refunded) return onzeker();
      const factuur = await ctx.boekingFactuur.afronden(session, betaald, opties, geld.naRequestCommit === true);
      if (opties.actueel() !== true) return { status: 403, error: 'Uw bevoegdheid voor deze betaling is veranderd.' };
      ctx.openLijnVoor(ctx.findSupplier(betaald.supplierCode), session);
      (ctx.notifySupplier.naOpslag || ctx.notifySupplier)(betaald.supplierCode, { icon: 'agenda', title: 'Nieuwe boeking (betaald)',
        body: betaald.customerCodename + ': ' + (betaald.service?.name || 'Dienst') +
          (betaald.wanneer ? ' · ' + betaald.wanneer : '') + ' · € ' + betaald.price });
      ctx.sseToSupplier(betaald.supplierCode, 'sync', { scope: 'orders' });
      ctx.sseToOffice('sync', { scope: 'orders' });
      return { ok: true, boeking: betaald, bijgeladen: geld.bijgeladen || 0, ...factuur };
    });
  }
  return { betaalBoekingVoor };
};
