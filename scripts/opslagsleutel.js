#!/usr/bin/env node
/* DE OPSLAGSLEUTEL VERVANGEN: tellen wat er nog onder een oude sleutel ligt, en het
   overzetten naar de huidige.

   Draai (in dezelfde omgeving als de app: dezelfde sleutels, datamap en database):
     npm run opslagsleutel                    tellen, verandert niets
     npm run opslagsleutel -- --hersleutel    alles onder RTG_ENC_KEY zetten

   DE VOLGORDE BIJ EEN NIEUWE SLEUTEL. Nooit alleen RTG_ENC_KEY vervangen: zonder de
   oude sleutel gaat er niets meer open en stopt de start.
     1. Zet de nieuwe sleutel in RTG_ENC_KEY en de oude vooraan in RTG_ENC_RING.
        Herstart. Alles blijft leesbaar en wat nieuw is ligt onder de nieuwe sleutel.
     2. Zet de app stil, op elke server.
     3. Draai --hersleutel, op elke server: elke server heeft een eigen datamap.
     4. Start de app en draai het tellen. Zegt dat "RTG_ENC_RING mag leeg", dan mag
        dat bij de volgende herstart. Bewaar de oude sleutel offline zolang er
        back-ups zijn van voor de wissel; die gaan nergens anders mee open.

   WAAROM DE APP STIL MOET STAAN. Een bestand heeft geen slot. Er wordt vlak voor het
   vervangen nog gekeken of het veranderd is, maar daartussen past altijd nog een
   schrijfactie. In de database kan dat niet: daar staat de oude waarde in de UPDATE.
   Een vergeten app kost dus geen rij, en waarschijnlijk geen bestand; dat laatste is
   geen belofte.

   ONDERBREKEN MAG, op elk moment. Elke waarde zegt zelf onder welke sleutel ze ligt,
   dus opnieuw draaien gaat verder waar het ophield. Een waarde die met geen sleutel
   opengaat blijft zoals ze is en staat in de uitvoer.

   DIT WIST NIETS. De oude versie van een waarde kan nog op de schijf staan (vrije
   ruimte, oude rijen in PostgreSQL) en staat in elke back-up. Is de oude sleutel
   gelekt, dan blijft wat er toen al gekopieerd is daarmee leesbaar.

   Uitgang 0 betekent: alles gaat open en niets hangt nog aan een oude sleutel.

   De identiteitskluis (namen, e-mail, dossiers) heeft een eigen sleutel en een eigen
   commando: npm run kluisbeheer. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

/* In de container staan de sleutels niet in de omgeving maar in een gemount bestand;
   dat moet gelezen zijn voordat de kluis zijn sleutels pakt. */
let kluis;
try {
  if (process.env.RTG_ENV_FILE) require('./docker/start').bouwOmgeving(process.env);
  kluis = require('../server/kluis');
} catch (e) { console.error('\n  ' + e.message + '\n'); process.exit(64); }
const { DATABASE_URL, REDIS_URL, STORE } = require('../server/db/opslag');
const { s3ConfigVanEnv, maakS3Backend } = require('../server/media/s3');
const { MAPPEN } = require('./lib/opslagsleutel-lijst');
const rijen = require('./lib/opslagsleutel-rijen');
const bestanden = require('./lib/opslagsleutel-bestanden');
const { DATA_DIR } = bestanden;

const args = process.argv.slice(2).filter(a => a !== '--');
const hersleutel = args.includes('--hersleutel');
const zeg = (t = '') => console.log(t && '  ' + t);
class Stop extends Error {}

function vooraf() {
  if (args.some(a => a !== '--hersleutel')) throw new Stop('Onbekende optie: ' + args.join(' ') + '. Alleen --hersleutel bestaat; zonder optie wordt er geteld.');
  if (!hersleutel) return;
  if (!kluis.AAN) throw new Stop('RTG_ENC_KEY staat niet in deze omgeving. Draai dit met dezelfde omgeving als de app.');
  /* Een bestand dat hier opnieuw wordt neergezet krijgt de gebruiker van dit proces.
     Als root over de datamap van de app kan zij haar eigen gegevens niet meer lezen. */
  const eigenaar = fs.existsSync(DATA_DIR) && process.getuid ? fs.statSync(DATA_DIR).uid : null;
  if (eigenaar !== null && eigenaar !== process.getuid())
    throw new Stop('De datamap ' + DATA_DIR + ' is van gebruiker ' + eigenaar + ' en dit draait als ' + process.getuid() + '. Draai het als die gebruiker.');
}

// Hooguit eens per twee seconden, zodat een lange ronde laat zien dat hij loopt.
let laatst = Date.now();
function meld(tel) {
  if (Date.now() - laatst < 2000) return;
  laatst = Date.now();
  zeg('... ' + tel.plek + ': ' + (tel.huidig + tel.oud + tel.onversleuteld + tel.onleesbaar) + ' bekeken' + (tel.herzegeld ? ', ' + tel.herzegeld + ' overgezet' : ''));
}

async function metKant(kant, werk) { try { return await werk(kant); } finally { await kant.sluit(); } }

/* Een keer alles langs. Overzetten slaat de plekken over waar alleen geteld wordt:
   bewijs en alles wat dit commando niet kent. */
async function ronde(doen) {
  const opties = { hersleutel: doen, meld }, tellingen = [], onbekend = [], bewijs = [];
  const neem = r => { tellingen.push(...r.tellingen); onbekend.push(...r.onbekend); };
  const lite = naam => path.join(DATA_DIR, naam);

  for (const naam of bestanden.databases()) try {
    // Alleen een database met een bekende tabel gaat open om in te schrijven; rtg.db heeft een eigen sleutel.
    const bekend = await metKant(rijen.sqliteKant(lite(naam)), rijen.bekend);
    neem(await metKant(rijen.sqliteKant(lite(naam), doen && bekend.length > 0), k => rijen.database(k, naam, opties)));
  } catch (e) { throw new Error(naam + ': ' + e.message, { cause: e }); }
  if (DATABASE_URL) neem(await metKant(rijen.pgKant(DATABASE_URL), k => rijen.database(k, 'postgres', opties)));

  if (doen) {
    const leden = DATABASE_URL ? rijen.pgKant(DATABASE_URL) : fs.existsSync(lite('rtg.db')) ? rijen.sqliteKant(lite('rtg.db')) : null;
    opties.wacht = leden ? await metKant(leden, require('./lib/opslagsleutel-wissing').wachtOpWissing) : null;
  }
  tellingen.push(...bestanden.dbJson(opties));
  for (const m of MAPPEN) tellingen.push(...bestanden.map(m, opties));
  const s3 = s3ConfigVanEnv(process.env);
  if (s3) neem(await bestanden.objecten(maakS3Backend(s3), opties));
  if (doen) return { tellingen };

  bewijs.push(...bestanden.bewijs());
  const rest = bestanden.onbekend();
  onbekend.push(...rest.verzegeld);
  for (const naam of rest.databases) {
    const r = await metKant(rijen.sqliteKant(lite(naam)), k => rijen.database(k, naam, opties));
    onbekend.push(...r.onbekend, ...r.tellingen.filter(t => t.oud || t.onleesbaar || t.vreemd.length).map(t => t.plek));
  }
  for (const t of tellingen) onbekend.push(...t.vreemd.map(wie => t.plek + ' ' + wie + ' (binnenin)'));
  return { tellingen, bewijs, onbekend };
}

const som = (lijst, veld) => lijst.reduce((n, t) => n + (t[veld] || 0), 0);
function toon(lijst) {
  zeg('plek'.padEnd(48) + ['huidig', 'oud', 'onversleuteld', 'onleesbaar'].map(k => k.padStart(14)).join(''));
  for (const t of lijst) if (t.huidig + t.oud + t.onversleuteld + t.onleesbaar)
    zeg(t.plek.padEnd(48) + [t.huidig, t.oud, t.onversleuteld, t.onleesbaar].map(n => String(n).padStart(14)).join(''));
  for (const t of lijst) for (const wie of t.stuk.slice(0, 10)) zeg('ONLEESBAAR  ' + t.plek + '  ' + wie);
  zeg();
}

/* Wat er nog aan de ring hangt, met wat eraan te doen is. */
function besluit({ tellingen, bewijs, onbekend }) {
  const stuk = som([...tellingen, ...bewijs], 'onleesbaar'), oud = som(tellingen, 'oud'), vast = som(bewijs, 'oud');
  const reden = [];
  if (oud) reden.push(oud + ' waarde(n) onder een oude sleutel. Zet de app stil en draai: npm run opslagsleutel -- --hersleutel');
  if (vast) reden.push(vast + ' bewijsarchief(en) onder een oude sleutel. Die blijven zo: hun ontvangstbewijs hoort bij precies deze bytes.');
  if (onbekend.length) reden.push('Verzegeld op een plek die dit commando niet kent: ' + onbekend.slice(0, 10).join(', ') +
    (onbekend.length > 10 ? ' en nog ' + (onbekend.length - 10) : '') + '. Zoek eerst uit wat dat is; hoort het bij een andere datamap, draai dit dan ook daar (RTG_DATA_DIR).');

  if (stuk) {
    zeg('LET OP: ' + stuk + ' waarde(n) gaan met geen enkele sleutel open. Ze zijn niet aangeraakt.');
    zeg(kluis.AAN ? 'Er ontbreekt een oude sleutel in RTG_ENC_RING, of de waarde is beschadigd of verplaatst.' : 'RTG_ENC_KEY staat niet in deze omgeving.');
    zeg('Gooi geen enkele oude sleutel weg voordat dat is uitgezocht.\n');
  }
  const kaal = som(tellingen, 'onversleuteld');
  if (kaal && kluis.AAN) zeg(kaal + ' waarde(n) staan onversleuteld; --hersleutel verzegelt ze ook.\n');
  if (reden.length) { zeg('RTG_ENC_RING MOET BLIJVEN STAAN:'); for (const r of reden) zeg('- ' + r); }
  else if (kluis.OUDE_SLEUTELS) zeg('RTG_ENC_RING mag leeg: ' + (stuk ? 'van wat opengaat hangt niets' : 'niets hangt') + ' hier nog aan een oude sleutel. Draaien er meer servers, tel dan op elke server.');
  else if (!stuk) zeg('RTG_ENC_RING is leeg en alles gaat open.');
  zeg();
  zeg('Niet geteld: back-ups. Die houden de sleutel van hun dag; bewaar een oude sleutel offline zolang er back-ups van voor de wissel zijn.');
  if (!bewijs.length) zeg('Niet geteld: bewijsarchieven (.rtga, .rtge), want RTG_EVIDENCE_ARCHIVE_DIR en RTG_EVIDENCE_EXPORT_DIR staan hier niet.');
  if (REDIS_URL && (STORE === 'json' || STORE === 'geheugen')) zeg('Niet geteld: de spiegel in Redis (rtg:db). De app ververst die bij elke start en elke save.');
  return stuk || reden.length ? 1 : 0;
}

(async () => {
  vooraf();
  console.log('\nOpslagsleutel: ' + (kluis.AAN ? 'RTG_ENC_KEY en ' + kluis.OUDE_SLEUTELS + ' oude sleutel(s) in RTG_ENC_RING' : 'geen RTG_ENC_KEY') +
    ' | datamap ' + DATA_DIR + (DATABASE_URL ? ' | PostgreSQL' : '') + '\n');
  if (hersleutel) {
    zeg('Overzetten. De app hoort nu stil te staan op elke server met deze datamap of database.');
    const rest = bestanden.ruimRestanten();
    if (rest) zeg(rest + ' half bestand(en) van een onderbroken ronde opgeruimd.');
    const { tellingen } = await ronde(true);
    zeg(som(tellingen, 'herzegeld') + ' waarde(n) overgezet.');
    if (som(tellingen, 'gemist')) zeg(som(tellingen, 'gemist') + ' waarde(n) veranderden tijdens het overzetten en zijn gelaten zoals ze zijn. Staat de app wel stil?');
    if (som(tellingen, 'wacht')) zeg(som(tellingen, 'wacht') + ' identiteitsbestand(en) zijn niet aangeraakt: ze wachten op een wissing waartoe al besloten is, of hun dossier is niet te lezen (RTG_VAULT_KEY). De app wist ze als ze start; draai dit daarna nog eens.');
    zeg();
  }
  const stand = await ronde(false);
  toon([...stand.tellingen, ...stand.bewijs]);
  process.exitCode = besluit(stand);
  console.log('');
})().catch(e => {
  console.error('\n  ' + (e instanceof Stop ? '' : 'GESTOPT: ') + e.message);
  if (hersleutel && !(e instanceof Stop)) console.error('  Er is niets half gebleven: wat over is, ligt nog onder de sleutel van daarvoor. Draai het opnieuw als de oorzaak weg is.');
  console.error('');
  process.exitCode = e instanceof Stop ? 64 : 1;
});
