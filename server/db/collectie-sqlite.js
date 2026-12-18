/* De bestaande SQLite-collectiepoort: een string bewerkt één collectie,
   een typed descriptor bewerkt meerdere collecties onder één BEGIN IMMEDIATE.
   Het stringcontract, inclusief expliciete grafsteen-herschepping, blijft staan.
   Een geregistreerde collectie (./deelrijen.js) leest en schrijft hier door de
   codec, via ./sqlite-deelrijen.js; het snelpad weigert haar. */
'use strict';
const publiceerCollectie = require('./collectie-publicatie');
const contractVan = require('./collectie-contract');
const { merge3 } = require('./merge');
const { melder } = require('./botsing');
/* Rechtstreeks uit de tracker en niet uit de aangereikte `mutaties`: die is in
   toetsen een vanger met alleen vergeet(), en de serialisatie is geen
   boekhouding van deze poort maar een zuivere functie van de waarde. */
const { serialiseerVoorOpslag } = require('./mutatietracker');
/* De lege verversing van een kaartcollectie heeft een exact snelpad; alles
   wat het niet kan bewijzen, loopt het gewone pad hieronder ongewijzigd. */
const snelpad = require('./collectie-snelpad');
const zijkant = require('./sqlite-deelrijen');

module.exports = ({ db, verbinding, statements, uitStore, naarStore,
  laatsteJson, toegepast, voorcheck, mutaties, deelMemo, bevestigWal }) => function collectieSlotSqlite(sleutel, werk, opties) {
  const contract = contractVan(sleutel, werk);
  if (!db.writable) throw new Error('De SQLite-opslag is niet schrijfbaar.');
  const kv = verbinding();
  let geschreven = false;
  if (opties && opties.duurzaam === true) {
    const uit = require('./sqlite-duurzaam')(kv, () => ({ antwoord: uitvoeren(),
      committed: geschreven, alGelijk: !geschreven }), () =>
      typeof bevestigWal === 'function' && bevestigWal() === true);
    if (!uit.duurzaam) throw new Error('De SQLite-collectiecommit is niet duurzaam bevestigd.');
    return uit.antwoord;
  }
  return uitvoeren();

  function uitvoeren() {
  const { bump, huidig, lees: leesCollectie, up } = statements();
  const waarden = Object.create(null), standen = [];
  let antwoord;
  let snel = null;
  /* Weigert het snelpad nadat het de levende waarde al keurde en
     serialiseerde, dan staat die uitkomst hier (ook een zonder tekst; zie
     de regel na liveJson) en doet het gewone pad keuring en serialisatie
     niet opnieuw: een doorgevallen verversing raakt de levende
     waarde zo even vaak en in dezelfde volgorde als zonder snelpad. Behalve
     als de basis zelf de keuring niet haalt: dan gooit het gewone pad
     hieronder al op de basis en raakte alleen het snelpad de levende waarde,
     een keer; fout en staat zijn gelijk (zie de kop van ./collectie-snelpad.js). */
  const doorval = new Map();
  kv.exec('BEGIN IMMEDIATE');
  try {
    snel = werk === snelpad.ALLEEN_VERVERSEN && zijkant.omgezet(contract.sleutels, laatsteJson) ? snelpad.weiger('deelrijen')
      : snelpad.beslis({ werk, contract, db, lees: leesCollectie, uitStore, laatsteJson, doorval });
    if (snel) {
      snelpad.schrijf(snel, { bump, huidig, up, naarStore });
      kv.exec('COMMIT');
      geschreven = snel.geschreven;
    } else {
    for (const k of contract.sleutels) {
      const gevonden = leesCollectie.get(k), grafsteen = !!(gevonden && gevonden.deleted);
      if (grafsteen) contract.verwijderd(k);
      const rij = gevonden && !grafsteen ? gevonden : null;
      // De oude stringpoort mag een grafsteen opnieuw vullen, uitsluitend
      // vanaf leeg. Getypeerde ontvangsten weigeren de grafsteen hierboven.
      const leeg = Array.isArray(db.data[k]) ? [] : contract.leeg(k);
      // omgezet: de tekst uit memo of rijen, nooit de kopregel zelf
      const deel = zijkant.poortLees(kv, k, rij, laatsteJson, deelMemo);
      const jsonVoor = deel ? deel.tekst : rij ? uitStore(rij.val)
        : JSON.stringify(grafsteen ? leeg : (contract.getypeerd || db.data[k] == null ? contract.leeg(k) : db.data[k]));
      // Typed: een lokale beginstand zonder KV-rij is nog niet duurzaam.
      // De merge neemt hem mee als delta die deze transactie moet vastleggen.
      const dbBasis = JSON.parse(jsonVoor);
      contract.controleer(k, dbBasis);
      if (contract.getypeerd && Object.hasOwn(db.data, k) && !doorval.has(k)) contract.controleer(k, db.data[k]);
      /* DE LEVENDE WAARDE WORDT EEN KEER GELEZEN, als tekst, en daarna alleen
         nog als losse kopie gebruikt. De samenvoeging en de publicatiebasis
         lazen hier db.data[k] zelf: dat is de trackerproxy, en zowel
         JSON.stringify als de veld-voor-veld-vergelijking van merge3 vallen
         op een Proxy in het trage generieke pad. Voor een collectie van
         380 kB kostte een lege verversing zo ruim 30 ms synchroon op de lus
         (De Beproeving, 16 december 2026). De tekst is dezelfde die de
         gewone save schrijft (mutatietracker.serialiseerVoorOpslag), dus de
         uitkomst van de samenvoeging en de basis voor de publicatie blijven
         letterlijk gelijk; alleen de weg ernaartoe is korter. De
         contracttoets hierboven (bij een doorval die van het snelpad) blijft
         de levende waarde zelf keuren. */
      const liveJson = db.data[k] == null ? null
        : doorval.has(k) ? doorval.get(k) : serialiseerVoorOpslag(db.data[k]);
      /* Een levende collectie die de keuring haalt maar geen tekst oplevert
         (een toJSON die undefined geeft, ook een die ERBIJ hangt aan
         Object.prototype), werd hieronder een lege liveVoor, en de
         verversing schreef de rij leeg. Nu gooit dit pad, ook met de
         uitkomst uit `doorval`, en blijft de rij staan. */
      if (db.data[k] != null && typeof liveJson !== 'string')
        throw Object.assign(new Error('De collectie ' + k + ' is niet als tekst te bewaren.'), { code: 'COLLECTIE_TYPE' });
      const liveVoor = liveJson == null ? (Array.isArray(dbBasis) ? [] : {}) : JSON.parse(liveJson);
      /* Staat in de database nog precies wat dit proces het laatst schreef of
         las, dan zijn cachebasis en databasebasis dezelfde tekst. Een tweede
         keer ontleden en keuren levert dezelfde waarde en hetzelfde oordeel. */
      const zelfdeBasis = !!rij && laatsteJson.get(k) === (deel ? deel.kop : jsonVoor);
      const basisJson = zijkant.basis(k, laatsteJson, deelMemo);
      const cacheBasis = zelfdeBasis ? dbBasis : basisJson !== undefined
        ? JSON.parse(basisJson) : (Array.isArray(liveVoor) ? [] : {});
      if (!zelfdeBasis) contract.controleer(k, cacheBasis);
      // Een nooit ingelezen bak is geen lokale verwijdering van verse DB-data.
      const liveMerge = db.data[k] == null && !laatsteJson.has(k) ? dbBasis : liveVoor;
      waarden[k] = grafsteen ? JSON.parse(jsonVoor)
        : JSON.parse(JSON.stringify(merge3(cacheBasis, liveMerge, dbBasis, melder(k))));
      contract.controleer(k, waarden[k]);
      standen.push({ k, gevonden, grafsteen, jsonVoor, deel, kop: deel && deel.kop,
        publicatieBasisJson: liveJson == null ? JSON.stringify(liveVoor) : liveJson, versieNa: null });
    }
    antwoord = contract.getypeerd
      ? werk(waarden, contract.context(standen.map(s => [s.k, !!s.gevonden && !s.grafsteen]))) : werk(waarden[contract.sleutels[0]]);
    if (antwoord && typeof antwoord.then === 'function')
      throw new Error('De bewerker van een collectietransactie mag niet asynchroon zijn.');
    contract.controleerMap(waarden);
    for (const s of standen) {
      s.jsonNa = JSON.stringify(waarden[s.k]);
      s.waardeNa = contract.getypeerd ? JSON.parse(s.jsonNa) : waarden[s.k];
      if (s.jsonNa !== s.jsonVoor) {
        bump.run(); s.versieNa = huidig.get().v;
        s.kop = zijkant.poortSchrijf(kv, s, s.versieNa, waarden[s.k]); // eerst de rijen, dan de kopregel
        up.run(s.k, s.kop || naarStore(s.jsonNa), s.versieNa);
      } else if (s.gevonden) s.versieNa = s.gevonden.ver;
    }
    kv.exec('COMMIT');
    geschreven = standen.some(s => s.jsonNa !== s.jsonVoor);
    }
  } catch (e) {
    try { kv.exec('ROLLBACK'); } catch (x) {}
    throw e;
  }
  if (snel) { snelpad.publiceer(snel, { db, toegepast, laatsteJson, voorcheck }); return antwoord; }
  for (const s of standen) {
    if (s.grafsteen && s.jsonNa === s.jsonVoor && s.versieNa != null) {
      // Een string-no-op boven een grafsteen schept niets opnieuw.
      delete db.data[s.k]; toegepast.set(s.k, Number(s.versieNa));
      mutaties.vergeet(s.k); voorcheck.vergeet(s.k);
      continue;
    }
    const uit = publiceerCollectie({ dataNu: db.data, sleutel: s.k, basisJson: s.publicatieBasisJson,
      commitWaarde: s.waardeNa, commitJson: s.kop || s.jsonNa, versie: s.versieNa, toegepast, laatsteJson });
    zijkant.poortBevestig(kv, s, deelMemo, uit.cacheBijgewerkt);
    voorcheck.vergeet(s.k);
  }
  return antwoord;
  }
};
