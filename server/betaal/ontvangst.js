/* Inkomende kaart-/bankbetalingen achter de RTG-betaalnaad. Providerkeuze en
   transport wonen hier; de economische statusovergangen wonen bewust in
   kern/betaalwaarheid. */
'use strict';

module.exports = function ontvangst({ crypto, stripe, mollie, adyen, standaard, get, set, env, uit, simulatie,
  markProviderEvidence, vrijgave }) {
  const stripeGehost = stripe && require('./stripe-gehost')(stripe);
  const { simAan, weigerUit, mogelijkheden, kiesAanbieder } = require('./providerkeuze')({
    stripe, mollie, adyen, standaard, uit, simulatie });
  const terugkerendOpties = require('./terugkerend');
  const afspraken = require('./stripe-afspraak')({ stripe, weigerUit, get, set, crypto });
  const mollieBedrag = (centen, valuta) => ({ currency: String(valuta || 'eur').toUpperCase(),
    value: (Math.round(centen) / 100).toFixed(2) });

  async function maakBetaling(opdracht) {
    weigerUit();
    const { bedrag, valuta = 'eur', referentie, idempotentieSleutel, omschrijving,
      returnUrl, webhookUrl, methode, bestemming } = opdracht || {};
    if (!Number.isFinite(bedrag) || bedrag <= 0) throw new Error('Bedrag moet een positief bedrag in centen zijn.');
    const terugkerend = terugkerendOpties.normaliseer(opdracht.terugkerend);
    const rail = kiesAanbieder(opdracht);
    if (terugkerend && (rail !== 'stripe' || bestemming ||
        (terugkerend.modus === 'vastleggen') !== (String(methode || '').toLowerCase() === 'hosted')))
      throw terugkerendOpties.ongeldig('Terugkerend betalen vereist de passende Stripe-flow zonder partnerbestemming.');
    const terugkerendAfdruk = terugkerend ? crypto.createHash('sha256').update(JSON.stringify([
      Math.round(bedrag), valuta, referentie, terugkerend])).digest('hex') : null;
    const sleutel = idempotentieSleutel || (referentie ? 'ref:' + referentie : crypto.randomUUID());
    const bestaand = get(sleutel);
    if (bestaand) {
      if ((bestaand.terugkerendAfdruk || null) !== terugkerendAfdruk)
        throw terugkerendOpties.ongeldig('Deze betaalsleutel hoort bij andere terugkerende betaalopties.');
      return Object.assign({}, bestaand, { herhaald: true });
    }

    let res;
    if (rail === 'stripe' && String(methode || '').toLowerCase() === 'hosted') {
      res = await stripeGehost.maak({ bedrag, valuta, referentie, omschrijving,
        returnUrl, bestemming, sleutel, terugkerend: terugkerend || undefined });
    } else if (rail === 'stripe') {
      const parameters = { amount: Math.round(bedrag), currency: valuta, description: omschrijving,
        metadata: { referentie: referentie || '' } };
      if (bestemming) parameters.transfer_data = { destination: bestemming };
      const p = terugkerend ? await afspraken.innen(parameters, { idempotencyKey: sleutel }, terugkerend)
        : await stripe.paymentIntents.create(parameters, { idempotencyKey: sleutel });
      res = { id: p.id, status: p.status, clientSecret: p.client_secret, aanbieder: 'stripe',
        bedrag: Math.round(bedrag), valuta, referentie };
    } else if (rail === 'mollie') {
      if (!returnUrl || !webhookUrl)
        throw new Error('Mollie heeft een vaste terugkeer- en webhook-URL nodig. Er is niets afgeschreven.');
      const parameters = { amount: mollieBedrag(bedrag, valuta),
        description: String(omschrijving || referentie || 'RTG-betaling').slice(0, 255),
        redirectUrl: String(returnUrl), webhookUrl: String(webhookUrl),
        metadata: { referentie: referentie || '' } };
      if (methode && methode !== 'online') parameters.method = methode;
      if (env.MOLLIE_PROFILE_ID) parameters.profileId = env.MOLLIE_PROFILE_ID;
      const p = await mollie.payments.create(parameters, { idempotencyKey: sleutel });
      res = { id: p.id, status: p.status,
        checkoutUrl: p._links && p._links.checkout && p._links.checkout.href,
        aanbieder: 'mollie', bedrag: Math.round(bedrag), valuta, referentie };
    } else if (rail === 'adyen') {
      if (!returnUrl) throw new Error('Adyen heeft een vaste terugkeer-URL nodig. Er is niets afgeschreven.');
      if (!adyen.merchantAccount) throw new Error('Adyen mist het merchant account. Er is niets afgeschreven.');
      const parameters = { amount: { value: Math.round(bedrag), currency: String(valuta).toUpperCase() },
        reference: String(referentie || sleutel).slice(0, 80), merchantAccount: adyen.merchantAccount,
        description: String(omschrijving || referentie || 'RTG-betaling').slice(0, 280),
        countryCode: String(env.ADYEN_COUNTRY_CODE || 'NL').toUpperCase(),
        shopperLocale: String(env.ADYEN_SHOPPER_LOCALE || 'nl-NL'),
        returnUrl: String(returnUrl), reusable: false };
      if (env.ADYEN_ALLOWED_METHODS) parameters.allowedPaymentMethods = String(env.ADYEN_ALLOWED_METHODS)
        .split(',').map(x => x.trim()).filter(Boolean).slice(0, 20);
      if (env.ADYEN_THEME_ID) parameters.themeId = String(env.ADYEN_THEME_ID);
      const p = await adyen.paymentLinks.create(parameters, { idempotencyKey: sleutel });
      res = { id: p.id, status: p.status, checkoutUrl: p.url, aanbieder: 'adyen',
        betaalId: p.pspReference || null, bedrag: Math.round(bedrag), valuta, referentie };
    } else if (rail === 'simulatie') {
      res = simulatie.maak({ bedrag, valuta, referentie, idempotentieSleutel: sleutel,
        simulatie: opdracht && opdracht.simulatie });
    } else if (rail === 'magnaat-test') {
      res = { id: 'magnaat_' + crypto.randomBytes(8).toString('hex'), status: 'betaald',
        aanbieder: 'magnaat-test', bedrag: Math.round(bedrag), valuta, referentie };
    } else {
      const e = new Error('Geen betaalprovider actief. Koppel een echte provider; oefenen kan uitsluitend in Magnaat Test.');
      e.code = 'BETAALRAIL_UIT';
      throw e;
    }
    if (['stripe', 'mollie', 'adyen'].includes(rail) && typeof markProviderEvidence === 'function')
      markProviderEvidence(res, rail, ['api', 'create', rail, res.id, res.status].join(':'),
        rail + '-authenticated-api');
    if (terugkerend) res.terugkerendAfdruk = terugkerendAfdruk;
    // Klantactie voor een termijn wordt vers en alleen voor de eigenaar
    // opgehaald. De duurzame idemring heeft daarvoor geen client secret nodig.
    const cache = { ...res };
    if (terugkerend) delete cache.clientSecret;
    set(sleutel, cache);
    return res;
  }

  /* Opzoeken en terugbetalen wonen in ./naslag.js -- dit bestand gaat over een
     betaling STARTEN. Zie de kop daar voor waarom die snede daar ligt. */
  const { haalBetaling, maakTerugbetaling, haalTerugbetaling } = require('./naslag')({
    crypto, stripe, mollie, adyen, stripeGehost, weigerUit, mollieBedrag, markProviderEvidence, vrijgave,
    simulatie: simAan ? simulatie : null });

  return { mogelijkheden, kiesAanbieder, maakBetaling, haalBetaling, maakTerugbetaling, haalTerugbetaling,
    haalKlantactie: require('./stripe-klantactie')({ stripe, weigerUit, env }),
    maakBetaalafspraak: afspraken.maakBetaalafspraak, haalBetaalafspraak: afspraken.haalBetaalafspraak };
};
