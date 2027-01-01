/* De bewaarveger: de twee wisregels die de eigenaar op 2 augustus 2026 in het
   papierwerkregister heeft gekozen, als draaiende code in plaats van beleid op
   papier.

     1. LOCATIE, 7 DAGEN. Een live-positie (db.data.live) die zeven dagen niet
        meer is bijgewerkt, wordt gewist. Wie echt onderweg is, werkt zijn
        positie voortdurend bij; een spoor dat een week stilstaat is geen reis
        maar een restant. Begin- en eindpunt van een rit blijven in de
        ritadministratie staan (factuur) -- dat is het besluit, en die velden
        raakt deze veger dus bewust niet aan.
     2. ID-BEWIJS, 1 JAAR NA GOEDKEURING. De paspoortscan en de selfie gaan een
        jaar na de geslaagde verificatie de kluis uit; alleen de uitkomst
        (geverifieerd, nationaliteit, leeftijd, geslacht) blijft. De klok start
        bij de goedkeuring (md.geverifieerdOp, gezet in office/werk.js). Wie
        VOOR deze regel is goedgekeurd heeft die datum niet; de veger zet hem
        dan bij de eerste ronde op vandaag -- de klok start dan nu, want met
        terugwerkende kracht een datum VERZINNEN zou scans wissen op een
        moment dat niemand gekozen heeft. Een AFGEWEZEN verificatie wordt niet
        hier maar direct bij het besluit gewist (office/werk.js); deze veger
        veegt afgewezen restanten alsnog mee als vangnet.

   Zelfde bouwvorm als de storingswachter: injecteerbare klok (geen toets die
   echt slaapt), een start() met een uurinterval, en elke greep telbaar in het
   resultaat. De veger meldt zich in het logboek maar vraagt niemand om
   bevestiging: dit zijn de regels die de eigenaar al bevestigd HEEFT. */
const { voer } = require('./db/achtergrondverzoek');
const { nooitStil } = require('./lib/klokbeurt');

const DAG = 86400000;
/* De standaardtermijnen, gedeeld en niet overgeschreven. Het papierwerk toont
   bij de bewaartermijn-vragen wat het systeem VANDAAG doet; die tekst hoort uit
   deze getallen te komen en niet uit een tweede versie ervan, want dan gaat het
   register liegen zodra hier iets verandert (LAT-regel 4). */
/* `loskoppelDagen`: hoe lang een bestelling of boeking na een wissing nog aan het lid hangt
   (opzet/vergeetlos.js). null = nog niet vastgesteld door een jurist of accountant; dan wordt er
   niets losgekoppeld. Het papierwerkregister vraagt ernaar (`loskoppeltermijn`). */
const STANDAARD = { locatieDagen: 7, idDagen: 365, loskoppelDagen: null };

function maakBewaarveger({ db, save, accounts, identiteitsmap, lidmaatschapTot, log, nu, instel, accountWerk, radarVeeg, sosVeeg, leidingVeeg, verificatieWiswerk, vergeetRest, bijlageVeeg, naamVeeg }) {
  const I = Object.assign({}, STANDAARD, instel || {});
  function meldAccountFout(e) {
    if (log && log.schrijf) {
      try { log.schrijf('warn', 'bewaarveger-account', { fout: String((e && e.code) || (e && e.message) || e) }); } catch (x) {}
    }
  }
  const klok = nu || (() => Date.now());
  const veegIdentiteitsbewijzen = require('./verificatie-bewaartermijn')({
    accounts, identiteitsmap, lidmaatschapTot, accountWerk, meldAccountFout, instel: I
  });

  async function ronde() {
    const t = klok();
    let dossiers = 0, klokGestart = 0;
    if (verificatieWiswerk) {
      try { dossiers += Number(await verificatieWiswerk()) || 0; }
      catch (e) { meldAccountFout(e); }
    }

    /* 0. WAT NA "VERWIJDER MIJN GEGEVENS" BLEEF LIGGEN: een scan of een bestand dat
       toen niet weg wilde (kern/vergeten/rest.js). Een fout houdt de ronde niet tegen. */
    if (typeof vergeetRest === 'function') {
      try { await vergeetRest(); } catch (e) { meldAccountFout(e); }
    }

    /* 0b. FOTO'S EN PDF'S BIJ SCHOOLWERK, als eigen vastlegging. De termijn is van School
       (school/bijlage-regels.js); de veger roept alleen aan. */
    if (typeof bijlageVeeg === 'function') {
      try { await voer(bijlageVeeg); } catch (e) { meldAccountFout(e); }
    }

    // Naamdeling commit zelf onder haar collectieslot; de veger beslist geen
    // toestemming en kent geen namen, sleutels of bewaartermijnen.
    let naamdeling;
    if (typeof naamVeeg === 'function') {
      try { naamdeling = { verwijderd: await naamVeeg() }; }
      catch (e) { naamdeling = { fout: true }; meldAccountFout(e); }
    }

    /* 1. De posities en de leidingpost: EEN vastlegging. Wat hierboven en hieronder in de
       identiteitskluis gebeurt staat er met opzet buiten: een scan mag pas weg als zijn eigen
       transactie er staat (./accounts/achtergrond.js). Botst dit deel, dan gaat de
       identiteitskluis gewoon door; de posities komen de volgende ronde aan de beurt. */
    let opslag = { posities: 0, sosPosities: 0, leidingpost: null };
    try { opslag = await voer(() => veegOpslag(t)); } catch (e) { meldAccountFout(e); }
    const { posities, sosPosities, leidingpost } = opslag;
    if (leidingpost && (leidingpost.verwijderd || leidingpost.wachtOpToets || leidingpost.holdsVerlopen || leidingpost.fout) && log && log.schrijf) {
      try { log.schrijf(leidingpost.fout ? 'warn' : 'info', 'bewaarveger-leidingpost', leidingpost); } catch (x) { /* de logger zelf faalt */ }
    }

    const identiteit = await veegIdentiteitsbewijzen(t);
    dossiers += identiteit.dossiers;
    klokGestart += identiteit.klokGestart;

    if ((posities || dossiers || sosPosities) && log && log.schrijf) {
      try { log.schrijf('info', 'bewaarveger', { posities, dossiers, sosPosities }); } catch (e) {}
    }
    return Object.assign({ posities, dossiers, klokGestart, sosPosities }, leidingpost ? { leidingpost } : {}, naamdeling ? { naamdeling } : {});
  }

  function veegOpslag(t) {
    let posities = 0, sosPosities = 0;
    // 1a. locatiesporen ouder dan de termijn
    const live = db.data.live || {};
    for (const key of Object.keys(live)) {
      const L = live[key] || {};
      const laatst = Date.parse(L.updatedAt || L.startedAt || '') || 0;
      if (t - laatst > I.locatieDagen * DAG) { delete live[key]; posities++; }
    }

    /* 1b. RADARPOSITIES DIE NIET MEER VERS ZIJN (NAVIGATIE.md N14). De radar
       wist ze zelf bij elke positie en bij elke stand; dit is het vangnet voor
       wie de functie aanliet en daarna niets meer deed. De regel -- en de grens
       van wat "vers" is -- blijft van de radar: de veger krijgt zijn wisfunctie
       mee (opzet/start.js) en leest het domein niet zelf. */
    if (typeof radarVeeg === 'function') posities += Number(radarVeeg()) || 0;

    /* 1c. POSITIES DIE BIJ EEN MELDING OF VENSTER HOREN (NAVIGATIE.md N18, N19).
       Een SOS houdt zijn plek zolang hij open is en 90 dagen erna; de laatste
       plek van de veiligheidskring en de GPS van een patrouille bestaan buiten
       hun venster niet. Elke regel blijft van zijn domein -- de veger krijgt een
       lijst wisfuncties mee (opzet/start.js) en laadt zelf geen domein, net als
       bij de radar. Een domein dat faalt houdt de andere niet tegen, en het
       falen wordt gemeld en niet opgegeten. */
    for (const f of Array.isArray(sosVeeg) ? sosVeeg : []) {
      // de veger is de deur naar de opslag: een domein krijgt de data mee en grijpt er niet zelf naar
      try { sosPosities += Number(f(t, db.data)) || 0; }
      catch (e) {
        if (log && log.schrijf) {
          try { log.schrijf('warn', 'bewaarveger-sos', { fout: String((e && e.message) || e) }); } catch (x) { /* de logger zelf faalt: niets meer te melden */ }
        }
      }
    }

    /* 1d. SOLLICITATIEPOST OP DE LEIDINGSPLEK VAN RTMAIL (besluit 584A). De regel,
       het bewijs en de juridische toets blijven van het domein
       (kern/rtmail-leidingtermijn.js); de veger roept alleen aan, en een fout
       wordt gemeld en niet opgegeten. */
    let leidingpost = null;
    if (typeof leidingVeeg === 'function') {
      try { leidingpost = leidingVeeg(t); }
      catch (e) { leidingpost = { fout: String((e && e.message) || e) }; }
    }
    if (posities || sosPosities) save();
    return { posities, sosPosities, leidingpost };
  }

  let lopend = null;
  function veeg() {
    if (!lopend) lopend = ronde().finally(() => { lopend = null; });
    return lopend;
  }
  function start() {
    const t = setInterval(() => nooitStil('bewaarveger', () => require('./kern/dienstidentiteit').alsDienst('bewaarveger', veeg,
      { eigenVastlegging: true }), { fout: meldAccountFout }), 3600000);
    if (t.unref) t.unref();
    return t;
  }

  return { veeg, start, instel: I };
}

module.exports = { maakBewaarveger, STANDAARD };
