/* De providerwaarheid wordt vóór de herstelregie samengesteld. Alleen de
   twee bestaande herstelacties worden aan die regie doorgegeven. */
module.exports = (ctx) => {
  const { db, save, bewerkCollectie, crypto, betaal, nu, log, env } = ctx;
/* Eén blijvende waarheid voor inkomende betalingen, vóór routes en webhooks
   worden bedraad. Ze hangt niet aan Stripe of Mollie: providers leveren alleen
   gebeurtenissen aan. Daardoor kan een zaak van rail wisselen zonder dat de
   betekenis van "betaald" mee verhuist. */
const betaalWaarheid = require('../kern/betaalwaarheid')({
  d: () => db.data, crypto, betaal, nu, log,
  // Een onbeperkte save zou ook een omringende duurzame betaalbundel verbreden.
  save: () => typeof save.bestaande === 'function'
    ? save.bestaande(['betaalWaarheid', 'betaalWaarheidMeldingen']) : save(),
  // Ook de globale herstelronde moet eerst de bestaande gedeelde KV lezen.
  // PG-HTTP heeft een eigen requestwerkkopie: een gewone vroege collectiecommit
  // zou haar vak wissen. Daar blijft de bestaande voorbereiding/requestcommit
  // eigenaar; deze haak ververst uitsluitend buiten zo'n open context.
  // Geen provider-I/O onder het slot en geen tweede opslag naast deze waarheid.
  // De lege bewerker komt van de opslagingang zelf: alleen die ene functie
  // opent het exacte snelpad. Een ingang zonder (een toetsdubbel) krijgt een
  // gewone lege bewerker en loopt dan het gewone pad.
  ververs: bewerkCollectie ? () => {
    if (require('../db/verzoekcontext').huidige()?.open) return;
    return bewerkCollectie({ betaalWaarheid: 'kaart' }, bewerkCollectie.alleenVerversen || (() => {}));
  } : undefined,
  // Vast voordat de bank wordt gebeld, en zodra zij antwoordt (../kern/betaalwaarheid/start.js).
  // `keur` mag daarbij nog nee zeggen, op de stand die op dat moment vaststaat (../kern/betaalwaarheid/bron.js).
  // `stap` noemt de betaling waar het om gaat, als dezelfde stap nog eens mag (../db/vroegestap.js).
  // Het bewijs van de betaling gaat in dezelfde vastlegging mee: nooit het een zonder het ander.
  vast: (keur, stap) => require('../db/blijvend').nuVast(bewerkCollectie,
    { betaalWaarheid: 'kaart', betaalWaarheidMeldingen: 'kaart' }, keur, stap, ['trustEvidence'])
});
const betaalRegie = require('../kern/betaalregie')({
  d: () => db.data, save, betaal, env, nu,
  afhandeling: { terugAfhandelen: b => betaalWaarheid.terugAfhandelen(b), controleAfronden: b => betaalWaarheid.controleAfronden(b) }
});

  return { betaalWaarheid, betaalRegie };
};
