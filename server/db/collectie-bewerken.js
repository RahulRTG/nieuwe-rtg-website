/* De opslag-onafhankelijke ingang voor één collectietransactie.

   PostgreSQL en SQLite hebben een eigen database-slot. De éénprocesmotoren
   werken op een kopie en publiceren pas nadat save() de wijziging aannam, zodat
   een gooiende save geen halve RAM-toestand achterlaat. */
'use strict';
const contractVan = require('./collectie-contract');
const vast = require('./collectie-vast');
const verraad = require('../lib/verraadfase');
const { raaktDoel } = require('../lib/verraad');
/* De ene lege bewerker die de SQLite-poort op identiteit herkent (zie
   ./collectie-snelpad.js). Hij hangt aan de ingang zelf, zodat een aanroeper
   hem krijgt van de opslag en niet uit een dieper bestand hoeft te halen. */
const { ALLEEN_VERVERSEN } = require('./collectie-snelpad');

module.exports = ({ store, postgres, sqlite, db, save, saveDuurzaam }) =>
  Object.assign(function bewerkCollectie(sleutel, werk, opties) {
    const contract = contractVan(sleutel, werk, opties);
    if (contract.vergelijk) {
      contract.vergelijk.poort(store);
      sleutel = contract.invoer; opties = contract.opties;
    }
    if (!contract.getypeerd) sleutel = contract.sleutels[0];
    const duurzaam = opties && opties.duurzaam === true;
    // Native transacties slaan saveDuurzaam over. Dezelfde bestaande
    // foutinjectie moet ook hier de fysieke schrijfgrens kunnen tegenhouden.
    // JSON gebruikt haar eigen injectie; tijdens opstart blijft de fase dicht.
    if (duurzaam && (store === 'sqlite' || store === 'postgres')) {
      if (verraad.sla('schrijf-faalt'))
        throw new Error('[verraad] de duurzame collectiecommit mislukte (schrijf-faalt)');
      if (verraad.sla('schrijf-verloren'))
        throw new Error('[verraad] de duurzame collectiecommit is niet bevestigd (schrijf-verloren)');
    }
    /* De dood na de commit en voor het antwoord (zie ./duurzaam.js): zonder dit
       punt overleeft een native transactie elke crashproef, omdat hij er nooit
       een krijgt. Een gooiende of afgewezen commit komt hier niet langs. */
    const naCommit = uit => {
      if (duurzaam && raaktDoel(contract.sleutels) && verraad.sla('sterf-na-commit')) {
        try { process.kill(process.pid, 'SIGKILL'); } catch (e) { process.abort(); }
      }
      return uit;
    };
    if (store === 'sqlite') return naCommit(sqlite.bewerkCollectieSqlite(sleutel, werk, opties));
    if (store === 'postgres') {
      const uit = postgres.bewerkCollectiePostgres(sleutel, werk, opties);
      return duurzaam && uit && typeof uit.then === 'function' ? uit.then(naCommit) : uit;
    }
    if (duurzaam && (store !== 'json' || typeof saveDuurzaam !== 'function'))
      throw new Error('Deze collectiepoort ondersteunt nog geen expliciete duurzame commit voor deze opslag.');
    if (!db.writable) throw new Error('De opslag is niet schrijfbaar.');
    if (werk === ALLEEN_VERVERSEN && !duurzaam) return undefined;   // een proces: niemand anders schrijft
    return require('./collectie-afwijzing').poging(stap => {
    const waarden = Object.create(null), standen = [];
    for (const k of contract.sleutels) {
      const bestaat = Object.hasOwn(db.data, k), oud = db.data[k];
      if (contract.getypeerd && bestaat) contract.controleer(k, oud);
      const waarde = JSON.parse(JSON.stringify(oud == null ? contract.leeg(k) : oud));
      const voor = JSON.stringify(waarde);
      waarden[k] = waarde; vast.verstevig(contract, k, waarden);
      standen.push({ k, bestaat, oud, voor });
    }
    let resultaat;
    try {
      resultaat = stap.bewerk(() => contract.getypeerd
        ? werk(waarden, contract.context(standen.map(s => [s.k, s.bestaat]))) : werk(waarden[sleutel]));
    } catch (e) {
      // Alleen werkkopieën zijn geraakt; geen publicatie of schrijver bereikt.
      stap.terug(e);
      throw e;
    }
    if (resultaat && typeof resultaat.then === 'function')
      throw new Error('De bewerker van een collectietransactie mag niet asynchroon zijn.');
    contract.controleerMap(waarden);
    const gewijzigd = standen.filter(s => JSON.stringify(waarden[s.k]) !== s.voor);
    if (!gewijzigd.length && !duurzaam) return resultaat;
    for (const s of gewijzigd) db.data[s.k] = contract.getypeerd
      ? JSON.parse(JSON.stringify(waarden[s.k])) : waarden[s.k];
    try {
      if (duurzaam) {
        // Ook een herhaling bevestigt de daadwerkelijke schijfstand. Een
        // aanwezige RAM-ontvangst bewijst niet dat een eerdere write slaagde.
        const uit = saveDuurzaam();
        if (!uit || uit.duurzaam !== true || uit.afgewezen)
          throw new Error('De JSON-collectiecommit is niet duurzaam bevestigd.');
      } else save();
    }
    catch (e) {
      // Na rename is de complete nieuwe snapshot al zichtbaar. Terugzetten
      // naar oude RAM zou een latere save dat werk laten wissen. Geen succes;
      // behoud de volledige ontvangst zodat herhaling opnieuw kan bevestigen.
      if (duurzaam && e.snapshotZichtbaar === true) throw e;
      for (const s of gewijzigd) {
        if (s.bestaat) db.data[s.k] = s.oud; else delete db.data[s.k];
      }
      throw e;
    }
    return resultaat;
    });
  }, { alleenVerversen: ALLEEN_VERVERSEN });
