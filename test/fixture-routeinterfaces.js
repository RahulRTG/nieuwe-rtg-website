/* Routeproeven gebruiken dezelfde transactie-, communicatie- en codebewijsinterfaces als de
   productie-opstart. Alleen de aangeleverde opslag en bezorgadapters zijn fixtures. */
'use strict';
const niets = () => {};
/* Zonder reserveringen valt er niets te verrekenen; dezelfde module als in productie. */
const tafelgeld = () => require('../server/kern/ervaring/tafel-verrekenen')({ reserveringen: () => [], save: niets, vindTafel: () => null,
  zetTerug: niets, werkTerugAf: niets, meldGeld: niets, nu: () => new Date().toISOString() });
module.exports = kern => Object.assign(kern,
  kern.reserveringUitzondering ? {} : { reserveringUitzondering: { geld: tafelgeld() } },
  require('../server/opzet/transactietoegang')(kern),
  require('../server/opzet/communicatietoegang')({ comm: () => kern.comm, commGast: () => kern.commGast }),
  require('../server/opzet/codebewijstoegang')({
    cadeaukaart: () => kern.cadeaukaart, afhaalcode: () => kern.afhaalcode,
    tickettoegang: () => kern.tickettoegang, salonClaimcode: () => kern.salonClaimcode
  }));
