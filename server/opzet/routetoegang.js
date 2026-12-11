/* Samenstelling van beperkte route-interfaces. Alleen deze opstarteigenaar
   kent de interne diensten; routers ontvangen de benoemde mogelijkheden. */
'use strict';
module.exports = function koppelRoutetoegang(kern) {
  Object.assign(kern, require('./leertoegang')({
    appbieb: () => kern.appbieb,
    beroepenbieb: () => kern.beroepenbieb,
    bibliothecaris: () => kern.bibliothecaris,
    bijles: () => kern.bijles,
    leerstof: () => kern.leerstof,
    onderwijs: () => kern.onderwijs,
    reisbieb: () => kern.reisbieb,
    rtfbieb: () => kern.rtfbieb,
    schoolbieb: () => kern.schoolbieb,
    vervolg: () => kern.vervolg
  }));
  Object.assign(kern, require('./webtoegang')({
    atelierweb: kern.atelierweb,
    webmaker: kern.webmaker,
    webmakerAi: kern.webmakerAi,
    webplatform: kern.webplatform
  }));
  Object.assign(kern, require('./servicetoegang')({
    serviceBevestiging: () => kern.serviceBevestiging,
    serviceFoutsignaal: () => kern.serviceFoutsignaal,
    serviceGesprek: () => kern.serviceGesprek,
    serviceKeuzes: () => kern.serviceKeuzes,
    serviceLoop: () => kern.serviceLoop,
    serviceMachtiging: () => kern.serviceMachtiging,
    serviceMens: () => kern.serviceMens,
    servicePersoonlijk: () => kern.servicePersoonlijk,
    serviceZaken: () => kern.serviceZaken
  }));
  Object.assign(kern, require('./werelduitlegtoegang')({
    geldgraaf: () => kern.geldgraaf, geldbeleid: () => kern.geldbeleid,
    socialegraaf: () => kern.socialegraaf, socialecommand: () => kern.socialecommand
  }));
};
