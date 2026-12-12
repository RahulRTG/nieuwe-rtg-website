/* Routebevoegdheden voor bearerbewijzen: de houder beheert zijn eigen code,
   de zaak controleert en verzilvert. De onderliggende eigenaar blijft elke
   identiteit, scope en eenmalige claim in de bestaande transactie bewaken.
   Migratie van alle codes en interne hashes zijn geen routebevoegdheid. */
'use strict';
const dienst = require('./dienstlezing');
module.exports = bronnen => Object.freeze({
  codebewijsLid: Object.freeze({
    cadeaukaart: dienst(bronnen.cadeaukaart, ['mijn', 'roteer', 'uitgeef']),
    afhaalcode: dienst(bronnen.afhaalcode, ['uitgeven', 'sluit']),
    tickettoegang: dienst(bronnen.tickettoegang, ['ruimLegacy', 'uitgeven']),
    salonClaimcode: dienst(bronnen.salonClaimcode, ['uitgeven', 'roteer', 'intrekken', 'vindVanLid', 'publiek'])
  }),
  codebewijsZaak: Object.freeze({
    cadeaukaart: dienst(bronnen.cadeaukaart, ['intrek', 'roteer', 'uitgeef', 'verzilver']),
    afhaalcode: dienst(bronnen.afhaalcode, ['claim', 'sluit']),
    tickettoegang: dienst(bronnen.tickettoegang, ['ruimLegacy', 'claim', 'uitgeven']),
    salonClaimcode: dienst(bronnen.salonClaimcode, ['verzilver', 'publiek'])
  })
});
