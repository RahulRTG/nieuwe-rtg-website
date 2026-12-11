/* Sollicitant, werkgever en vacaturelezers ontvangen alleen hun eigen
   werkoperaties. De berichtopslag en bezorgkanalen blijven bij maakWerk;
   sessie-, leeftijds- en managercontroles blijven in hun bestaande routes. */
'use strict';
const werkdeur = require('./dienstinterface');
module.exports = bron => Object.freeze({
  werkKnelpunt: werkdeur(bron, ["openVacatures"]),
  werkLid: werkdeur(bron, ["applyChatVertaald","chatStuur","meldWerkgever","openVacatures","trChat"]),
  werkKantoor: werkdeur(bron, ["trChat"]),
  werkPayroll: werkdeur(bron, ["openVacatures"]),
  werkZaak: werkdeur(bron, ["applyChatVertaald","chatStuur","ensureApplyChat","notifyApplicant","trChat"]),
  werkWereld: werkdeur(bron, ["openVacatures"]),
  werkNetwerk: werkdeur(bron, ["openVacatures"])
});
