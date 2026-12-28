/* De bestaande SQLite-collectiepoort: een string bewerkt één collectie,
   een typed descriptor bewerkt meerdere collecties onder één BEGIN IMMEDIATE.
   Het stringcontract, inclusief expliciete grafsteen-herschepping, blijft staan. */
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
const { onveranderd } = require('./collectie-snelpad-bewijs');
const gekeurd = require('./collectie-gekeurd')();
const vast = require('./collectie-vast');

module.exports = ({ db, verbinding, statements, uitStore, naarStore,
  laatsteJson, toegepast, voorcheck, mutaties, bevestigWal }) => function collectieSlotSqlite(sleutel, werk, opties) {
  return require('./collectie-afwijzing').poging(stap => {
  const contract = contractVan(sleutel, werk, opties);
  if (contract.vergelijk) { contract.vergelijk.poort('sqlite'); opties = contract.opties; }
  if (!db.writable) throw new Error('De SQLite-opslag is niet schrijfbaar.');
  const kv = verbinding();
  let geschreven = false, commitVerstuurd = false, bevestigd = false, publicatie;
  try {
  if (opties && opties.duurzaam === true) {
    const uit = require('./sqlite-duurzaam')(kv, () => ({ antwoord: uitvoeren(),
      committed: geschreven, alGelijk: !geschreven }), () =>
      typeof bevestigWal === 'function' && bevestigWal() === true);
    if (!uit.duurzaam) throw new Error('De SQLite-collectiecommit is niet duurzaam bevestigd.');
    bevestigd = true;
    if (publicatie) publicatie();
    return uit.antwoord;
  }
  return uitvoeren();
  } catch (e) {
    if (contract.vergelijk) Object.assign(e, { collectieCommit: bevestigd ? 'bevestigd' : commitVerstuurd ? 'onbekend' : 'afgewezen', herlezen: commitVerstuurd });
    throw e;
  }

  function uitvoeren() {
  const { bump, huidig, lees: leesCollectie, up } = statements();
  const waarden = Object.create(null), standen = [];
  let antwoord;
  let snel = null;
  /* Weigert het snelpad nadat het de levende waarde al keurde en
     serialiseerde, dan staat die uitkomst hier (ook een zonder tekst; zie
     de regel na liveJson) en doet het gewone pad keuring en serialisatie
     niet opnieuw: een doorgevallen verversing raakt de levende
     waarde zo even vaak en in dezelfde volgorde als zonder snelpad, zolang
     geen ingebouwd prototype vervuild is (derde grens in de kop van
     ./collectie-snelpad.js). Behalve als de basis zelf de keuring niet
     haalt: dan gooit het gewone pad hieronder al op de basis en raakte
     alleen het snelpad de levende waarde, een keer; fout en staat zijn
     gelijk (zie de kop van ./collectie-snelpad.js). */
  const doorval = new Map();
  kv.exec('BEGIN IMMEDIATE');
  try {
    snel = snelpad.beslis({ werk, contract, db, lees: leesCollectie, uitStore, laatsteJson, doorval });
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
      const jsonVoor = rij ? uitStore(rij.val)
        : JSON.stringify(grafsteen ? leeg : (contract.getypeerd || db.data[k] == null ? contract.leeg(k) : db.data[k]));
      if (rij && vast.begin({ contract, k, dataNu: db.data, laatsteJson, waarden, standen }, { gevonden, grafsteen, jsonVoor })) continue;
      // Typed: een lokale beginstand zonder KV-rij is nog niet duurzaam.
      // De merge neemt hem mee als delta die deze transactie moet vastleggen.
      const dbBasis = JSON.parse(jsonVoor);
      gekeurd.keur(contract, k, dbBasis, jsonVoor);
      if (contract.getypeerd && Object.hasOwn(db.data, k) && !doorval.has(k)) contract.controleer(k, db.data[k]);
      /* DE LEVENDE WAARDE WORDT EEN KEER GELEZEN, als tekst, en daarna alleen
         nog als losse kopie gebruikt: op de trackerproxy zelf vallen
         JSON.stringify en merge3 in het trage pad (30 ms op 380 kB). De tekst
         is die van de gewone save (mutatietracker.serialiseerVoorOpslag). De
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
      /* Lokaal en in de rij niets veranderd: de samenvoeging geeft deze tekst.
         Een factuur leest ook alle zaken; dat kostte tot 90 ms op de lus. */
      if (rij && liveJson === jsonVoor && laatsteJson.get(k) === jsonVoor && !contract.vergelijk &&
          !contract.isTeller?.(k) && onveranderd(dbBasis)) {
        waarden[k] = dbBasis;
        standen.push({ k, gevonden, grafsteen, jsonVoor, publicatieBasisJson: liveJson, versieNa: null });
        continue;
      }
      const liveVoor = liveJson == null ? (Array.isArray(dbBasis) ? [] : contract.leeg(k)) : JSON.parse(liveJson);
      /* Staat in de database nog precies wat dit proces het laatst schreef of
         las, dan zijn cachebasis en databasebasis dezelfde tekst. Een tweede
         keer ontleden en keuren levert dezelfde waarde en hetzelfde oordeel. */
      const zelfdeBasis = !!rij && laatsteJson.get(k) === jsonVoor;
      const cacheBasis = zelfdeBasis ? dbBasis : laatsteJson.has(k)
        ? JSON.parse(laatsteJson.get(k)) : (Array.isArray(liveVoor) ? [] : contract.leeg(k));
      if (!zelfdeBasis) contract.controleer(k, cacheBasis);
      // Een nooit ingelezen bak is geen lokale verwijdering van verse DB-data.
      const liveMerge = db.data[k] == null && !laatsteJson.has(k) ? dbBasis : liveVoor;
      waarden[k] = contract.vergelijk ? contract.vergelijk.basis(k, rij, dbBasis, db.data, laatsteJson, toegepast)
        : grafsteen ? JSON.parse(jsonVoor)
        : JSON.parse(JSON.stringify((contract.isTeller?.(k) ? contract.tellerSamen(k, cacheBasis, liveMerge, dbBasis)
          : merge3(cacheBasis, liveMerge, dbBasis, melder(k), undefined, k))));
      contract.controleer(k, waarden[k]);
      standen.push({ k, gevonden, grafsteen, jsonVoor, vast: vast.verstevig(contract, k, waarden),
        publicatieBasisJson: liveJson == null ? JSON.stringify(liveVoor) : liveJson, versieNa: null });
    }
    const stand = contract.vergelijk?.toets(waarden);
    antwoord = stap.bewerk(() => contract.getypeerd
      ? werk(waarden, contract.context(standen.map(s => [s.k, !!s.gevonden && !s.grafsteen]), stand)) : werk(waarden[contract.sleutels[0]]));
    if (antwoord && typeof antwoord.then === 'function')
      throw new Error('De bewerker van een collectietransactie mag niet asynchroon zijn.');
    contract.controleerMap(waarden);
    contract.vergelijk?.uit(waarden, standen);
    for (const s of standen) {
      if (!vast.sluit(contract, s, waarden[s.k])) s.jsonNa = JSON.stringify(waarden[s.k]);
      gekeurd.onthoud(contract, s.k, s.jsonNa);
      s.waardeNa = s.vastNa ? null : contract.getypeerd && s.jsonNa !== s.publicatieBasisJson ? JSON.parse(s.jsonNa) : waarden[s.k];
      if (s.jsonNa !== s.jsonVoor || contract.vergelijk) {
        bump.run(); s.versieNa = huidig.get().v;
        up.run(s.k, naarStore(s.jsonNa), s.versieNa);
      } else if (s.gevonden) s.versieNa = s.gevonden.ver;
    }
    commitVerstuurd = true;
    kv.exec('COMMIT');
    geschreven = !!contract.vergelijk || standen.some(s => s.jsonNa !== s.jsonVoor);
    }
  } catch (e) {
    try { kv.exec('ROLLBACK'); if (!commitVerstuurd) stap.terug(e); } catch (x) {}
    throw e;
  }
  if (snel) { snelpad.publiceer(snel, { db, toegepast, laatsteJson, voorcheck }); return antwoord; }
  if (contract.vergelijk) {
    publicatie = () => {
      publiceerCollectie.paar({ dataNu: db.data, standen, contract, toegepast, laatsteJson });
      for (const s of standen) voorcheck.vergeet(s.k);
    };
    return antwoord;
  }
  for (const s of standen) {
    // De teller kent geen gewone lokale delta. Alleen de nieuwste fysieke
    // stand mag zijn RAM-projectie vervangen, ook bij latere publicatie.
    if (contract.isTeller?.(s.k) && s.versieNa != null && Number(s.versieNa) < Number(toegepast.get(s.k) || 0)) continue;
    if (s.grafsteen && s.jsonNa === s.jsonVoor && s.versieNa != null) {
      // Een string-no-op boven een grafsteen schept niets opnieuw.
      delete db.data[s.k]; toegepast.set(s.k, Number(s.versieNa));
      mutaties.vergeet(s.k); voorcheck.vergeet(s.k);
      continue;
    }
    publiceerCollectie({ dataNu: db.data, sleutel: s.k, basisJson: s.publicatieBasisJson,
      commitWaarde: s.waardeNa, uitLive: publiceerCollectie.uitLive(db.data, s), commitJson: s.jsonNa, versie: s.versieNa, toegepast, laatsteJson,
      combineer: contract.isTeller?.(s.k) ? ({ commit }) => commit : undefined });
    voorcheck.vergeet(s.k);
  }
  return antwoord;
  }
  });
};
