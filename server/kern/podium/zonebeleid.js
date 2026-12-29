/* De zonedefinities, standaardkeuze en veilige erfenis van het Podium.
   Toegangsbesluiten lezen dit beleid; het register verleent zelf niets. */
'use strict';
const ZONES = { __proto__: null,
  open: {
    naam: 'Live', omschrijving: 'Open voor alle leden: gaming, muziek, praten, sport, les.',
    kijken: { lid: true }, zenden: { goedkeuring: true },
    geld: ['cadeau'], index: 'gedeeld', wachtrij: 'open'
  },
  creator: {
    naam: 'Creator', omschrijving: 'Voor makers met een club eromheen: maandabonnement en cadeaus.',
    kijken: { lid: true }, zenden: { goedkeuring: true },
    geld: ['cadeau', 'abonnement'], index: 'gedeeld', wachtrij: 'open'
  },
  evenement: {
    naam: 'Events', omschrijving: 'Concert, wedstrijd of premiere op een kaartje. Wie geen kaartje heeft, komt er niet in.',
    kijken: { lid: true, kaartje: true }, zenden: { goedkeuring: true },
    geld: ['kaartje', 'cadeau'], index: 'gedeeld', wachtrij: 'open'
  },
  besloten: {
    naam: 'Besloten', omschrijving: 'Een op een, een kleine groep, coaching. Alleen wie de maker uitnodigt.',
    kijken: { lid: true, uitnodiging: true }, zenden: { goedkeuring: true },
    geld: ['cadeau'], index: 'geen', wachtrij: 'open'
  },
  beperkt: {
    naam: '18+', omschrijving: 'Een afgescheiden wereld met een eigen deur, eigen lijst en eigen wachtrij.',
    kijken: { lid: true, geverifieerd: true, minLeeftijd: 18 },
    zenden: { goedkeuring: true, geverifieerd: true, minLeeftijd: 18 },
    geld: ['cadeau', 'abonnement'], index: 'apart', wachtrij: 'beperkt'
  },
  zaak: {
    naam: 'Business', omschrijving: 'Interne uitzending van een organisatie: town hall, training, aandeelhouders. Alleen wie er werkt komt binnen.',
    kijken: { lid: true, organisatie: true }, zenden: { organisatie: true, leiding: true },
    /* Geen geld. Een town hall die fooien aanneemt van het eigen personeel is
       geen town hall; en een training verkoopt hier geen kaartjes -- dat is
       een evenement en dus een andere zone. */
    geld: [], index: 'geen', wachtrij: 'zaak'
  },
  handel: {
    naam: 'Commerce', omschrijving: 'Live verkopen: productkaarten met een prijs en voorraad, afrekenen tijdens de uitzending.',
    kijken: { lid: true }, zenden: { goedkeuring: true },
    geld: ['cadeau', 'verkoop'], index: 'gedeeld', wachtrij: 'open'
  }
};

const STANDAARD = 'open';
// wat een kanaal krijgt dat nog van voor de zones is: de deur waar het achter stond
const ERFENIS = 'beperkt';

module.exports = { ZONES, STANDAARD, ERFENIS };
