/* DE BANK HAALT GELD TERUG: een chargeback, geschil of storno.

   Een terugbetaling is iets wat RTG zelf doet (./terug.js). Een terugboeking
   doet de bank of de kaartmaatschappij, op verzoek van de kaarthouder, weken
   of maanden na de betaling -- en RTG hoorde het niet. De webhooks lazen
   alleen betalingen en refunds; een geschil werd gelogd als "betaal-webhook"
   en weggegooid. De betaling bleef BEVESTIGD, de bestelling bleef geleverd en
   betaald, en het geld was weg. Erger: op diezelfde betaling kon daarna nog
   een gewone terugbetaling uitgaan, en dan is het bedrag twee keer weg.

   Wat hier gebeurt, en wat niet:
   - de terugboeking komt in een eigen register (betaalTerugboekingen), ook
     als de betaling niet te vinden is: dan weet een mens in elk geval dat hij
     bestaat;
   - de betaling gaat op CONTROLE_NODIG met een eigen blokkade. Vanaf dat
     moment gaat er niets meer terug tot een mens keek (./controle.js);
   - er wordt GEEN cent geboekt en GEEN bestelling teruggedraaid. Een geschil
     kan gewonnen worden, en wat er met de levering moet gebeuren is een
     beslissing van een mens, niet van een webhook.

   Een ondertekend bericht van de ene provider mag nooit een betaling van een
   andere raken: de providernaam hoort bij de geldidentiteit (zie ./terug.js). */
'use strict';

module.exports = function terugboekinglaag({ d, doos, save, nuIso, gebeurtenis, naar, STATUS, log }) {
  const register = () => d().betaalTerugboekingen || (d().betaalTerugboekingen = []);

  async function providerTerugboeking(invoer) {
    const meldingen = d().betaalWaarheidMeldingen || (d().betaalWaarheidMeldingen = {});
    const eventId = String(invoer.eventId || ('terugboeking:' + invoer.providerGeschilId));
    if (meldingen[eventId] && meldingen[eventId].verwerktAt) return meldingen[eventId].betalingId || null;
    meldingen[eventId] = meldingen[eventId] || { eventId, aanbieder: invoer.aanbieder,
      providerId: invoer.providerPaymentId || null, ontvangenAt: nuIso(), verwerktAt: null, soort: 'terugboeking' };
    const bron = String(invoer.aanbieder || '').trim().toLowerCase();
    const r = Object.values(doos()).find(x => String(x.provider || '').toLowerCase() === bron && (
      (invoer.providerPaymentId && (x.providerPaymentId === invoer.providerPaymentId || x.providerId === invoer.providerPaymentId)) ||
      (invoer.referentie && x.id === invoer.referentie))) || null;
    const geschilId = String(invoer.providerGeschilId || eventId);
    const centen = Math.round(Number(invoer.centen)) || 0;
    let rij = register().find(x => x.aanbieder === bron && x.geschilId === geschilId);
    if (!rij) {
      rij = { id: 'tb_' + Buffer.from(bron + ':' + geschilId).toString('hex').slice(0, 24), aanbieder: bron, geschilId,
        betalingId: r ? r.id : null, providerPaymentId: invoer.providerPaymentId || null,
        centen, valuta: invoer.valuta || null, reden: String(invoer.reden || '').slice(0, 80) || null,
        stand: 'open', ontvangenAt: nuIso(), berichten: [] };
      register().unshift(rij);
    }
    rij.berichten.push({ at: nuIso(), fase: String(invoer.fase || 'gemeld').slice(0, 40), eventId });
    /* gewonnen: de bank gaf het geld terug. De controle blijft staan -- een mens
       rondt af -- maar het register zegt wat er is gebeurd. */
    if (invoer.fase === 'gewonnen') rij.stand = 'gewonnen';
    else if (invoer.fase === 'verloren') rij.stand = 'verloren';
    if (!r) {
      rij.zonderBetaling = true;
      if (log && log.error) log.error('terugboeking zonder bekende betaling', { aanbieder: bron, geschilId, centen });
    } else if (invoer.fase !== 'gewonnen') {
      r.terugboeking = { geschilId, centen, at: rij.ontvangenAt, stand: rij.stand };
      gebeurtenis(r, 'TERUGBOEKING', { bron, geschilId, centen, fase: invoer.fase || 'gemeld' });
      if (r.status !== STATUS.CONTROLE_NODIG) {
        const gezet = naar(r, STATUS.CONTROLE_NODIG, { bron, providerGeschilId: geschilId, ontvangenCenten: centen });
        if (gezet) r.blokkade = 'teruggeboekt-door-bank';
        /* een al volledig terugbetaalde betaling kan niet meer op controle; dan
           is het bedrag twee keer weg en dat moet het register hard zeggen */
        else rij.dubbel = true;
      }
      if (log && log.error) log.error('terugboeking door de bank', { betalingId: r.id, aanbieder: bron, geschilId, centen, dubbel: !!rij.dubbel });
    }
    meldingen[eventId].betalingId = r ? r.id : null; meldingen[eventId].verwerktAt = nuIso();
    save();
    return r ? r.id : null;
  }

  const terugboekingen = () => register().map(x => Object.assign({}, x, { berichten: x.berichten.slice() }));
  return { providerTerugboeking, terugboekingen };
};
