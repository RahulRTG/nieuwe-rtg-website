'use strict';

/* Eén eigenaar voor de gereedheid van toegangsmigraties. De opslagmotor kan
   al lezen terwijl oude bearers nog bruikbaar zijn. Deze poort opent daarom
   pas na ALLE zeven commits; een mislukte WerkOS- of partnermigratie mag de
   eerdere Salon/Samen/boarding-resultaten niet als volledige gereedheid tonen.
   De sleutelwoorden zijn geen bearer, maar hun oude rijen waren met alleen de
   opslag na te rekenen; ook dat moet weg zijn voordat het verkeer begint. Voor
   een oude stem met een mens eraan geldt hetzelfde (./stemgeheim-overgang.js).
   De migratiehandelingen zijn laat gebonden: de domeinen ontstaan pas na de
   middleware, maar vóór listen() of een promotie uit standby. */
module.exports = function maakToegangsmigraties({ store, motorKlaar, accountsKlaar,
  startPostgres, salon, samen, boarding, werk, woorden, stemmen, partner }) {
  let migratiesKlaar = false;
  const stappen = [
    ['Salon-claimcode', salon], ['FoundationOS Samen', samen],
    ['TravelOS boarding-pass', boarding], ['WerkOS-sleutel', werk],
    ['sleutelwoorden', woorden], ['stemgeheim', stemmen], ['B21 (oude personeelscodes)', partner]
  ];

  function opslagKlaar() {
    return migratiesKlaar && motorKlaar() && accountsKlaar();
  }

  function migreerLokaleToegang() {
    if (store === 'postgres') return;
    migratiesKlaar = false;
    for (const [naam, migreer] of stappen) {
      const uit = migreer();
      if (uit && typeof uit.then === 'function')
        throw new Error('Lokale ' + naam + '-migratie committe niet synchroon.');
    }
    migratiesKlaar = true;
  }

  async function startPostgresMetToegang(voorGereed) {
    if (store !== 'postgres') return false;
    migratiesKlaar = false;
    const gestart = await startPostgres(async () => {
      for (const [, migreer] of stappen) await migreer();
      if (typeof voorGereed === 'function') await voorGereed();
    });
    migratiesKlaar = gestart === true;
    return gestart;
  }

  return Object.freeze({ opslagKlaar, migreerLokaleToegang, startPostgresMetToegang });
};
