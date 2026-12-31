/* OPZEGGEN: wanneer een opzegging ingaat, haar uitvoeren en haar herroepen. Hoort bij
   ../contract.js; `zet` bewaakt daar welke stap mag en legt hem vast. */
'use strict';
const { STATUS } = require('./vorm');
const { plusMaanden } = require('./verplichting');

module.exports = ({ zet, tijd }) => {
  /* WANNEER EEN OPZEGGING INGAAT -- de som, zonder hem uit te voeren.

     Apart van `zegOp` omdat er een tweede vrager is: een lid hoort te kunnen
     LEZEN wat opzeggen gaat doen voordat hij drukt. Dat mag niet met een proef op
     een wegwerpkopie, want `zet()` hieronder roept `save()` aan -- dan schrijft
     een voorbeeld dat niets verandert alsnog de hele database. En overtypen bij
     de vrager mag ook niet (LAT regel 4): dan leest het lid vooraf een andere
     datum dan hij krijgt. Dus EEN functie, twee aanroepers; AFSPRAAK.md
     par. 14.1 heeft de hele toedracht. */
  function opzegEinde(c, opDatum) {
    if (!c) return null;
    const vanaf = opDatum || new Date(tijd()).toISOString();
    const naOpzeg = plusMaanden(vanaf, c.opzegMaanden);
    const minEind = plusMaanden(c.startAt, c.minimumMaanden);
    return new Date(naOpzeg) > new Date(minEind) ? naOpzeg : minEind;
  }

  /* Opzeggen. De einddatum wordt UITGEREKEND en niet ingevoerd: opzegtermijn
     vanaf nu, maar nooit voor het einde van de minimumtermijn -- anders zou
     opzeggen in maand twee de verbintenis van twaalf maanden opheffen. */
  function zegOp(c, opDatum) {
    if (!c) return { error: 'geen contract' };
    return zet(c, STATUS.OPZEGGEND, { eindigtOp: opzegEinde(c, opDatum) });
  }

  /* De opzegging herroepen, zolang de einddatum niet is bereikt. Dezelfde afspraak loopt
     door: bedrag, termijn en prijsslot blijven zoals ze waren. */
  function herroepOpzegging(c) {
    if (!c || c.status !== STATUS.OPZEGGEND) return { error: 'Deze afspraak is niet opgezegd.' };
    if (!(Date.parse(c.eindigtOp) > new Date(tijd()).getTime())) return { error: 'De einddatum is voorbij.' };
    return zet(c, STATUS.ACTIEF, { eindigtOp: null });
  }

  return { opzegEinde, zegOp, herroepOpzegging };
};
