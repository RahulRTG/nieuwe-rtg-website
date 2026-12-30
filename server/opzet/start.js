/* ============================================================================
   DE START: DE VOLGORDE WAARIN DEZE SERVER WAKKER WORDT.

   Dit bestand is de dirigent, niet de muziek. Elk onderdeel staat ernaast en
   heeft zijn eigen uitleg:

     ./afsluiters.js    de nette 404 en de centrale foutafhandeling
     ./opslagstart.js   realtime, Redis, SQLite-sync, Postgres (blijven proberen)
     ./backup.js        de back-up van de app: wat erin hoort en hoe lang
     ./bewaarveger.js   wissen op termijn, en tot wanneer iemand lid is
     ./startcontrole.js de eerlijke waarschuwingen bij een productiestart
     ./luister.js       de poort, IMAP, STUN, ACME, en netjes dichtgaan

   WAAROM DIT UIT server.js IS GEHAALD. Dat bestand was 184 kB en daarmee het
   enige onderdeel dat de eigen lat (`npm run keuring`) niet haalde. Splitsen op
   een echte naad is dan beter dan de lat verhogen, en dit is de duidelijkste
   naad die er is: alles hierin draait EEN keer, bij de start, en niets ervan
   wordt door een route aangeroepen.

   TWEE DINGEN DIE OM DE VOLGORDE VRAGEN, en die dus niet zomaar mogen
   verschuiven:

   1. DE AFSLUITERS MOETEN ALS LAATSTE GEREGISTREERD WORDEN. Express loopt de
      handlers in volgorde af; wie eerder gaat staan, vangt routes af die nog
      moesten komen. Deze module wordt dus onderaan server.js aangeroepen, na
      alle routers -- en de afsluiters gaan hier als eerste.
   2. backupData KOMT HIER VANDAAN MAAR WORDT EERDER GEBRUIKT. De cluster-route
      roept hem aan direct na een overname. Dat mag: die route DRAAIT pas als de
      server luistert, en dan is deze module allang klaar. Daarom geeft hij
      backupData terug in plaats van hem zelf ergens te bewaren -- een tweede
      plek met dezelfde waarheid is precies wat we niet willen.
   ========================================================================== */
'use strict';

module.exports = function start(deps) {
  const {
    app, fs, path, PUBLIC_DIR, DATA_DIR, UPLOAD_DIR,
    log, db, accounts, save, eigenaar, webpush, kern,
    checkpointSqlite, checkpointGrootboek,
    initRealtime, startGedeeld, startSqliteSync, startPostgres, flushBijAfsluiten,
    DEMO, PRODUCTION, STORE, zetEigenaarsAccount, loginFails, pinSlot, ruimBuffer, openBonnen, media
  } = deps;

  require('./afsluiters')({ app, path, PUBLIC_DIR, log });

  const maakBackup = require('./backup');
  const { backupData } = maakBackup({
    fs, path, DATA_DIR, db, accounts, checkpointSqlite, checkpointGrootboek
  });

  /* Een scan of bestand van een gewist lid dat de vorige keer niet weg wilde (./vergeetrest.js).
     Met PostgreSQL weet deze server dat pas als de gedeelde stand is ingelezen; daarna doet de
     bewaarveger het elk uur. */
  const { hervat } = require('./vergeetrest')(kern);
  const metRest = async (...a) => {
    await startPostgres(...a);
    if (STORE === 'postgres') hervat().catch(e => log.uitzondering(e, { bron: 'vergeetrest' }));
  };
  require('./opslagstart')({ log, accounts, initRealtime, startGedeeld, startSqliteSync,
    startPostgres: metRest, DEMO, STORE, zetEigenaarsAccount,
    ruimDemo: () => require('../kern/initdata/na-laden')({ db, save, accounts, sessions: kern.sessions, DEMO }),
    // Lokaal na initRealtime(); bij PG binnen de pre-ready fase na de accountspiegel.
    demoPapieren: () => require('../kern/staffseed-papieren').zaaiPapieren({
      db, save, accounts, findSupplier: kern.findSupplier, log }) });

  /* Periodiek onderhoud: verlopen snelheidslimiet-tellers en oude event-buffers
     opruimen, zodat het geheugen niet langzaam volloopt bij veel unieke
     bezoekers. De ronde zelf staat in ./onderhoud.js en niet hier, want in een
     `setInterval` van vijf minuten kan geen enkele toets erbij -- en juist deze
     veger heeft twee keer de inlogrem gelost. Hier blijft alleen de klok. */
  const { onderhoudsronde, RONDE_MS } = require('./onderhoud');
  /* De kappen horen bij het onderhoud en niet bij de schrijfroutes: een kap die
     in een verzoek duizenden rijen wil weghalen, botst op de begroting -- en
     die weigering houdt zichzelf in stand. Zie kern/kappen.js. */
  const kappen = require('../kern/kappen').maakKappen({ db, save, media, log });
  const onderhoud = () => onderhoudsronde({ loginFails, pinSlot, ruimBuffer, kappen, vooruitblik: kern.vooruitblikVastleggen });
  setInterval(() => {
    require('../lib/klokbeurt').klokbeurt('onderhoud', onderhoud, { klaar: ronde => {
      if (ronde.vooruitblik && ronde.vooruitblik.ok === false) log.warn('kostenvooruitblik niet vastgelegd: ' + ronde.vooruitblik.fout);
    } });
    // een ritaanvraag waar geen chauffeur op kwam (../kern/mobiliteit/verloop.js)
    if (kern.mobiliteitKlok) require('../lib/klokbeurt').klokbeurt('ritverloop', kern.mobiliteitKlok.ritVerloopRonde, { als: kern.mobiliteitKlok.ritVerloopNodig });
    /* Bevestigd geld waarvan de domeinafhandeling tijdens een opslag- of
       processtoring strandde, blijft niet op een nieuwe providerretry wachten. */
    if (kern.betaalWaarheid && typeof kern.betaalWaarheid.ronde === 'function')
      kern.betaalWaarheid.ronde().catch(e => log.uitzondering(e, { bron: 'betaalwaarheid-herstel' }));
    // een verkoop op de winkelvloer waarvan het antwoord van de betaling wegviel (../kern/retail/openbonnen.js)
    openBonnen({ naloop: kern.pay.kasNaloop, facturatie: kern.facturatie })
      .catch(e => log.uitzondering(e, { bron: 'open-bonnen' }));
    if (kern.aanmeldingen?.automatisch) kern.aanmeldingen.automatisch.ronde()
      .then(r => { if (r.fouten?.length) log.warn('Abonnementen vragen herstel', { aantal: r.fouten.length }); })
      .catch(e => log.uitzondering(e, { bron: 'abonnementen-herstel' }));
  }, RONDE_MS).unref();

  /* Een IdP-retry blijft gewenst, maar is niet de enige herstelmotor. Een na
     de accounttransactie afgebroken SCIM-verzoek wordt ook na herstart hervat. */
  if (kern.scimUserSync && typeof kern.scimUserSync.ronde === 'function') {
    const scimHerstel = () => {
      try { kern.scimUserSync.ronde(); }
      catch (e) { log.uitzondering(e, { bron: 'scim-deprovisioning-herstel' }); }
    };
    scimHerstel();
    setInterval(scimHerstel, require('../scim/user-sync').HERSTEL_MS).unref();
  }

  backupData();
  setInterval(backupData, maakBackup.RITME_MS);

  /* De bewaarveger en de regel eronder (tot wanneer iemand lid is) staan in
     ./bewaarveger.js. Die regel gaat over iemands gegevens en hoorde niet
     middenin een opstartblok te staan. */
  require('./bewaarveger')({ db, save, accounts, log, UPLOAD_DIR,
    // de ontmoetradar wist zijn eigen verlopen posities; de veger roept dat alleen aan (NAVIGATIE.md N14)
    radarVeeg: () => (typeof kern.ontmoetVergeetOudePosities === 'function' ? kern.ontmoetVergeetOudePosities() : 0),
    /* en de posities die bij een melding of venster horen: elk domein wist zijn
       eigen (NAVIGATIE.md N18, N19). Een naam die ontbreekt veegt niets. */
    sosVeeg: [(t, data) => require('../kern/voertuigsos').vergeetVoertuigSos(data.boekingen, t)].concat(
      [() => kern.ontmoetVergeetSosPosities,
        () => kern.veiligheidBewaren?.veiligVergeetSosPosities,
        () => kern.veiligheidBewaren?.veiligVergeetVerlopenPlekken,
        () => kern.bevVergeetSosPosities, () => kern.bevVergeetRondePosities]
        .map(lees => (t) => { const veeg = lees(); return typeof veeg === 'function' ? veeg(t) : 0; })),
    // sollicitatiepost op de leidingsplek van RTMail (584A): de ronde blijft van het domein
    leidingVeeg: (t) => (kern.rtmailBewaar ? kern.rtmailBewaar.leiding.ronde(t,
      { meld: (...a) => kern.beveilig && kern.beveilig.meld(...a) }) : null),
    vergeetRest: hervat,
    bijlageVeeg: () => (kern.rtf.bijlageBrug.veeg ? kern.rtf.bijlageBrug.veeg() : 0) });

  require('./startcontrole')({ PRODUCTION, DEMO, accounts, eigenaar });

  const { server } = require('./luister')({ app, log, db, accounts, save, webpush, kern,
    DATA_DIR, flushBijAfsluiten });

  /* VANAF HIER MAG DE WERELD LIEGEN. De verraadsmotor staat tijdens de opstart
     uit: een `schrijf-faalt` op een zaai- of migratieschrijfactie laat de server
     niet eens opkomen, en dan meet een sabotageronde niets. Op 'listening' en
     niet hier direct -- luister() keert terug zodra app.listen is AANGEROEPEN.
     Zie ../lib/verraadfase.js; dit is de enige plek die hem omzet. */
  server.on('listening', () => require('../lib/verraadfase').zetVerkeerAan());

  return { server, backupData };
};
