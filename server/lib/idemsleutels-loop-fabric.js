/* De Loop Fabric-routes hebben een eigen domein-idempotentie op operationId en
   payloadhash. Deze verklaring sluit daarnaast de bestaande vijfsecondenpoort
   aan: een woordelijk gelijke transport-retry is dezelfde overdracht en nooit
   een tweede observatie, recall-dispositie, bronwijziging of bewijslezing.

   INBOX EN PROOF VOEREN ALTIJD UIT. Tot 30 december 2026 stonden ze hier ook als
   `zelfdeVerzoek`. Dat was te ruim: hun lijf is elke keer gelijk, dus wie een les
   vastlegde en binnen vijf seconden de lijst opnieuw vroeg, kreeg de lijst van
   daarvoor. De verborgen overdracht die ze doen (een outbox-checkpoint) is zelf
   replay-safe, dus nog een keer draaien kan geen kwaad. */
'use strict';

const VERS = { nietIdempotent: true, waarom: 'toont de stand van nu; een bewaard antwoord zou een net vastgelegde les of wijziging verzwijgen. De overdracht die meeloopt is zelf replay-safe.' };

const SLEUTELS = {
  'POST /api/loop/observation/inbox': VERS,
  'POST /api/loop/recall/present': { zelfdeVerzoek: true },
  'POST /api/loop/recall/disposition': { zelfdeVerzoek: true },
  'POST /api/loop/proof': VERS,
  'POST /api/bedrijf/loop/procedure/change': { zelfdeVerzoek: true },
  'POST /api/bedrijf/loop/runbook/change': { zelfdeVerzoek: true },
  'POST /api/bedrijf/loop/incident/observe': { zelfdeVerzoek: true },
  'POST /api/bedrijf/loop/incident/lifecycle': { zelfdeVerzoek: true }
};

module.exports = { SLEUTELS };
