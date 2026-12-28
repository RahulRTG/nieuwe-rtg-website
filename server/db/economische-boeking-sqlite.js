/* SQLite-tegenhanger van pg/economische-boeking: BEGIN IMMEDIATE omvat zowel
   de economische sleutel als alle betrokken grootboekprojecties. Daardoor kan
   een tweede proces dezelfde teruggang pas zien nadat de eerste geheel is
   gecommit; na een rollback ziet het juist niets en mag de retry boeken. */
'use strict';
const { SLEUTEL, vind: heeftRegel, vindBeweging, bewegingGelijk, saldoSamen,
  boekingenSamen } = require('./economische-identiteit');
const publiceerCollectie = require('./collectie-publicatie');
const context = require('./verzoekcontext');
const { melder } = require('./botsing'); // C6: een botsing op het geldpad is hoorbaar
/* De levende collectie is de trackerproxy van db.data, en JSON.stringify valt
   op een Proxy in het trage generieke pad. Deze serializer leest dezelfde
   waarde langs de ruwe target en geeft letterlijk dezelfde tekst; voor een
   gewone waarde is het gewoon JSON.stringify (zie ./mutatietracker.js en de
   meting in ./collectie-sqlite.js). */
const { serialiseerVoorOpslag: tekstVan } = require('./mutatietracker');

module.exports = ({ db, verbinding, statements, merge3, uitStore, naarStore,
  laatsteJson, toegepast, voorcheck }) => {
  let econ = null;
  const kopie = v => JSON.parse(JSON.stringify(v));

  function economischeStatements(kv) {
    if (econ) return econ;
    kv.exec(`CREATE TABLE IF NOT EXISTS economische_boekingen(
      sleutel TEXT PRIMARY KEY, afdruk TEXT NOT NULL, antwoord TEXT NOT NULL,
      aangemaakt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    econ = {
      lees: kv.prepare('SELECT afdruk, antwoord FROM economische_boekingen WHERE sleutel=?'),
      zet: kv.prepare('INSERT INTO economische_boekingen(sleutel,afdruk,antwoord) VALUES(?,?,?)')
    };
    return econ;
  }

  /* `lokaalJson` is de tekst waaruit `lokaal` (begin) zojuist is ontleed; hem
     hier opnieuw maken kost alleen tijd. Zonder merge3 is hij, uit `tekst`, de
     publicatiebasis, en geeft een rij met die tekst `lokaal` zelf: begin is
     dan het concept en de bewerker schrijft erin. Niet bij Saldi (saldoSamen
     leest begin); merge3(B,X,X) ordent keybare rijen anders. Na merge3 is de
     basis JSON.stringify(begin); zie de open grens in de kop van
     test/economische-boeking-tekst.test.js. */
  function verenig(k, lokaal, lokaalJson, rij, tekst) {
    if (!rij) return kopie(lokaal == null ? {} : lokaal);
    const hunJson = uitStore(rij.val), basisJson = laatsteJson.get(k);
    if (!laatsteJson.has(k) || lokaalJson === basisJson)
      return hunJson === lokaalJson && !/Saldi$/.test(k) ? lokaal : JSON.parse(hunJson);
    const hun = JSON.parse(hunJson); tekst.delete(k);
    return merge3(JSON.parse(basisJson), lokaal, hun, melder(k));
  }

  return function boekEenmaal(invoer, werk) {
    const i = invoer || {}, sleutel = String(i.sleutel || ''), afdruk = String(i.afdruk || '');
    const collecties = Array.isArray(i.collecties) ? [...new Set(i.collecties.map(String))].sort() : [];
    if (!SLEUTEL.test(sleutel) || !/^[a-f0-9]{64}$/.test(afdruk) ||
        !i.identiteit || !['pay', 'bank'].includes(i.identiteit.domein) ||
        !i.identiteit.van || !i.identiteit.naar || !Number.isSafeInteger(i.identiteit.centen) ||
        !i.identiteit.soort || typeof i.identiteit.ref !== 'string' ||
        !collecties.length || collecties.some(k => !/^[a-zA-Z][a-zA-Z0-9_]{0,119}$/.test(k)) ||
        typeof werk !== 'function')
      throw new Error('Economische boeking vereist een sleutel, afdruk, collecties en synchrone bewerker.');

    const kv = verbinding(), s = statements(), es = economischeStatements(kv);
    let antwoord, bestaand = false, standen = [];
    const gevolgen = []; // pas na COMMIT, zie ./economische-boeking-postgres.js
    const concept = {}, begin = new Map(), rijen = new Map(), tekst = new Map();
    kv.exec('BEGIN IMMEDIATE');
    try {
      const eerder = es.lees.get(sleutel);
      if (eerder && eerder.afdruk !== afdruk) {
        kv.exec('ROLLBACK');
        return { status: 409, error: 'Deze economische sleutel hoort al bij een andere boeking.' };
      }
      for (const k of collecties) {
        const gevonden = s.lees.get(k) || null;
        if (gevonden && gevonden.deleted) {
          kv.exec('ROLLBACK');
          return { status: 503, code: 'ECONOMISCHE_COLLECTIE_VERWIJDERD',
            error: 'Een economische projectie is verwijderd; reconciliatie is vereist.' };
        }
        const rij = gevonden && !gevonden.deleted ? gevonden : null;
        const liveJson = db.data[k] == null ? '{}' : tekstVan(db.data[k]);
        const liveKopie = JSON.parse(liveJson);
        rijen.set(k, rij); begin.set(k, liveKopie); tekst.set(k, liveJson);
        concept[k] = verenig(k, liveKopie, liveJson, rij, tekst);
      }
      if (eerder) {
        antwoord = JSON.parse(uitStore(eerder.antwoord));
        if (!bewegingGelijk(i.identiteit, antwoord && antwoord.boeking) ||
            !heeftRegel(concept, collecties, antwoord)) {
          kv.exec('ROLLBACK');
          return { status: 503, code: 'ECONOMISCHE_PROJECTIE_ONTBREEKT',
            error: 'De economische sleutel bestaat, maar zijn grootboekregel ontbreekt; herstel is vereist.' };
        }
        bestaand = true;
      } else {
        if (vindBeweging(concept, collecties, i.identiteit)) {
          kv.exec('ROLLBACK');
          return { status: 503, code: 'ECONOMISCHE_SLEUTEL_ONTBREEKT',
            error: 'De grootboekregel bestaat zonder economische sleutel; herstel is vereist.' };
        }
        const liveRefs = new Map(collecties.map(k => [k, db.data[k]]));
        const hadLive = new Set(collecties.filter(k => Object.hasOwn(db.data, k)));
        try {
          for (const k of collecties) db.data[k] = concept[k];
          antwoord = context.eigenWerk(werk, gevolgen);
          /* Wat de bewerker achterlaat IS de projectie, ook als hij de bak
             verving: een collectie die nog niet bestond, staat hierboven als
             `{}` klaar, en kern/pay maakt van een grootboek dat geen lijst is
             een nieuwe lijst. Zonder deze regel committen we de lege kaart en
             vindt heeftRegel de boeking nergens (eerste oplading ooit). */
          for (const k of collecties) concept[k] = db.data[k];
        } finally {
          /* Een collectie die er niet was, komt er ook niet als `undefined`
             bij: die sleutel bestaat dan wel en de volgende flush valt erover. */
          for (const [k, v] of liveRefs) { if (hadLive.has(k)) db.data[k] = v; else delete db.data[k]; }
        }
        if (antwoord && typeof antwoord.then === 'function')
          throw new Error('De bewerker van een economische boeking mag niet asynchroon zijn.');
        if (!antwoord || antwoord.ok !== true) {
          kv.exec('ROLLBACK');
          return antwoord || { status: 500, error: 'De grootboekbewerker gaf geen bevestiging.' };
        }
        if (!bewegingGelijk(i.identiteit, antwoord.boeking) ||
            !heeftRegel(concept, collecties, antwoord)) {
          kv.exec('ROLLBACK');
          return { status: 503, code: 'ECONOMISCHE_PROJECTIE_ONTBREEKT',
            error: 'De economische bewerker leverde geen overeenkomende grootboekregel.' };
        }
        for (const k of collecties) {
          const waarde = concept[k], json = tekstVan(waarde);
          s.bump.run();
          const ver = Number(s.huidig.get().v);
          s.up.run(k, naarStore(json), ver);
          standen.push({ k, waarde, json, ver });
        }
        es.zet.run(sleutel, afdruk, naarStore(JSON.stringify(antwoord)));
      }
      kv.exec('COMMIT');
    } catch (e) {
      try { kv.exec('ROLLBACK'); } catch (x) {}
      throw e;
    }
    if (bestaand) for (const k of collecties) {
      const rij = rijen.get(k), waarde = concept[k];
      standen.push({ k, waarde, json: rij ? uitStore(rij.val) : JSON.stringify(waarde),
        ver: rij && Number(rij.ver) });
    }
    for (const x of standen) {
      const combineer = /Saldi$/.test(x.k) ? saldoSamen(begin.get(x.k)) :
        (/Boekingen$/.test(x.k) ? boekingenSamen : undefined);
      publiceerCollectie({ dataNu: db.data, sleutel: x.k, basisJson: tekst.get(x.k) ??
        JSON.stringify(begin.get(x.k)), commitWaarde: x.waarde, commitJson: x.json,
        versie: x.ver, toegepast, laatsteJson, combineer, basisOngebruikt: true });
      voorcheck.vergeet(x.k);
    }
    context.draaiNaCommit({ naCommit: gevolgen });
    return bestaand ? Object.assign({}, antwoord, { herhaald: true }) : antwoord;
  };
};
