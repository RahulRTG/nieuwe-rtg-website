/* Uitleg krijgt uitsluitend leeshandelingen. Beleidswijzigingen en sociale
   bevestigingen blijven aan de route van het lid, met haar bestaande poorten. */
'use strict';
const dienst = require('./dienstlezing');
module.exports = bronnen => Object.freeze({
  geldLid: Object.freeze({
    geldbeleid: dienst(bronnen.geldbeleid, ["grensWeg","grensZet","grenzen","log","potReserveer","potWeg","potZet","potten","regelVooruitblik","regelWeg","regelZet","regels","vast","verifieerLog"]),
    geldgraaf: dienst(bronnen.geldgraaf, ["cockpit"])
  }),
  geldUitleg: Object.freeze({
    geldgraaf: dienst(bronnen.geldgraaf, ["cockpit"]),
    geldbeleid: dienst(bronnen.geldbeleid, ["regels"])
  }),
  socialeRegie: Object.freeze({
    socialegraaf: dienst(bronnen.socialegraaf, ["beeld","lijn"]),
    socialecommand: dienst(bronnen.socialecommand, ["bevestig","command","log","logBeleid"])
  }),
  socialeUitleg: Object.freeze({
    socialegraaf: dienst(bronnen.socialegraaf, ["beeld"]),
    socialecommand: dienst(bronnen.socialecommand, ["command"])
  })
});
