/* Snelle self-host-keuring zonder Docker te hoeven starten. Controleert de
   geheimen, placeholders, bestandsrechten en dezelfde productiepoorten als de
   server. Netwerkafhankelijke controles volgen later via npm run golive. */
'use strict';

const fs = require('fs');
const { zonderGeheim } = require('../lib/geenlek');
const { keurBackupsleutels } = require('../lib/backup-hostkeuring');
const path = require('path');
const crypto = require('crypto');
const { leesEnv, leesGeheim } = require('./start');
const { leesSleutelring } = require('../motor-initialisatie');
const config = require('../../server/config');
const tlsBeleid = require('../../server/lib/tls-beleid');

const ROOT = path.join(__dirname, '..', '..');
const envPad = path.resolve(process.env.RTG_ENV_FILE || path.join(ROOT, '.env.productie'));
const pgPad = path.resolve(process.env.RTG_POSTGRES_PASSWORD_FILE || path.join(ROOT, '.rtg-secrets', 'postgres_password'));
const publiek = process.argv.includes('--publiek');
const livePad = path.resolve(process.env.RTG_LIVE_ENV_FILE || path.join(ROOT, 'deploy', 'live.env'));
const fouten = [], waarschuwingen = [];
let live = {};
if (publiek) {
  try { live = { ...leesEnv(fs.readFileSync(livePad, 'utf8')), ...process.env }; }
  catch (e) { fouten.push(livePad + ' ontbreekt of is onleesbaar.'); }
}
const motorSleutelPad = path.resolve(ROOT, process.env.RTG_MOTOR_STATE_KEY_SECRET_FILE ||
  live.RTG_MOTOR_STATE_KEY_SECRET_FILE || '.rtg-secrets/motor_state_key');

function symbolischeComponent(pad) {
  const absoluut = path.resolve(pad);
  const ontleed = path.parse(absoluut);
  const delen = absoluut.slice(ontleed.root.length).split(path.sep).filter(Boolean);
  let huidig = ontleed.root;
  for (let i = 0; i < delen.length; i += 1) {
    huidig = path.join(huidig, delen[i]);
    if (!fs.lstatSync(huidig).isSymbolicLink()) continue;
    /* macOS publiceert deze drie vaste, door het systeem beheerde aliassen
       naar /private. Ze zijn geen door de RTG-operator verwisselbare
       padcomponent en mogen een legitiem volume onder /var niet blokkeren. */
    const macOsSysteemAlias = process.platform === 'darwin' && i === 0 &&
      new Set(['var', 'tmp', 'etc']).has(delen[i]);
    if (!macOsSysteemAlias) return huidig;
  }
  return null;
}

function rechten(pad, geheim) {
  try {
    const mode = fs.statSync(pad).mode & 0o777;
    if (mode & 0o077) fouten.push(pad + ' is te breed leesbaar (' + mode.toString(8) + '); vereist 600.');
    if (!geheim) fouten.push(pad + ' is leeg.');
  } catch (e) { fouten.push(pad + ' ontbreekt.'); }
}

let env = {};
try {
  const tekst = fs.readFileSync(envPad, 'utf8');
  rechten(envPad, tekst.trim());
  if (/VUL-IN/.test(tekst)) fouten.push(envPad + ' bevat nog VUL-IN-plaatsen.');
  env = { ...leesEnv(tekst), NODE_ENV: 'production', REDIS_URL: 'redis://redis:6379' };
} catch (e) { if (!fouten.length) fouten.push(e.message); }

try {
  const pg = leesGeheim(pgPad);
  rechten(pgPad, pg);
  env.DATABASE_URL = 'postgresql://rtg:' + encodeURIComponent(pg) + '@postgres:5432/rtg';
} catch (e) { fouten.push(e.message); }

try {
  leesSleutelring(motorSleutelPad);
} catch (e) { fouten.push(e.message); }
if (env.RTG_MOTOR_STATE_KEY_FILE !== '/run/secrets/rtg-motor-state-key')
  fouten.push('RTG_MOTOR_STATE_KEY_FILE moet in Compose exact /run/secrets/rtg-motor-state-key zijn.');
if (!/^g-[a-f0-9]{32}$/.test(String(env.RTG_MOTOR_EXPECT_GENESIS || '')))
  fouten.push('Initialiseer het geldvolume eenmalig met npm run motor:init; RTG_MOTOR_EXPECT_GENESIS ontbreekt of is ongeldig.');

/* De harde fouten horen erbij: daar breekt de server op af, dus hier ook. Een
   ding gaat eruit, en dat is wat de Node van DEZE HOST niet kan. De server
   draait op de Node van de container en keurt die zelf bij zijn start. Bleef de
   melding een blokkade, dan zette iemand klassiek aan voor een container die
   hybride kan. Met --publiek telt de host wel mee: live.sh meet met deze Node
   het publieke TLS-bewijs. */
const uitslag = config.valideer(env);
const hostNode = tlsBeleid.keur(env).runtimeFout;
fouten.push(...uitslag.hardeFouten.concat(uitslag.fouten).filter(f => f !== hostNode));
waarschuwingen.push(...uitslag.waarschuwingen);
if (hostNode) {
  const kent = tlsBeleid.runtime() + ' op deze host kent geen hybride TLS-groep. ';
  if (publiek) fouten.push(kent + 'live.sh meet daarmee het publieke TLS-bewijs en strandt dan op RTG_TLS_KWANTUM_ONMEETBAAR; werk Node op de host bij.');
  else waarschuwingen.push(kent + 'De container heeft zijn eigen Node en keurt die bij de start.');
}

if (publiek) {
  let appUrl = null;
  try { appUrl = new URL(String(env.APP_URL || '')); }
  catch (e) { fouten.push('APP_URL is geen geldige publieke URL.'); }
  if (appUrl) {
    if (appUrl.protocol !== 'https:') fouten.push('APP_URL moet voor livegang https gebruiken.');
    if (appUrl.username || appUrl.password) fouten.push('APP_URL mag geen inloggegevens bevatten.');
    if (appUrl.port) fouten.push('APP_URL moet de standaard HTTPS-poort 443 gebruiken.');
    if (appUrl.pathname !== '/' || appUrl.search || appUrl.hash)
      fouten.push('APP_URL moet de domeinroot zijn, zonder subpad, query of fragment.');
    if (env.RTG_TLS_DOMAIN !== appUrl.hostname)
      fouten.push('RTG_TLS_DOMAIN moet exact gelijk zijn aan de host uit APP_URL (' + appUrl.hostname + ').');
  }
  if (env.RTG_TLS !== '1' || env.RTG_ACME !== '1')
    fouten.push('Native live-HTTPS vereist RTG_TLS=1 en RTG_ACME=1.');
  if (env.RTG_ACME_STAGING === '1')
    fouten.push('RTG_ACME_STAGING=1 gebruikt geen publiek vertrouwd certificaat en is verboden voor livegang.');
  /* De app start wel op klassiek, maar live.sh meet na de wissel het publieke
     TLS-bewijs. Dat zakt dan, en de uitrol rolt terug. Liever hier dan daar. */
  if (tlsBeleid.keur(env).stand === 'klassiek')
    fouten.push('RTG_TLS_BELEID=klassiek levert geen publiek TLS-bewijs (RTG_TLS_KWANTUM); live.sh zou de uitrol daarop terugdraaien.');
  if (!env.RTG_TLS_EMAIL || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(env.RTG_TLS_EMAIL))
    fouten.push('RTG_TLS_EMAIL ontbreekt of is ongeldig; certificaatmeldingen kunnen dan niet aankomen.');
  if (env.RTG_PROXY_HOPS !== '0')
    fouten.push('Native TLS staat rechtstreeks aan internet; zet RTG_PROXY_HOPS=0 zodat bezoekers geen proxykoppen kunnen laten geloven.');
  /* config.valideer heeft hierboven óf de volledig uitgeschakelde rail óf de
     echte providerbedrading beoordeeld. Deze hostpoort legt geen verouderd
     "eerste livegang zonder geld"-beleid meer over de B2B2C-productiepoort. */
  if (env.RTG_AI_UIT !== '1' && env.RTG_EXTERNE_AI_UIT !== '1')
    fouten.push('De lokale-eerst livegang vereist RTG_AI_UIT=1 of RTG_EXTERNE_AI_UIT=1.');
  /* Geen OFFICE_TOTP_SECRET-eis meer (4 oktober 2026): in productie opent de
     kantoorcode niets (B10) en koppelen vraagt een eigen passkey (B24). */

  if (live.RTG_PUBLISH_HOST !== '0.0.0.0' && live.RTG_PUBLISH_HOST !== '::')
    fouten.push('RTG_PUBLISH_HOST moet publiek binden (0.0.0.0 of ::); nu: ' + (live.RTG_PUBLISH_HOST || 'leeg') + '.');
  if (String(live.RTG_PUBLISH_PORT || '') !== '443' || String(live.RTG_CONTAINER_PORT || '') !== '443')
    fouten.push('De live-poorten moeten RTG_PUBLISH_PORT=443 en RTG_CONTAINER_PORT=443 zijn.');
  const papierenHostDir = String(live.RTG_PAPIEREN_HOST_DIR || '').trim();
  if (!papierenHostDir) fouten.push('RTG_PAPIEREN_HOST_DIR ontbreekt; wijs hem naar de aparte compliance-map uit live:init.');
  else {
    const papierenDir = path.resolve(ROOT, papierenHostDir);
    const papierenPad = path.join(papierenDir, 'papieren.json');
    try {
      /* Dit pad wordt straks als schrijfbare host-bind in de app gehangen.
         `statSync` volgt symlinks en kon daardoor een keurig ogende 0700-map
         goedkeuren terwijl Compose in werkelijkheid een ander (mogelijk veel
         breder) hostpad mountte. Ook een symlink in een oudercomponent telt:
         de geconfigureerde authority boundary moet letterlijk dezelfde map
         zijn als de kernel uiteindelijk opent. Een mountpoint is geen symlink
         en blijft gewoon geldig. */
      const gekoppeldeComponent = symbolischeComponent(papierenDir);
      if (gekoppeldeComponent)
        throw new Error('de compliance-map of een ouderpad is een symbolische koppeling');
      const dirStat = fs.lstatSync(papierenDir);
      if (!dirStat.isDirectory()) fouten.push(papierenDir + ' is geen compliance-map.');
      else {
        fs.accessSync(papierenDir, fs.constants.R_OK | fs.constants.W_OK);
        if (process.platform !== 'win32' && (dirStat.mode & 0o077))
          fouten.push(papierenDir + ' is te breed toegankelijk; vereist 700.');
      }
      const bestandStat = fs.lstatSync(papierenPad);
      if (bestandStat.isSymbolicLink())
        throw new Error('papieren.json is een symbolische koppeling');
      if (!bestandStat.isFile()) fouten.push(papierenPad + ' is geen gewoon bestand.');
      else {
        fs.accessSync(papierenPad, fs.constants.R_OK | fs.constants.W_OK);
        if (process.platform !== 'win32' && (bestandStat.mode & 0o077))
          fouten.push(papierenPad + ' is te breed leesbaar; vereist 600.');
        const inhoud = JSON.parse(fs.readFileSync(papierenPad, 'utf8'));
        if (!inhoud || typeof inhoud !== 'object' || !inhoud.antwoorden || typeof inhoud.antwoorden !== 'object')
          fouten.push(papierenPad + ' heeft geen geldig antwoordenregister.');
      }
    } catch (e) {
      fouten.push('Aparte compliance-opslag ontbreekt, is ongeldig of niet lees/schrijfbaar: ' +
        papierenPad + ' (' + String(e && e.message || e).slice(0, 180) + '). Draai live:init of herstel dit bestand.');
    }
  }
  const backupDir = String(live.RTG_BACKUP_HOST_DIR || '');
  if (!path.isAbsolute(backupDir)) fouten.push('RTG_BACKUP_HOST_DIR moet een absolute map op een afzonderlijke schijf/mount zijn.');
  else {
    try {
      const st = fs.statSync(backupDir);
      if (!st.isDirectory()) fouten.push(backupDir + ' is geen map.');
      else fs.accessSync(backupDir, fs.constants.R_OK | fs.constants.W_OK);
    } catch (e) { fouten.push('Externe back-upmap is niet bestaand en lees/schrijfbaar: ' + backupDir + '.'); }
  }
  const offsiteDir = String(live.RTG_BACKUP_OFFSITE_HOST_DIR || '');
  if (!path.isAbsolute(offsiteDir)) fouten.push('RTG_BACKUP_OFFSITE_HOST_DIR moet een absolute off-site WORM/Object-Lock-map zijn.');
  else if (path.resolve(offsiteDir) === path.resolve(backupDir || '/')) fouten.push('Lokale en off-site back-upmappen mogen niet dezelfde map zijn.');
  else {
    try {
      const st = fs.statSync(offsiteDir);
      if (!st.isDirectory()) fouten.push(offsiteDir + ' is geen map.');
      else fs.accessSync(offsiteDir, fs.constants.R_OK | fs.constants.W_OK);
    } catch (e) { fouten.push('Off-site WORM-back-upmap is niet bestaand en lees/schrijfbaar: ' + offsiteDir + '.'); }
  }
  if (String(live.RTG_BACKUP_OFFSITE_IMMUTABLE || '') !== '1')
    fouten.push('Zet RTG_BACKUP_OFFSITE_IMMUTABLE=1 nadat WORM/Object Lock/retentie buiten RTG werkelijk is afgedwongen.');
  const certPad = path.resolve(String(live.RTG_BACKUP_PUBLIC_CERT_FILE || ''));
  try { new crypto.X509Certificate(fs.readFileSync(certPad)); }
  catch (e) { fouten.push('Publiek back-upcertificaat ontbreekt of is ongeldig: ' + certPad + '.'); }
  const backupsleutels = keurBackupsleutels(live, { root: ROOT, opslag: [backupDir, offsiteDir] });
  fouten.push(...backupsleutels.fouten);
  waarschuwingen.push(...backupsleutels.waarschuwingen);
  if (!env.ERR_WEBHOOK_URL)
    waarschuwingen.push('Geen ERR_WEBHOOK_URL: de externe GitHub-sonde merkt totale uitval, maar interne fouten melden dan alleen op het techniekbord.');
  /* TURN wordt niet nogmaals los als waarschuwing gekeurd. De gedeelde
     productieconfiguratie hierboven blokkeert publieke voice/video wanneer de
     volledige relay-authenticatie ontbreekt; zo kunnen hostpoort en runtime
     nooit een verschillend oordeel geven. */
}

console.log('\n=== RTG ' + (publiek ? 'publieke live-keuring' : 'self-host-keuring') + ' ===\n');
/* DOOR DE ZEEF. Wat deze keuring afdrukt zijn paden, hostnamen en
   bestandsrechten uit de omgeving -- geen geheimen, en de melding is zonder die
   waarden onbruikbaar ("een map ontbreekt" -- welke?). Die blijven dus staan.
   Wat de zeef wel weghaalt is een verbindingsreeks met inloggegevens, een
   e-mailadres en een sleutel, voor het geval een volgende melding er ooit een
   meeneemt. Zie scripts/lib/geenlek.js. */
for (const f of fouten) console.log(' ✗ ' + zonderGeheim(f));
for (const w of waarschuwingen) console.log(' ⚠ ' + zonderGeheim(w));
if (fouten.length) {
  console.log('\nNiet startklaar: ' + fouten.length + ' blokkerende fout(en).');
  process.exit(1);
}
console.log('\n✓ Geheimen en productieconfiguratie zijn startklaar.' +
      (publiek ? ' Native HTTPS en hybride versleutelde en off-site back-ups zijn afgedwongen.' :
    (env.RTG_PRIVATE_BETA === '1' ? ' De app blijft een private, lokale beta.' : ' Draai voor publieke livegang ook npm run golive.')));
