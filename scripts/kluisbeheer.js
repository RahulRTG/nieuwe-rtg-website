/* Beheer van de identiteitskluis: stand opnemen, migreren en de sleutel roteren.

   De kluis versleutelt naam, e-mail, telefoon en het ledendossier, en de naam van
   personeel. Twee dingen horen daarbij die je moet kunnen zien en kunnen doen:

   1. CONTEXT-BINDING. Een blob zonder binding kan met databasetoegang verplaatst
      worden naar een andere rij of kolom -- en dan leest het huis een echte naam
      bij de verkeerde codenaam. Sinds server/accounts/gebonden.js gaat de plek
      (tabel, kolom, rij-id) als AAD mee, dus verplaatsen levert niets meer op.
   2. SLEUTELROTATIE. Een gecompromitteerde sleutel moet te vervangen zijn zonder
      de gegevens te verliezen. De kluis houdt daarvoor een keyring: zegelen gaat
      met de nieuwste sleutel, lezen probeert ze allemaal.

   Bestaande rijen migreren automatisch bij hun eerstvolgende schrijfactie. Dit
   script doet het actief, zodat je het niet hoeft af te wachten en kunt AANTONEN
   dat de kluis rond is.

   Draai:
     npm run kluisbeheer               stand opnemen (verandert niets)
     npm run kluisbeheer -- --migreer  herzegel alles wat nog werk nodig heeft
     npm run kluisbeheer -- --roteer   verse sleutel erbij en alles hersleutelen
       met --laat-onleesbaar erbij ook als er een rij blijvend beschadigd is; die blijft staan

   Veilig om vaker te draaien: rijen die al klaar zijn worden overgeslagen, en een
   rij die niet opengaat blijft met opzet staan (migreren mag nooit gegevens
   vernietigen). Maak eerst een kopie van server/data als je nerveus bent.

   Migreren en roteren ruimen daarna de resten op. SQLite laat een overschreven
   waarde in de vrije ruimte van rtg.db staan, en een back-up neemt die mee; daarom
   wordt het bestand opnieuw opgebouwd. Dat houdt schrijvers even op: doe het op een
   rustig moment.

   MET POSTGRESQL (DATABASE_URL) is rtg.db een kopie en gebeurt het werk in de
   database; zie scripts/lib/kluisbeheer-pg.js. De kopie op deze machine volgt
   vanzelf zolang de app draait. Heb je er meer, draai het dan op elke machine.

   DE ROTATIE. Een draaiende app houdt de oude ring in het geheugen en kent een nieuwe
   sleutel pas na een herstart. Zonder PostgreSQL hersleutelt --roteer meteen, dus zet
   de app daar eerst stil. Met PostgreSQL maakt --roteer alleen de sleutel; de waarden
   gaan pas om met --migreer, als elke server de ring heeft. De ring komt in vault.ring
   in de datamap. Staat RTG_VAULT_RING (komma-gescheiden hex, nieuwste eerst) in de
   omgeving, dan gaat die voor het bestand en hoort de nieuwe ring daar ook in. Loopt die
   variabele achter op het bestand, of gaat er een rij niet open, dan weigert --roteer.

   RTG_VAULT_KEY zelf verandert daarbij NOOIT. De zoek-hashes op e-mail, telefoon en
   het SSO-subject roteren niet mee; die blijven op de oorspronkelijke sleutel, anders
   herkent de volgende inlog niemand meer.

   De opslagsleutel (RTG_ENC_KEY: de hele database, bestanden, media) is een andere
   sleutel met een eigen commando: npm run opslagsleutel. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ringbestand = require('../server/accounts/ringbestand');

const migreren = process.argv.includes('--migreer');
const roteren = process.argv.includes('--roteer');
const laatOnleesbaar = process.argv.includes('--laat-onleesbaar');
let ringBij = null;   // het pad van vault.ring, zodra de nieuwe sleutel erin staat
let accounts, S, onderhoud, sso, inPg;

/* Zonder de kluissleutel van de app zou init() er een verse naast zetten. Die opent
   niets, en een rotatie daarmee zet twee vreemde sleutels in de ring van de app. */
function eisSleutel(gedeeld) {
  const map = process.env.RTG_DATA_DIR || path.join(__dirname, '..', 'server', 'data');
  const vreemd = require('./lib/datamap-eigenaar')(map);
  if (vreemd) throw new Error(vreemd);
  const er = naam => fs.existsSync(path.join(map, naam));
  if (!process.env.RTG_VAULT_KEY && !er('vault.key') && (gedeeld || er('rtg.db')))
    throw new Error('RTG_VAULT_KEY staat niet in deze omgeving en er is geen vault.key in ' + map + '. Draai dit met dezelfde omgeving als de app.');
}

/* Staat er in vault.ring een sleutel die niet in RTG_VAULT_RING zit, dan is een eerdere
   rotatie niet overgenomen. Verder gaan zou de namen onder die sleutel laten liggen en een
   nieuwe ring over de enige kopie ervan heen schrijven. */
function eisHeleRing() {
  const regels = ringbestand.mist(accounts.RING_FILE, S.RING);
  if (!regels.length) return;
  // de kant-en-klare opdracht alleen als zij niets uit RTG_VAULT_RING laat vallen
  const bestand = fs.readFileSync(accounts.RING_FILE, 'utf8').toLowerCase(), alles = S.RING.every(k => bestand.includes(k.toString('hex')));
  throw new Error('regel ' + regels.join(', ') + ' van ' + accounts.RING_FILE + ' staat niet in RTG_VAULT_RING; er is niets veranderd.' +
    '\n  Een eerdere rotatie is niet overgenomen, en de namen onder die sleutel gaan nu niet open. ' +
    (alles ? 'Zet dit in RTG_VAULT_RING:\n      paste -sd, ' + accounts.RING_FILE
      : 'Zet die\n  regels in RTG_VAULT_RING erbij, de nieuwste sleutel vooraan, en laat staan wat er al in staat.') +
    '\n  Start daarna de app en draai dit opnieuw.');
}

function toon(label, s) {
  console.log('  ' + label.padEnd(8) + s.rijen + ' rijen | ' + s.gebonden + ' gebonden, ' +
    s.ongebonden + ' ongebonden (' + s.plat + ' zonder versleuteling), ' + s.onleesbaar + ' onleesbaar | ' +
    s.oudeSleutel + ' op een oude sleutel | ' + s.sleutels + ' sleutel(s) in de ring');
}

/* De koppelingen met een provider (server/sso/identiteiten.js) staan alleen in rtg.db,
   ook met PostgreSQL. Ze dragen geen kluiswaarde maar een zoekwaarde, dus ze tellen
   apart en doen niet mee aan een nieuwe sleutel. */
function toonSso() {
  const open = sso.leesbaar(S.db).length;
  if (open) console.log('  sso:    ' + open + ' koppeling(en) met een provider dragen het subject nog leesbaar, vaak een e-mailadres');
  return open;
}

function waarschuwOnleesbaar(s) {
  if (!s.onleesbaar) return false;
  console.log('\n  LET OP: ' + s.onleesbaar + ' rij(en) gaan met GEEN enkele sleutel open.');
  console.log('  Dat is geen migratieachterstand maar een signaal: een ontbrekende sleutel uit');
  console.log('  de ring, of een blob die iemand heeft verplaatst. Ze zijn NIET aangeraakt.');
  console.log('  Zoek dat eerst uit voordat je verder gaat.');
  return true;
}

/* De resten: eerst in PostgreSQL, dan in het bestand op deze machine. Elke stap die
   niet lukt is werk dat open staat; dan staat de oude waarde er dus nog. */
async function ruimOp(pg) {
  let klaar = true;
  const stap = async (wat, doe) => {
    try {
      if (await doe() === false) throw Error('een ander proces leest nog mee');
      console.log('  opgeruimd: ' + wat + ' is opnieuw opgebouwd, zonder resten van oude waarden.');
    } catch (e) {
      klaar = false;
      console.log('  NIET opgeruimd: in ' + wat + ' staan nog resten van oude waarden (' + e.message + '). Draai dit nog eens.');
    }
  };
  if (pg) {
    await stap('supplier_staff in PostgreSQL', () => inPg.ruimOp(pg));
    console.log('  users in PostgreSQL is niet opnieuw opgebouwd: `VACUUM FULL users` sluit die tabel zolang af, kies zelf het moment.');
    const kopie = await inPg.wachtOpKopie(S.db);
    toon('kopie:', kopie);
    if (kopie.ongebonden || kopie.oudeSleutel) {
      console.log('  De kopie in rtg.db loopt nog achter; hij volgt bij de eerstvolgende start van de app.');
      console.log('  Draai dit daarna nog eens, dan is ook het bestand op deze machine schoon.');
      return false;
    }
  }
  await stap('rtg.db', () => onderhoud.ruimOp(S.db));
  return klaar;
}

function naDeRotatie(gedeeld) {
  console.log('\n  ' + (gedeeld ? 'DOE DIT NU:' : 'VOORDAT DE APP WEER START:'));
  console.log('  - Bewaar een kopie van ' + ringBij + ' bij de andere sleutels.');
  console.log('    Zonder de bovenste regel daaruit zijn alle namen en dossiers onleesbaar.');
  if ((process.env.RTG_VAULT_RING || '').trim()) {
    console.log('  - RTG_VAULT_RING staat in de omgeving en gaat voor het bestand. Zet er dit in:');
    console.log('      paste -sd, ' + ringBij);
  }
  console.log('  - Laat RTG_VAULT_KEY zoals hij is: inloggen op e-mail en telefoon hangt eraan.');
  if (!gedeeld) return;
  console.log('  - Zet dezelfde ring op elke andere server (vault.ring of RTG_VAULT_RING) en herstart ze allemaal.');
  console.log('  - Draai daarna `npm run kluisbeheer -- --migreer`. Pas dan liggen de gegevens onder de nieuwe sleutel.\n');
}

async function hoofd(pg) {
  const neemStand = () => (pg ? inPg.stand(pg) : onderhoud.stand(S.db));
  console.log('\nIdentiteitskluis' + (pg ? ' in PostgreSQL' : '') + ' (' +
    Object.entries(onderhoud.TABELLEN).map(([t, k]) => t + ': ' + k.join(', ')).join('; ') + ')\n');
  const voor = await neemStand();
  toon('nu:', voor);
  const ssoOpen = toonSso();

  if (!migreren && !roteren) {
    const stuk = waarschuwOnleesbaar(voor);
    eisHeleRing();
    if (voor.ongebonden > 0) {
      console.log('\n  ' + voor.ongebonden + ' rij(en) staan nog ongebonden: leesbaar en werkend, maar hun');
      console.log('  blobs zijn nog verplaatsbaar. Draai `npm run kluisbeheer -- --migreer`.');
      if (voor.plat) console.log('  Daarvan staan er ' + voor.plat + ' leesbaar in de database, dus ook in elke back-up ervan.');
    }
    if (voor.oudeSleutel > 0) {
      console.log('\n  ' + voor.oudeSleutel + ' rij(en) staan nog op een oudere sleutel uit de ring.');
      console.log('  Draai `npm run kluisbeheer -- --migreer` om de rotatie af te maken.');
    }
    if (ssoOpen) console.log('\n  Draai `npm run kluisbeheer -- --migreer` om die koppelingen op een zoekwaarde te zetten.');
    if (!stuk && !voor.ongebonden && !voor.oudeSleutel && !ssoOpen) {
      console.log('\n  De kluis is rond: elke gevulde kolom is gebonden en staat op de actieve sleutel.');
    }
    return !stuk;
  }

  eisHeleRing();
  // een enkele rij die niet opengaat is een signaal, geen enkele die opengaat is de verkeerde sleutel
  if (voor.onleesbaar && !voor.gebonden && !voor.ongebonden)
    throw new Error('geen enkele rij gaat open. Dit is niet de sleutel (of niet de ring) van deze gegevens; er is niets veranderd.');
  /* Een beschadigde rij mag het vervangen van een gelekte sleutel niet voorgoed tegenhouden.
     De oude sleutels blijven in de ring, dus wat nu niet opengaat raakt niets extra kwijt. */
  if (roteren && waarschuwOnleesbaar(voor) && !laatOnleesbaar)
    throw new Error('er komt geen nieuwe sleutel bij zolang er onleesbare rijen zijn; er is niets veranderd. ' +
      'Is uitgezocht dat ze echt beschadigd zijn, en is het geen ontbrekende sleutel, zet er dan --laat-onleesbaar bij.');

  let uitslag;
  if (roteren) {
    console.log('\n  roteren: verse sleutel erbij, ring naar schijf' + (pg ? '...' : ', dan hersleutelen...'));
    const schrijfRing = ring => { accounts.schrijfKluisRing(ring); ringBij = accounts.RING_FILE; };
    if (!pg) uitslag = onderhoud.roteer(S.db, { schrijfRing });
    const sleutels = pg ? onderhoud.nieuweSleutel(schrijfRing) : uitslag.sleutels;
    console.log('  ring staat op ' + sleutels + ' sleutel(s) in ' + ringBij);
    if (pg) {
      console.log('\n  Er is nog NIETS hersleuteld: een server zonder deze ring kan de nieuwe waarden niet lezen.');
      naDeRotatie(true);
      return false;
    }
  } else {
    console.log('\n  migreren...');
    uitslag = pg ? await inPg.migreer(pg) : onderhoud.migreer(S.db);
  }
  console.log('  ' + uitslag.rijen + ' rij(en) herzegeld, ' + uitslag.kolommen + ' kolom(men) bijgewerkt.');
  if (ssoOpen) console.log('  ' + sso.zetAllesOm(S.db) + ' koppeling(en) met een provider op een zoekwaarde gezet.');
  const schoon = await ruimOp(pg);

  const na = await neemStand();
  toon('na:', na);
  if (roteren) naDeRotatie(false);
  const stuk = waarschuwOnleesbaar(na);
  if (na.ongebonden || na.oudeSleutel) {
    console.log('\n  Er staat nog werk open (' + na.ongebonden + ' ongebonden, ' + na.oudeSleutel + ' op een oude sleutel).');
    return false;
  }
  if (stuk || !schoon) return false;
  console.log('\n  Klaar: de kluis is rond.\n');
  return true;
}

(async () => {
  // In de container staan de sleutels in een gemount bestand; dat moet gelezen zijn voordat de accountlaag laadt.
  if (process.env.RTG_ENV_FILE) require('./docker/start').bouwOmgeving(process.env);
  const url = process.env.DATABASE_URL || process.env.PG_URL;
  eisSleutel(!!url);
  accounts = require('../server/accounts');
  accounts.init();
  S = require('../server/accounts/state');
  onderhoud = require('../server/accounts/onderhoud');
  sso = require('../server/sso/identiteiten');
  inPg = require('./lib/kluisbeheer-pg');
  const pg = url ? require('../server/pgaccounts').maakPgAccounts({
    url, log: { warn: (m, v) => console.warn('  [pgaccounts]', m, v || '') } }) : null;
  try { return await hoofd(pg); } finally { if (pg) await pg.sluit(); }
})().then(goed => process.exit(goed ? 0 : 1), e => {
  console.error('\n  GESTOPT: ' + e.message);
  if (ringBij) console.error('  De nieuwe sleutel staat al in ' + ringBij + '. Maak het af met --migreer; niet nog eens --roteer.');
  console.error('');
  process.exit(1);
});
