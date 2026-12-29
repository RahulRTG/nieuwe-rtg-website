/* EEN BETALING IS EEN VASTLEGGING, ook in een herstelronde.

   De rondes in ./afhandeling.js, ./hervat.js en ./terugveeg.js lopen op een klok en
   hebben dus geen verzoek dat hun werk vastlegt (../../db/achtergrondverzoek.js).
   Per betaling, en niet per ronde: dan loopt er dezelfde weg als wanneer de klant
   zelf op de knop drukt, en als er een botst staan de andere al vast. Een beurt die
   misgaat wordt gemeld en komt de volgende ronde terug; de rest gaat door.

   Lees de rij BINNEN de beurt opnieuw uit de administratie. */
'use strict';
const { voer } = require('../../db/achtergrondverzoek');

module.exports = log => async function beurt(betaling, fn) {
  try { return await voer(fn); }
  catch (e) {
    if (log && log.uitzondering) log.uitzondering(e, { bron: 'betaalwaarheid-herstel', betaling });
    return undefined;
  }
};
