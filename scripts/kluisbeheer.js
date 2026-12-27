/* Beheer van de identiteitskluis: stand opnemen, migreren en de sleutel roteren.

   De kluis versleutelt naam, e-mail, telefoon en het ledendossier. Twee dingen
   horen daarbij die je moet kunnen zien en kunnen doen:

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

   Draai (in dezelfde omgeving als de app: dezelfde sleutels, datamap en database):
     npm run kluisbeheer               stand opnemen (verandert niets)
     npm run kluisbeheer -- --migreer  herzegel alles wat nog werk nodig heeft
     npm run kluisbeheer -- --roteer   verse sleutel erbij en alles hersleutelen

   Veilig om vaker te draaien: rijen die al klaar zijn worden overgeslagen, en een
   rij die niet opengaat blijft met opzet staan (migreren mag nooit gegevens
   vernietigen). Maak eerst een kopie van server/data als je nerveus bent.

   Met DATABASE_URL staan de accounts in PostgreSQL en is rtg.db op elke server een
   kopie; ze gaan allebei mee.

   DE ROTATIE, op volgorde:
     1. Zet de app stil, op elke server. Een draaiende app houdt de oude ring in het
        geheugen en krijgt wat hier overgezet is pas na een herstart weer open.
     2. Draai --roteer op een server. De nieuwe ring komt in vault.ring in de datamap.
     3. Bij meerdere instances moet die ring op ELKE instance gelijk zijn: kopieer
        vault.ring, of zet RTG_VAULT_RING (komma-gescheiden hex, nieuwste eerst). Staat
        RTG_VAULT_RING al in de omgeving, dan gaat die voor het bestand en hoort de
        nieuwe ring daar ook in. Zonder de ring kan een instance de verse blobs niet
        lezen.
     4. Bewaar een kopie van de ring bij de andere sleutels en start de app.

   RTG_VAULT_KEY zelf verandert daarbij NOOIT. De zoek-hashes op e-mail en telefoon
   roteren niet mee; die blijven op de oorspronkelijke sleutel, anders kan niemand
   meer op zijn e-mailadres inloggen.

   De opslagsleutel (RTG_ENC_KEY: de hele database, bestanden, media) is een andere
   sleutel met een eigen commando: npm run opslagsleutel. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const migreren = process.argv.includes('--migreer');
const roteren = process.argv.includes('--roteer');
let ringBij = null;   // het pad van vault.ring, zodra de nieuwe sleutel erin staat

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

const toon = (label, s) => console.log('  ' + label + s.rijen + ' rijen | ' + s.gebonden + ' gebonden, ' +
  s.ongebonden + ' ongebonden, ' + s.onleesbaar + ' onleesbaar | ' +
  s.oudeSleutel + ' op een oude sleutel | ' + s.sleutels + ' sleutel(s) in de ring');

function waarschuwOnleesbaar(n) {
  if (!n) return false;
  console.log('\n  LET OP: ' + n + ' rij(en) gaan met GEEN enkele sleutel open.');
  console.log('  Dat is geen migratieachterstand maar een signaal: een ontbrekende sleutel uit');
  console.log('  de ring, of een blob die iemand heeft verplaatst. Ze zijn NIET aangeraakt.');
  console.log('  Zoek dat eerst uit voordat je verder gaat.');
  return true;
}

function naDeRotatie(gedeeld) {
  console.log('\n  VOORDAT DE APP WEER START:');
  console.log('  - Bewaar een kopie van ' + ringBij + ' bij de andere sleutels.');
  console.log('    Zonder de bovenste regel daaruit zijn alle namen en dossiers onleesbaar.');
  if ((process.env.RTG_VAULT_RING || '').trim()) {
    console.log('  - RTG_VAULT_RING staat in de omgeving en gaat voor het bestand. Zet er dit in:');
    console.log('      paste -sd, ' + ringBij);
  }
  if (gedeeld) console.log('  - Zet dezelfde ring op elke andere server (vault.ring of RTG_VAULT_RING).');
  console.log('  - Laat RTG_VAULT_KEY zoals hij is: inloggen op e-mail en telefoon hangt eraan.');
}

(async () => {
  // In de container staan de sleutels in een gemount bestand; dat moet gelezen zijn voordat de accountlaag laadt.
  if (process.env.RTG_ENV_FILE) require('./docker/start').bouwOmgeving(process.env);
  const url = process.env.DATABASE_URL || process.env.PG_URL;
  eisSleutel(!!url);
  const accounts = require('../server/accounts');
  accounts.init();
  const S = require('../server/accounts/state');
  const onderhoud = require('../server/accounts/onderhoud');
  const gedeeld = require('../server/accounts/onderhoud-gedeeld');
  const pg = url ? require('../server/pgaccounts').maakPgAccounts({ url }) : null;

  const plekken = [{ naam: 'rtg.db', stand: () => onderhoud.stand(S.db), migreer: () => onderhoud.migreer(S.db) }];
  if (pg) plekken.push({ naam: 'PostgreSQL', stand: () => gedeeld.stand(pg), migreer: () => gedeeld.migreer(pg) });
  const som = (standen, veld) => standen.reduce((n, s) => n + s[veld], 0);
  const neemStand = async label => {
    const uit = [];
    for (const p of plekken) {
      const s = await p.stand(); uit.push(s);
      toon(label.padEnd(8) + (pg ? p.naam.padEnd(12) : ''), s);
    }
    return uit;
  };

  try {
    console.log('\nIdentiteitskluis (' + require('../server/accounts/gebonden').KOLOMMEN.join(', ') + ')\n');
    const voor = await neemStand('nu:');

    if (!migreren && !roteren) {
      const stuk = waarschuwOnleesbaar(som(voor, 'onleesbaar')), los = som(voor, 'ongebonden'), oud = som(voor, 'oudeSleutel');
      if (los) {
        console.log('\n  ' + los + ' rij(en) staan nog ongebonden: leesbaar en werkend, maar hun');
        console.log('  blobs zijn nog verplaatsbaar. Draai `npm run kluisbeheer -- --migreer`.');
      }
      if (oud) {
        console.log('\n  ' + oud + ' rij(en) staan nog op een oudere sleutel uit de ring.');
        console.log('  Draai `npm run kluisbeheer -- --migreer` om de rotatie af te maken.');
      }
      if (!stuk && !los && !oud) {
        console.log('\n  De kluis is rond: elke gevulde kolom is gebonden en staat op de actieve sleutel.');
      }
      return stuk ? 1 : 0;
    }
    // een enkele rij die niet opengaat is een signaal, geen enkele die opengaat is de verkeerde sleutel
    if (som(voor, 'onleesbaar') && !som(voor, 'gebonden') && !som(voor, 'ongebonden'))
      throw new Error('geen enkele rij gaat open. Dit is niet de sleutel (of niet de ring) van deze gegevens; er is niets veranderd.');

    const doe = (naam, u) => console.log('  ' + (pg ? naam + ': ' : '') + u.rijen + ' rij(en) herzegeld, ' + u.kolommen + ' kolom(men) bijgewerkt.');
    if (roteren) {
      console.log('\n  roteren: verse sleutel erbij, ring naar schijf, dan hersleutelen...');
      const uitslag = onderhoud.roteer(S.db, { schrijfRing: ring => { accounts.schrijfKluisRing(ring); ringBij = accounts.RING_FILE; } });
      console.log('  ring staat op ' + uitslag.sleutels + ' sleutel(s) in ' + ringBij);
      doe(plekken[0].naam, uitslag);
    } else console.log('\n  migreren...');
    for (const p of plekken.slice(roteren ? 1 : 0)) doe(p.naam, await p.migreer());
    console.log('');

    const na = await neemStand('na:');
    const stuk = waarschuwOnleesbaar(som(na, 'onleesbaar'));
    const los = som(na, 'ongebonden'), oud = som(na, 'oudeSleutel');
    if (los || oud) console.log('\n  Er staat nog werk open (' + los + ' ongebonden, ' + oud + ' op een oude sleutel). Draai --migreer om het af te maken.');
    else if (!stuk) console.log('\n  Klaar: de kluis is rond.');
    if (roteren) naDeRotatie(!!pg);
    console.log('');
    return stuk || los || oud ? 1 : 0;
  } finally { if (pg) await pg.sluit(); }
})().then(code => process.exit(code), e => {
  console.error('\n  GESTOPT: ' + e.message);
  if (ringBij) console.error('  De nieuwe sleutel staat al in ' + ringBij + '. Maak het af met --migreer; niet nog eens --roteer.');
  console.error('');
  process.exit(1);
});
