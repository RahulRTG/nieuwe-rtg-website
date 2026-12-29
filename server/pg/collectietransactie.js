/* PostgreSQL-opslag, deel "collectietransactie": één autoritatieve
   read-modify-write op een top-level collectie.

   WAAROM DIT PAD BESTAAT. Dit is bedoeld voor gedeelde toestand met een
   revisiecontract (zoals Magnaat-teamkamers): de gewone write-behind merge kan
   twee gelijktijdige mutaties wel samenvoegen, maar kan niet voorkomen dat twee
   instances dezelfde revisie allebei accepteren. Het advisory slot en de
   rijvergrendeling maken lezen, controleren en schrijven hier één
   database-transactie.

   `werk` is bewust synchroon: zonder await binnen het slot blijft de kritieke
   sectie klein. De lokale werkkopie wordt pas NA COMMIT vervangen, dus bij een
   fout of rollback lekt er niets half naar db.data of een volgende save().

   `stap.eigen`: wat de bewerker ZELF gooide of verkeerd achterliet, na een bevestigde ROLLBACK
   (geen storing, zie ../db/postgres-poorten.js). `stap.vast`: hier is iets veranderd. `opties.nuVast`:
   eigen werk gaat ook vast als de bewerker niets deed (../db/blijvend.js). `opties.stap`: de sleutel
   waaraan een nieuwe ronde van het verzoek deze stap herkent (../db/vroegestap.js). */
'use strict';
const { KANAAL } = require('./schrijflanen');
const contractVan = require('../db/collectie-contract');
const { poging } = require('../db/collectie-afwijzing');
const publiceerCollectie = require('../db/collectie-publicatie');
const { commitFout } = require('../db/terugdraaien');
const deelnemerProtocol = require('../db/deelnemers');
const { zetVast } = require('../db/vroegestap');
const eigenWerk = require('./eigenwerk');

module.exports = (ctx, schrijver) => {
  const { pool, naarStore, laatsteJson, toegepast } = ctx;
  const werkkopie = require('./collectiewerk')(ctx), vroeg = require('./vroegpublicatie')(ctx);

  /* HET SPOOR GAAT MEE IN DEZE TRANSACTIE (audit P0-1).

     Deze commit valt MIDDEN in een HTTP-verzoek, voor de requestcommit die het
     auditspoor van dat verzoek draagt. Zonder `spoor` stond de mutatie dus vast
     terwijl haar spoor nog in de werkkopie zat, en bij een foutantwoord
     verdween. `spoor` zijn de requestwijzigingen van de auditcollecties
     (db/verzoekspoor.js); ze landen hier met dezelfde samenvoeging als in de
     requestcommit (./verzoekschrijf.js) en in DEZELFDE transactie.
     Faalt het spoor -- een gebroken keten, een conflict, een trigger -- dan
     rolt de mutatie mee terug. Alleen als de collectie werkelijk verandert,
     gaat het spoor mee: een bewerker die niets wijzigde, heeft niets
     vastgelegd waar een regel bij hoort. */
  async function bewerkCollectie(sleutel, dataNu, werk, spoor, opties, deelnemers = [], stap = {}) {
    return poging(async beurt => {
    const contract = contractVan(sleutel, werk, opties), sleutels = contract.sleutels;
    if (contract.vergelijk) { contract.vergelijk.poort('postgres'); opties = contract.opties; }
    const duurzaam = opties && opties.duurzaam === true;
    const audit = contract.vergelijk ? contract.vergelijk.audit(spoor?.wijzigingen || [], !!schrijver, deelnemers) : spoor?.wijzigingen;
    const spoorLijst = spoor && schrijver
      ? schrijver.sorteer((audit || []).filter(w => !sleutels.includes(w.sleutel))) : [];
    if (spoor) spoor.geschreven = false;
    const eigen = eigenWerk(spoor, schrijver);
    let client;
    try { client = await pool.connect(); } catch (e) {
      if (contract.vergelijk) Object.assign(e, { collectieCommit: 'afgewezen', herlezen: false });
      throw e;
    }
    let inhoud, standen, resultaat, eigenFout, spoorPublicaties = [], commitVerstuurd = false, bewerkt = false;
    try {
      await client.query('BEGIN');
      if (duurzaam) {
        await client.query('SET LOCAL synchronous_commit = on');
        const beleid = await client.query("SELECT current_setting('synchronous_commit') AS commit, current_setting('fsync') AS fsync, current_setting('full_page_writes') AS pages");
        const b = beleid.rows[0];
        if (!b || b.commit !== 'on' || b.fsync !== 'on' || b.pages !== 'on')
          throw new Error('PostgreSQL bevestigt het vereiste duurzame schrijfbeleid niet.');
      }
      // Alle domein- EN auditsloten vóór de eerste lezing, in dezelfde vaste
      // volgorde als de requestcommit: geen kruisdeadlock of halfverse check.
      for (const k of [...new Set([...sleutels, ...spoorLijst.map(w => w.sleutel)])].sort())
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [k]);
      const rijen = new Map();
      for (const k of sleutels) {
        const huidig = await client.query('SELECT val, ver, weg FROM kv WHERE key = $1 FOR UPDATE', [k]);
        rijen.set(k, huidig.rows[0]);
      }
      // Pas na ALLE database-I/O de levende waarden samen kopiëren: een lokale
      // mutatie tussen twee SELECTs geeft anders een halfoud paar.
      ({ waarden: inhoud, standen } = werkkopie.open({ contract, dataNu, rijen, eigen }));
      const stand = contract.vergelijk?.toets(inhoud);
      bewerkt = true;
      try {
        resultaat = beurt.bewerk(() => contract.getypeerd
          ? werk(inhoud, contract.context(standen.map(s => [s.k, !!s.rij && !s.grafsteen]), stand)) : werk(inhoud[sleutels[0]]));
        if (resultaat && typeof resultaat.then === 'function')
          throw new Error('De bewerker van een collectietransactie mag niet asynchroon zijn.');
        contract.controleerMap(inhoud);
        contract.vergelijk?.uit(inhoud, standen);
      } catch (e) { eigenFout = e; throw e; }
      const deed = werkkopie.sluit({ contract, waarden: inhoud, standen, eigen, nuVast: !!opties && opties.nuVast === true });
      let gewijzigd = false;
      for (const s of standen) {
        // Een eerdere async commit kan leesbaar zijn zonder duurzame WAL. Schrijf
        // daarom ook ongewijzigde rijen: deze COMMIT spoelt het WAL-prefix mee.
        if (s.jsonNa !== s.jsonVoor || s.grafsteen || (duurzaam && s.rij)) {
          const nv = await client.query("SELECT nextval('kv_ver_seq') AS v");
          s.versieNa = Number(nv.rows[0].v);
          await client.query(
            `INSERT INTO kv(key, val, ver, bijgewerkt) VALUES($1, $2, $3, now())
             ON CONFLICT(key) DO UPDATE SET val = EXCLUDED.val, ver = EXCLUDED.ver, weg = false, bijgewerkt = now()`,
            [s.k, naarStore(s.jsonNa), s.versieNa]);
          await client.query('SELECT pg_notify($1, $2)', [KANAAL, s.k]);
          gewijzigd = true;
        } else if (s.rij) s.versieNa = Number(s.rij.ver);
      }
      if (gewijzigd && spoorLijst.length) spoorPublicaties = await schrijver.schrijfIn(client, spoorLijst);
      // Zelfde lockvolgorde en protocol als de requestcommit: eerst collecties,
      // dan accounts. Een geweigerde accountwrite rolt ook de claim terug.
      await deelnemerProtocol.pasToe(deelnemers, client);
      if (deelnemers.length || standen.some(s => s.jsonNa !== s.jsonVoor || s.grafsteen)) zetVast(stap, eigen.meer && !(opties && opties.nuVast));
      commitVerstuurd = true;
      await client.query('COMMIT');
      if (spoor && spoorPublicaties.length) spoor.geschreven = true;
      if (deed) eigen.gecommit();
    } catch (e) {
      let terug = false;
      try { await client.query('ROLLBACK'); terug = true; } catch (x) {}
      if (terug && !commitVerstuurd) { beurt.terug(e); if (e === eigenFout) stap.eigen = e; }
      commitFout(e, commitVerstuurd);
      deelnemerProtocol.annuleer(deelnemers, commitVerstuurd);
      if (contract.vergelijk) Object.assign(e, { collectieCommit: commitVerstuurd ? 'onbekend' : 'afgewezen', herlezen: commitVerstuurd, voorBewerker: !bewerkt && terug });
      throw e;
    } finally { client.release(); }
    // Pas NA COMMIT publiceren, met de live-voorbasis: tijdens de I/O kan er lokaal iets wijzigen.
    try {
      if (spoorPublicaties.length) schrijver.publiceer(dataNu, spoorPublicaties);
      publiceerCollectie.reeks({ dataNu, standen, contract, toegepast, laatsteJson,
        na: s => vroeg.bijgewerkt(dataNu, s.k, s.jsonNa, s.vastNa ? s.vastNa.delen : s.waardeNa) });
      deelnemerProtocol.publiceer(deelnemers);
    } catch (e) {
      if (contract.vergelijk) Object.assign(e, { collectieCommit: 'bevestigd', herlezen: true });
      throw e;
    }
    return resultaat;
    });
  }

  return { bewerkCollectie };
};
