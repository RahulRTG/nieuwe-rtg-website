/* Eén uitvoering van de expliciete overgangstabellen. De toegestane stappen
   blijven eigendom van iedere commerciële levensloop. */
'use strict';
module.exports = tabel => (van, naar) =>
  Array.isArray(tabel[van]) && tabel[van].includes(naar);
