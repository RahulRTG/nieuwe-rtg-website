/* Routeproeven gebruiken dezelfde transactie-, communicatie- en codebewijsinterfaces als de
   productie-opstart. Alleen de aangeleverde opslag en bezorgadapters zijn fixtures. */
'use strict';
module.exports = kern => Object.assign(kern,
  require('../server/opzet/transactietoegang')(kern),
  require('../server/opzet/communicatietoegang')({ comm: () => kern.comm, commGast: () => kern.commGast }),
  require('../server/opzet/codebewijstoegang')({
    cadeaukaart: () => kern.cadeaukaart, afhaalcode: () => kern.afhaalcode,
    tickettoegang: () => kern.tickettoegang, salonClaimcode: () => kern.salonClaimcode
  }));
