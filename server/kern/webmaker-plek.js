/* Is er plek voor nog een website?

   VOL BETEKENT WEIGEREN, NOOIT VERDRINGEN. De opslag kapte op zijn maximum met
   slice(): de nieuwe site kwam erin en de oudste viel er stil uit, ook als die
   online stond. Wie toevallig als eerste lid werd, raakte dan zijn site kwijt
   doordat een ander op bewaren drukte. Dezelfde regel als bij de aanvragen van
   de Mall (kern/mall/aanvragen.js): eerder werk blijft staan. */
'use strict';
const PER_LID = 12;         // hoeveel sites een lid mag hebben
const TOTAAL = 20000;       // harde bovengrens op de opslag

function plekVoor(lijst, key, totaal = TOTAAL) {
  if (lijst.filter(x => x.eigenaar === key).length >= PER_LID)
    return { error: 'Je hebt het maximum aantal websites bereikt. Verwijder er eerst een.', status: 400 };
  if (lijst.length >= totaal)
    return { error: 'Nieuwe websites zijn tijdelijk niet mogelijk. Bestaande websites blijven gewoon staan.', status: 503 };
  return null;
}
module.exports = { plekVoor, PER_LID, TOTAAL };
