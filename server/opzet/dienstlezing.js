/* Een bevroren methodenvenster met late bronbinding. Geen bron of ophaler
   wordt gedeeld; aanroepen behouden de context van de actuele eigenaar. */
'use strict';
function leerdienst(lees, namen) {
  return Object.freeze(Object.fromEntries(namen.map(naam => [naam, (...args) => {
    const bron = lees();
    if (!bron || !Object.hasOwn(bron, naam) || typeof bron[naam] !== 'function')
      throw new Error('Leerdienst is niet beschikbaar: ' + naam);
    return Reflect.apply(bron[naam], bron, args);
  }])));
}
module.exports = leerdienst;
