/* Leden spreken als zichzelf; zaakroutes leiden hun gespreksidentiteit af uit
   de leverancierssessie. Beide krijgen alleen hun eigen bericht- en gastbrug.
   Moderatie, migratie en interne opslag blijven buiten deze routevensters. */
'use strict';
const dienst = require('./dienstlezing');
module.exports = bronnen => {
  const lid = dienst(bronnen.comm, ['bericht', 'concept', 'gesprek', 'gesprekMaak', 'inbox', 'lees', 'levensteken',
    'magErin', 'nudge', 'reactie', 'tegenover', 'tussen', 'typtNu', 'vlag', 'wijzig', 'wis', 'zoek', 'verlaat', 'controleerContext']);
  const zaak = Object.freeze({ ...dienst(bronnen.comm, ['bericht', 'gesprek', 'gesprekVan', 'inbox', 'lees',
    'levensteken', 'magErin', 'tussen', 'typtNu', 'zoek']), get LADEN() { return bronnen.comm().LADEN; } });
  const gastLid = dienst(bronnen.commGast, ['berichten', 'bestaand', 'leesGast', 'stuurGast', 'voorLid']);
  const gastZaak = dienst(bronnen.commGast, ['berichten', 'bestaand', 'leesZaak', 'stuurZaak', 'voorZaak']);
  return Object.freeze({
    communicatieLid: Object.freeze({
      get comm() { const bron = bronnen.comm(); return bron ? lid : bron; },
      get commGast() { const bron = bronnen.commGast(); return bron ? gastLid : bron; }
    }),
    communicatieZaak: Object.freeze({
      get comm() { const bron = bronnen.comm(); return bron ? zaak : bron; },
      get commGast() { const bron = bronnen.commGast(); return bron ? gastZaak : bron; }
    })
  });
};
