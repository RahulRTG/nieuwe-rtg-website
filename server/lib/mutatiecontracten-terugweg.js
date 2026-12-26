/* De contracten van een terugweg: iets dat open staat intrekken of afsluiten.
   Een deelbestand van ./mutatiecontracten.js, omdat dat aan zijn leesgrens zit;
   de volgorde hieronder is de overschrijfvolgorde die daar stond. */
'use strict';

const CONTRACTEN = Object.assign({},
  require('./mutatiecontracten-voorstelintrek').CONTRACTEN,
  /* RTG One: afsluiten met een reden, nooit verwijderen. */
  require('./mutatiecontracten-rtgone-afsluiten').CONTRACTEN
);

module.exports = { CONTRACTEN };
