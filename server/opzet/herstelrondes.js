/* DE HERSTELRONDES VAN ELKE VIJF MINUTEN: werk dat vastligt maar niet af is, en waar niemand voor terugkwam.

   Zij staan hier en niet in de `setInterval` van ./start.js, om dezelfde reden als ./onderhoud.js: daar kan geen toets bij.
   De ene ronde wacht niet op de andere, en een die misgaat houdt de rest niet tegen. */
'use strict';

const { klokbeurt } = require('../lib/klokbeurt');

module.exports = ({ kern, openBonnen, log }) => {
  const kassabon = require('../kern/kassa/betaalbon')(kern);
  const rondes = [
    // een ritaanvraag waar geen chauffeur op kwam (../kern/mobiliteit/verloop.js); alleen een beurt als er iets te doen is
    ['ritverloop', () => kern.mobiliteitKlok && klokbeurt('ritverloop', kern.mobiliteitKlok.ritVerloopRonde, { als: kern.mobiliteitKlok.ritVerloopNodig })],
    // een kaartje van RTG Podium waarvan het antwoord wegviel (../kern/podium/kaartnaloop.js)
    ['podiumkaartjes', () => kern.podiumEvenement && klokbeurt('podiumkaartjes', kern.podiumEvenement.naloop, { als: kern.podiumEvenement.naloopNodig })],
    // een koop in de winkel van de Foundation waarvan het antwoord wegviel (../kern/rtfos/winkel-naloop.js)
    ['stichtingswinkel', () => kern.rtfos && klokbeurt('stichtingswinkel', kern.rtfos.winkel.naloop.ronde, { als: kern.rtfos.winkel.naloop.nodig })],
    // een ritbetaling waarvan het antwoord wegviel (../kern/mobiliteit/ritnaloop.js)
    ['ritbetalingen', () => { const n = kern.mobiliteitKlok && kern.mobiliteitKlok.ritNaloop; return n && klokbeurt('ritbetalingen', n.ronde, { als: n.nodig }); }],
    // een rit die is betaald en geen factuur kreeg (../kern/mobiliteit/ritfactuur.js)
    ['ritfacturen', () => kern.mobiliteitKlok && kern.mobiliteitKlok.ritFactuurRonde && kern.mobiliteitKlok.ritFactuurRonde()],
    // een bestelling of rit uit de app waarvan het antwoord op de betaling wegviel (../kern/ervaring/leden/betaalnaloop.js)
    ['app-betalingen', () => { const n = kern.ervaringLid && kern.ervaringLid.betaalNaloop;
      return n && klokbeurt('app-betalingen', () => n.ronde({ order: kern.betaalOrderVoor, ride: kern.betaalRitVoor }), { als: n.nodig }); }],
    // bevestigd geld waarvan de afhandeling strandde: dat wacht niet tot de betaaldienst zich nog eens meldt
    ['betaalwaarheid-herstel', () => kern.betaalWaarheid?.ronde?.()],
    // een verkoop op de winkelvloer waarvan het antwoord van de betaling wegviel (../kern/retail/openbonnen.js)
    ['open-bonnen', () => openBonnen({ naloop: kern.pay.kasNaloop, facturatie: kern.facturatie })],
    // een betaling aan de gewone kassa waarvan de bon wegviel (../kern/kassa/betaalbon.js)
    ['kassabonnen', () => kassabon.ronde()],
    ['abonnementen-herstel', async () => {
      const r = await kern.aanmeldingen?.automatisch?.ronde();
      if (r?.fouten?.length) log.warn('Abonnementen vragen herstel', { aantal: r.fouten.length });
    }]
  ];
  return () => Promise.all(rondes.map(async ([bron, doe]) => { try { await doe(); } catch (e) { log.uitzondering(e, { bron }); } }));
};
