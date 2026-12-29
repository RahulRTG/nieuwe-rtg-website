'use strict';
/* WELKE DOMEINEN HUN OUDE TOEGANGSGEGEVENS MOETEN OPRUIMEN, en met welke
   handeling. ./toegangsmigraties.js bezit de volgorde en de gereedheid; hier
   staat alleen de verwijzing per domein. Alles is laat gebonden: de kern en de
   Salon ontstaan pas na de middleware, dus niets hiervan wordt bij het bouwen
   gelezen. */
module.exports = ({ kernVan, salonVan, accountsVan, db, bewerkCollectie }) => ({
  accountsKlaar: () => accountsVan().postgresKlaar(),
  salon: () => salonVan().migreerAlles(),
  samen: () => kernVan().samenRtf.migreerAlles(),
  boarding: () => kernVan().lucht.migreerBoardingPasses(),
  werk: () => kernVan().bedrijf.migreerSleutels(bewerkCollectie),
  woorden: () => kernVan().swMigreer(),
  stemmen: () => require('./stemgeheim-overgang')({ verzamelingen: () => db.data, bewerkCollectie,
    merk: accountsVan().merkVoor, veeg: require('../db/sqlite').veegSqlite })(),
  partner: () => kernVan().partnerOudeCodes.migreerOudeCodes()
});
