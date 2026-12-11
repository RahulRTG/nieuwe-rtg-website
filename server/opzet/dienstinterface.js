/* Een diensteninterface geeft alleen eigen, aanwezige bronvelden door.
   De eigenaar behoudt zijn context; afnemers kunnen geen bevoegdheden toevoegen. */
'use strict';
module.exports = (bron, namen) => Object.freeze(Object.fromEntries(namen.map(naam => {
  if (!Object.hasOwn(bron, naam) || bron[naam] === undefined)
    throw new Error('Dienstinterface mist ' + naam);
  return [naam, bron[naam]];
})));
