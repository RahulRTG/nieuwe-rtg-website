/* Een reiziger bevestigt zijn eigen invoer en beheert uitnodigingen voor zijn
   gezelschap. Het kantoor bereidt programma's voor. Beide spreken dezelfde
   dossier- en uitnodigingseigenaren aan, zonder elkaars beheerhandelingen. */
'use strict';
const dienst = require('./dienstlezing');
module.exports = bronnen => Object.freeze({
  reisDossierLid: Object.freeze({
    invoer: Object.freeze({ ...dienst(bronnen.invoer, ['lees', 'bevestig', 'mijn', 'weg']),
      get SOORTEN() { return bronnen.invoer().SOORTEN; } }),
    reisuitnodiging: dienst(bronnen.reisuitnodiging, ['open', 'eisOp', 'nodigUit', 'lijst', 'trekIn', 'roteer'])
  }),
  reisDossierKantoor: Object.freeze({
    invoer: dienst(bronnen.invoer, ['leesVoor']),
    reisuitnodiging: dienst(bronnen.reisuitnodiging, ['bewaarProgramma', 'zetKlaar', 'lijst', 'trekIn', 'roteer'])
  })
});
