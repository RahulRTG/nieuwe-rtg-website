/* Een economische sleutel en zijn grootboekmutatie in DEZELFDE PostgreSQL-
   transactie. De sleutel vooraf claimen is uitdrukkelijk niet genoeg: een crash
   tussen claim en boeking zou dan geld missen. Daarom worden de twee
   grootboekprojecties en het antwoord samen gecommit, onder een database-slot
   dat ook over losse app-processen heen werkt. */
'use strict';

const { KANAAL } = require('./schrijflanen');
const { SLEUTEL, vind: heeftRegel, vindBeweging, bewegingGelijk, saldoSamen,
  boekingenSamen } = require('../db/economische-identiteit');
const eigenWerk = require('./eigenwerk');
const { volg } = require('./verzoekbasis');
const { zetVast } = require('../db/vroegestap');

module.exports = (ctx, schrijver) => {
  const { pool, uitStore, naarStore, laatsteJson } = ctx;
  const { publiceer } = require('./vroegpublicatie')(ctx), blokken = require('./blokken').van(ctx);
  const kopie = v => JSON.parse(JSON.stringify(v));

  function geldig(invoer, werk) {
    const i = invoer || {};
    if (!SLEUTEL.test(String(i.sleutel || '')) ||
        !/^[a-f0-9]{64}$/.test(String(i.afdruk || '')) ||
        !i.identiteit || !['pay', 'bank'].includes(i.identiteit.domein) ||
        !i.identiteit.van || !i.identiteit.naar || !Number.isSafeInteger(i.identiteit.centen) ||
        !i.identiteit.soort || typeof i.identiteit.ref !== 'string' ||
        !Array.isArray(i.collecties) || !i.collecties.length ||
        i.collecties.some(k => !/^[a-zA-Z][a-zA-Z0-9_]{0,119}$/.test(String(k))) ||
        typeof werk !== 'function') {
      throw new Error('Economische boeking vereist een sleutel, afdruk, collecties en synchrone bewerker.');
    }
  }

  /* Kies de databasewaarheid, maar neem lokale nog-niet-geflushe wijzigingen
     mee als we een basis kennen. Anders wint de database: een oude
     processnapshot mag nooit geld terugzetten. */
  function verenig(k, lokaal, rij) {
    const bestaat = rij && !rij.weg;
    if (!bestaat) return rij ? {} : kopie(lokaal == null ? {} : lokaal);
    const hunJson = uitStore(rij.val);
    const hun = JSON.parse(hunJson);
    if (!laatsteJson.has(k)) return hun;
    const basisJson = laatsteJson.get(k);
    return JSON.stringify(lokaal) === basisJson ? hun : kopie(volg(JSON.parse(basisJson), lokaal, hun));
  }

  /* `spoor`: de auditregels van het lopende verzoek, in DEZE transactie (audit
     P0-1; zie ./collectietransactie.js voor het waarom). Alleen op het pad dat
     werkelijk boekt: een herhaling met een bekende sleutel legt niets nieuws
     vast, en een weigering rolt terug. */
  async function boekEenmaal(dataNu, invoer, werk, spoor, stap = {}) {
    geldig(invoer, werk);
    const sleutel = String(invoer.sleutel), afdruk = String(invoer.afdruk);
    const collecties = [...new Set(invoer.collecties.map(String))].sort();
    const spoorLijst = spoor && schrijver
      ? schrijver.sorteer((spoor.wijzigingen || []).filter(w => !collecties.includes(w.sleutel))) : [];
    if (spoor) spoor.geschreven = false;
    const eigen = eigenWerk(spoor, schrijver);
    const client = await pool.connect();
    let gecommit = false, antwoord, standen = [], bestaand = false, spoorPublicaties = [], eigenFout;
    const rijen = new Map(), concept = {}, begin = new Map();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', ['economisch:' + sleutel]);
      const eerder = await client.query(
        'SELECT afdruk, antwoord FROM economische_boekingen WHERE sleutel=$1', [sleutel]);
      if (eerder.rows.length && eerder.rows[0].afdruk !== afdruk) {
        await client.query('ROLLBACK');
        return { status: 409, error: 'Deze economische sleutel hoort al bij een andere boeking.' };
      }
      /* Dezelfde vaste volgorde als de gewone PostgreSQL-schrijflanen voorkomt
         een deadlock als een flush en een economische commit elkaar raken. */
      for (const k of [...new Set([...collecties, ...spoorLijst.map(w => w.sleutel)])].sort())
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [k]);
      for (const k of collecties) {
        const r = await client.query('SELECT val, ver, weg FROM kv WHERE key=$1 FOR UPDATE', [k]);
        rijen.set(k, await blokken.open(client, k, r.rows[0] || null));
      }
      /* Alle I/O is klaar voordat de callback de tijdelijke projecties ziet.
         De refs worden in dezelfde synchrone event-loop-tik teruggezet: geen
         ander verzoek kan half-gecommitte db.data waarnemen of muteren. */
      const liveRefs = new Map();
      for (const k of collecties) {
        liveRefs.set(k, dataNu[k]);
        const liveKopie = kopie(dataNu[k] == null ? {} : dataNu[k]);
        concept[k] = verenig(k, liveKopie, rijen.get(k));
        begin.set(k, liveKopie);
      }
      if (eerder.rows.length) {
        antwoord = JSON.parse(uitStore(eerder.rows[0].antwoord));
        if (!bewegingGelijk(invoer.identiteit, antwoord && antwoord.boeking) ||
            !heeftRegel(concept, collecties, antwoord)) {
          await client.query('ROLLBACK');
          return { status: 503, code: 'ECONOMISCHE_PROJECTIE_ONTBREEKT',
            error: 'De economische sleutel bestaat, maar zijn grootboekregel ontbreekt; herstel is vereist.' };
        }
        bestaand = true;
      } else {
        for (const k of collecties)
          concept[k] = eigen.bij(k, rijen.get(k), concept[k], Array.isArray(concept[k]) ? [] : {});
        if (vindBeweging(concept, collecties, invoer.identiteit)) {
          await client.query('ROLLBACK');
          return { status: 503, code: 'ECONOMISCHE_SLEUTEL_ONTBREEKT',
            error: 'De grootboekregel bestaat zonder economische sleutel; herstel is vereist.' };
        }
        const hadLive = new Set(collecties.filter(k => Object.hasOwn(dataNu, k)));
        try {
          for (const k of collecties) dataNu[k] = concept[k];
          antwoord = eigen.rondom(dataNu, werk);
          // zie db/economische-boeking-sqlite.js: de bewerker mag hem vervangen
          for (const k of collecties) concept[k] = dataNu[k];
        } catch (e) { eigenFout = e; throw e; } finally {
          for (const [k, v] of liveRefs) { if (hadLive.has(k)) dataNu[k] = v; else delete dataNu[k]; }
        }
        if (antwoord && typeof antwoord.then === 'function')
          throw new Error('De bewerker van een economische boeking mag niet asynchroon zijn.');
        if (!antwoord || antwoord.ok !== true) {
          await client.query('ROLLBACK');
          return antwoord || { status: 500, error: 'De grootboekbewerker gaf geen bevestiging.' };
        }
        if (!bewegingGelijk(invoer.identiteit, antwoord.boeking) ||
            !heeftRegel(concept, collecties, antwoord)) {
          await client.query('ROLLBACK');
          return { status: 503, code: 'ECONOMISCHE_PROJECTIE_ONTBREEKT',
            error: 'De economische bewerker leverde geen overeenkomende grootboekregel.' };
        }
        for (const k of collecties) {
          const waarde = concept[k], json = JSON.stringify(waarde);
          const nv = await client.query("SELECT nextval('kv_ver_seq') AS v");
          const ver = Number(nv.rows[0].v);
          await client.query(
            `INSERT INTO kv(key,val,ver,bijgewerkt,weg) VALUES($1,$2,$3,now(),false)
             ON CONFLICT(key) DO UPDATE SET val=EXCLUDED.val,ver=EXCLUDED.ver,bijgewerkt=now(),weg=false`,
            [k, await blokken.leg(client, k, json), ver]);
          await client.query('SELECT pg_notify($1,$2)', [KANAAL, k]);
          // een eigen kopie voor de gedeelde stand: ./collectietransactie.js
          standen.push({ k, basis: begin.get(k), waarde: JSON.parse(json), json, ver });
          eigen.inHanden(k, waarde, json);
        }
        await client.query(
          'INSERT INTO economische_boekingen(sleutel,afdruk,antwoord) VALUES($1,$2,$3)',
          [sleutel, afdruk, naarStore(JSON.stringify(antwoord))]);
        if (spoorLijst.length) spoorPublicaties = await schrijver.schrijfIn(client, spoorLijst);
      }
      if (!bestaand) zetVast(stap, eigen.meer);
      await client.query('COMMIT');
      gecommit = true;
      if (spoor && spoorPublicaties.length) spoor.geschreven = true;
      if (!bestaand) eigen.gecommit();
    } catch (e) {
      // `stap`: zie ./collectietransactie.js
      if (!gecommit) try { await client.query('ROLLBACK'); if (e === eigenFout) stap.eigen = e; } catch (x) {}
      throw e;
    } finally { client.release(); }

    if (spoorPublicaties.length) schrijver.publiceer(dataNu, spoorPublicaties);
    /* Caches pas NA COMMIT bijwerken. Op het herhaalpad blijft dbJson de
       databasebasis en mag een eventueel lokaal openstaand verschil later nog
       door de gewone merge worden weggeschreven. */
    if (bestaand) {
      for (const k of collecties) {
        const rij = rijen.get(k);
        const waarde = concept[k], json = rij && !rij.weg ? uitStore(rij.val) : JSON.stringify(waarde);
        standen.push({ k, basis: begin.get(k), waarde, json, ver: rij && rij.ver });
      }
    }
    for (const s of standen) {
      const combineer = /Saldi$/.test(s.k) ? saldoSamen(s.basis) :
        (/Boekingen$/.test(s.k) ? boekingenSamen : undefined);
      publiceer(dataNu, { k: s.k, basisJson: JSON.stringify(s.basis), waarde: s.waarde, json: s.json, versie: s.ver, combineer });
    }
    return bestaand ? Object.assign({}, antwoord, { herhaald: true }) : antwoord;
  }

  return { boekEenmaal };
};
