/* Providervereisten en toegestane administratieve fasen. De regielaag
   toetst de werkelijke configuratie en betaalbewijzen tegen deze catalogus. */
'use strict';
const PROVIDERS = Object.freeze({ __proto__: null,
  stripe: {
    naam: 'Stripe', aanmeldUrl: 'https://dashboard.stripe.com/register',
    uitleg: 'Sterk voor kaarten, iDEAL, wallets en internationale betalingen.',
    vereist: [
      ['STRIPE_SECRET_KEY', 'API-koppeling'],
      ['STRIPE_WEBHOOK_SECRET', 'Ondertekende terugmeldingen'],
      ['APP_URL', 'Vaste terugkeer- en webhookadressen']
    ]
  },
  mollie: {
    naam: 'Mollie', aanmeldUrl: 'https://my.mollie.com/dashboard/signup',
    uitleg: 'Sterk voor Nederland en Europa, met een eenvoudige betaalervaring.',
    vereist: [
      ['MOLLIE_API_KEY', 'API-koppeling'],
      ['APP_URL', 'Vaste terugkeer- en webhookadressen']
    ]
  },
  adyen: {
    naam: 'Adyen', aanmeldUrl: 'https://www.adyen.com/contact/sales',
    uitleg: 'Enterprise-rail voor internationale groei, risico en omnichannel.',
    vereist: [
      ['ADYEN_API_KEY', 'API-koppeling'],
      ['ADYEN_MERCHANT_ACCOUNT', 'Merchant-account'],
      ['ADYEN_HMAC_KEY', 'Ondertekende terugmeldingen'],
      ['ADYEN_CHECKOUT_BASE_URL', 'Live Checkout API-adres'],
      ['APP_URL', 'Vaste terugkeer- en webhookadressen']
    ]
  }
});

const FASES = Object.freeze([
  'niet-gestart', 'aanvraag', 'controle', 'goedgekeurd', 'techniek',
  'proef', 'live', 'gepauzeerd', 'probleem'
]);
const FASE_LABEL = Object.freeze({
  'niet-gestart': 'Nog niet gestart', aanvraag: 'Aanvraag loopt',
  controle: 'Provider controleert', goedgekeurd: 'Account goedgekeurd',
  techniek: 'Technische koppeling', proef: 'Proefbetaling', live: 'Live',
  gepauzeerd: 'Gepauzeerd', probleem: 'Probleem'
});
const IT_FASES = new Set(['aanvraag', 'controle', 'goedgekeurd', 'techniek', 'proef', 'gepauzeerd', 'probleem']);


module.exports = { PROVIDERS, FASES, FASE_LABEL, IT_FASES };
