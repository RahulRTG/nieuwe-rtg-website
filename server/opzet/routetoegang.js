/* Samenstelling van beperkte route-interfaces. Alleen deze opstarteigenaar
   kent de interne diensten; routers ontvangen de benoemde mogelijkheden. */
'use strict';
module.exports = function koppelRoutetoegang(kern) {
  kern.rtmail.identiteit = require('../kern/rtmail-wie')(kern);
  Object.assign(kern, require('./reisdossiertoegang')({ invoer: () => kern.invoer, reisuitnodiging: () => kern.reisuitnodiging }));
  Object.assign(kern, require('./communicatietoegang')({ comm: () => kern.comm, commGast: () => kern.commGast }));
  Object.assign(kern, require('./salontoegang')({ salon: () => kern.salon,
    salonItemsVan: (...args) => kern.salonItemsVan(...args),
    salonProfielCompleet: (...args) => kern.salonProfielCompleet(...args),
    planning: require('../kern/salon/planning')(require('../db')),
    legGeplandVast: require('../kern/salon/gepland')(require('../db')) }));
  Object.assign(kern, require('./codebewijstoegang')({
    cadeaukaart: () => kern.cadeaukaart,
    afhaalcode: () => kern.afhaalcode,
    tickettoegang: () => kern.tickettoegang,
    salonClaimcode: () => kern.salonClaimcode
  }));
  Object.assign(kern, require('./transactietoegang')({
    orderMetRef: kern.orderMetRef,
    ordersVanKlant: kern.ordersVanKlant,
    ordersVoegToe: kern.ordersVoegToe,
    boekingMetRef: kern.boekingMetRef,
    boekingenVanKlant: kern.boekingenVanKlant,
    boekingenVanZaak: kern.boekingenVanZaak,
    boekingenVoegToe: kern.boekingenVoegToe,
    txLedgerActief: kern.txLedgerActief,
    txLedgerVanKlant: kern.txLedgerVanKlant,
    txLedgerTel: kern.txLedgerTel,
    ordersVanZaak: kern.ordersVanZaak,
    zakelijkeAankopenVan: key => kern.aankoop.mijn(key, 5000).aankopen // voor zijn gegevensdownload
  }));
  Object.assign(kern, require('./etentoegang')({
    korting: () => kern.etenKorting, lus: () => kern.etenLus, betaling: () => kern.betaalWaarheid, geldbeeld: () => kern.geldgraaf
  }));
  Object.assign(kern, require('./leertoegang')({
    appbieb: () => kern.appbieb,
    beroepenbieb: () => kern.beroepenbieb,
    bibliothecaris: () => kern.bibliothecaris,
    bijles: () => kern.bijles,
    leerstof: () => kern.leerstof,
    leerstofNakijk: () => kern.leerstofNakijk,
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
  Object.assign(kern, require('./kanalentoegang')({
    rtmailSchrijf: () => kern.rtmailSchrijf, webmaker: () => kern.webmaker,
    rtmail: () => kern.rtmail, db: () => kern.db, facturatie: () => kern.facturatie,
    // De interne kanaaladapter bindt aan de eigenaar; routes houden hun beperkte vensters.
    commGast: () => kern.commGast, comm: () => kern.comm, notify: () => kern.notify,
    bedrijf: () => (require('../config/werkos-vrijgave').open() ? kern.bedrijf : null), aansluiting: () => kern.aansluiting, rtmailTeam: () => kern.rtmailTeam,
    mall: () => kern.mall && kern.mall.mallAanvragen, save: () => kern.save, accounts: () => kern.accounts
  }));
  Object.assign(kern, require('./servicetoegang')({
    klacht: () => kern, // de klachtenlijst van de ledenbalie; alleen de vier benoemde handelingen gaan door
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
  Object.assign(kern, require('./zorgtoegang')({
    // De kantooropvang bestaat nu; kinderopvang wordt later onder opvang opgebouwd.
    opvangKantoor: kern.opvang,
    opvang: () => kern.opvang, opvangwijzer: () => kern.opvangwijzer,
    vakschema: () => kern.vakschema
  }));
  Object.assign(kern, require('./thuistoegang')({ thuis: () => kern.thuis }));
  kern.reisInzage = require('./reislezing')({
    wijzer: land => kern.reiswijzer(land), landen: () => kern.reisLanden(),
    reizen: key => kern.mijnReizen(key), wereld: key => kern.reiswereld.komend(key),
    wacht: key => kern.reiswacht.wacht(key)
  });
};
