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

   Let op bij rotatie: de nieuwe sleutel komt in server/data/vault.ring te staan.
   Bij meerdere instances moet die ring op ELKE instance gelijk zijn -- zet hem daar
   dus ook (RTG_VAULT_RING, komma-gescheiden hex, nieuwste eerst), net als
   RTG_VAULT_KEY. Zonder de ring kan een andere instance de verse blobs niet lezen.
   Een draaiende app kent een nieuwe sleutel pas na een herstart. Zonder PostgreSQL
   hersleutelt --roteer meteen, dus zet de app daar eerst stil; met PostgreSQL stopt
   --roteer na het maken van de sleutel: eerst de ring overal, dan --migreer.
   De zoek-hashes op e-mail, telefoon en het SSO-subject roteren NIET mee; die blijven
   op de oorspronkelijke sleutel, anders herkent de volgende inlog niemand meer. */
const accounts = require('../server/accounts');
accounts.init();
const S = require('../server/accounts/state');
const onderhoud = require('../server/accounts/onderhoud');
const mirror = require('../server/accounts/mirror');
const sso = require('../server/sso/identiteiten');
const inPg = require('./lib/kluisbeheer-pg');

const migreren = process.argv.includes('--migreer');
const roteren = process.argv.includes('--roteer');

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

async function hoofd(pg) {
  const neemStand = () => (pg ? inPg.stand(pg) : onderhoud.stand(S.db));
  console.log('\nIdentiteitskluis' + (pg ? ' in PostgreSQL' : '') + ' (' +
    Object.entries(onderhoud.TABELLEN).map(([t, k]) => t + ': ' + k.join(', ')).join('; ') + ')\n');
  const voor = await neemStand();
  toon('nu:', voor);
  const ssoOpen = toonSso();

  if (!migreren && !roteren) {
    const stuk = waarschuwOnleesbaar(voor);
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

  let uitslag;
  if (roteren) {
    console.log('\n  roteren: verse sleutel erbij, ring naar schijf' + (pg ? '...' : ', dan hersleutelen...'));
    if (!pg) uitslag = onderhoud.roteer(S.db, { schrijfRing: accounts.schrijfKluisRing });
    const sleutels = pg ? onderhoud.nieuweSleutel(accounts.schrijfKluisRing) : uitslag.sleutels;
    console.log('  ring staat op ' + sleutels + ' sleutel(s) in ' + accounts.RING_FILE);
    if (process.env.RTG_VAULT_RING)
      console.log('  LET OP: RTG_VAULT_RING staat in de omgeving en gaat voor dat bestand. Werk hem bij voor de volgende start.');
    if (pg) {
      console.log('\n  Er is nog NIETS hersleuteld: een instance zonder deze ring kan de nieuwe waarden niet lezen.');
      console.log('  1. zet de ring op elke instance (RTG_VAULT_RING of dat bestand) en herstart ze;');
      console.log('  2. draai daarna `npm run kluisbeheer -- --migreer`.\n');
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
  const stuk = waarschuwOnleesbaar(na);
  if (na.ongebonden || na.oudeSleutel) {
    console.log('\n  Er staat nog werk open (' + na.ongebonden + ' ongebonden, ' + na.oudeSleutel + ' op een oude sleutel).');
    return false;
  }
  if (stuk || !schoon) return false;
  console.log('\n  Klaar: de kluis is rond.\n');
  return true;
}

const pg = mirror.PGMODE ? require('../server/pgaccounts').maakPgAccounts({
  url: process.env.DATABASE_URL || process.env.PG_URL,
  log: { warn: (m, v) => console.warn('  [pgaccounts]', m, v || '') } }) : null;
hoofd(pg).then(goed => { process.exitCode = goed ? 0 : 1; }, e => {
  console.error('\n  Mislukt: ' + e.message);
  console.error('  Er gaat niets verloren: wat al herzegeld is, leest gewoon. Los dit op en draai het opnieuw.');
  process.exitCode = 1;
}).finally(() => (pg ? pg.sluit() : null));
