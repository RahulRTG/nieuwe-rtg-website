/* ============================================================================
   Echte accounts op een echte database (SQLite), met pseudonimisering.

   Beveiliging rond de codenaam:
   - In de operationele users-tabel staat GEEN echte naam of e-mail in leesbare
     vorm. Alleen de codenaam, tier en inloggegevens. Reserveringen, betalingen
     en De Salon draaien op de codenaam.
   - De echte naam en e-mail liggen versleuteld (AES-256-GCM) in een aparte
     "kluis"-kolom, met een sleutel die los van de database staat (vault.key,
     in productie een secrets manager). Een datalek van de database toont dan
     alleen codenamen, geen identiteiten.
   - Inloggen op e-mail kan zonder de e-mail leesbaar op te slaan: we bewaren een
     HMAC-hash van de e-mail en zoeken daarop.

   Wachtwoorden: scrypt + salt, tijd-veilig vergeleken. Sessietokens: staatloos
   ondertekend (HMAC). Geen externe libraries; alles zit in Node.

   Deze module is opgesplitst: ./kluis (crypto/pseudonimisering), ./mirror (de
   PostgreSQL-spiegel), ./users (ledenaccounts + tokens), ./staff (leverancier-
   personeel). Hier het openen van de database, het schema en de migraties, het
   laden van de sleutels, en het samenstellen van de publieke API. De gedeelde,
   levende staat (db + sleutels) loopt via ./state.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const S = require('./state');
const migraties = require('../migraties');
const kluis = require('./kluis');
const mirror = require('./mirror');
const users = require('./users');
const registratie = require('./registratie');
const staff = require('./staff');
const staffSessie = require('./staff-sessie');
const actiebewijs = require('./actiebewijs');
const sleutelbestand = require('../lib/sleutelbestand');

// Zelfde datamap als db.js: instelbaar met RTG_DATA_DIR (tests + productie).
const DATA_DIR = process.env.RTG_DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'rtg.db');
const SECRET_FILE = path.join(DATA_DIR, 'secret.key');   // ondertekent sessietokens
const VAULT_FILE = path.join(DATA_DIR, 'vault.key');     // versleutelt de identiteitskluis
const RING_FILE = path.join(DATA_DIR, 'vault.ring');     // extra kluissleutels na een rotatie

/* Sleutels laden. Bij meerdere instances MOETEN de identiteitskluis (VAULT) en
   de token-ondertekening (SECRET) op elke instance gelijk zijn, anders kan de ene
   instance de gegevens van de andere niet ontsleutelen en klopt de e-mail-hash
   voor het inloggen niet. Daarom eerst uit de omgeving (gedeeld secret manager),
   en pas als terugval een lokaal bestand -- gelezen of als EERSTE gepubliceerd
   (server/lib/sleutelbestand.js). Hier stond existsSync + writeFileSync, en dat
   liet een tweede proces een lege vault.key lezen: `Invalid key length`. */

/* De keyring voor de VERSLEUTELING laden: extra sleutels die bij een rotatie zijn
   bijgezet, nieuwste eerst. De oorspronkelijke VAULT-sleutel komt er altijd achter
   -- die blijft nodig om blobs van voor de rotatie te lezen, en hij is bovendien
   de gepinde sleutel van de zoek-hashes (zie ./state).

   Zonder rotatie bestaat het ringbestand niet en is de ring simpelweg [VAULT]:
   dan verandert er niets ten opzichte van een installatie zonder rotatie. Bij
   meerdere instances moet de ring, net als VAULT zelf, op elke instance gelijk
   zijn; vandaar ook hier eerst de omgeving (RTG_VAULT_RING, komma-gescheiden hex,
   nieuwste eerst) en pas dan het bestand. */
function loadRing(file, vault) {
  const uit = [];
  const zieHex = (s) => { const t = String(s).trim(); if (/^[0-9a-fA-F]{64}$/.test(t)) uit.push(Buffer.from(t, 'hex')); };
  const env = process.env.RTG_VAULT_RING || '';
  if (env) env.split(',').forEach(zieHex);
  else if (fs.existsSync(file)) { try { fs.readFileSync(file, 'utf8').split('\n').forEach(zieHex); } catch (e) {} }
  // de oorspronkelijke sleutel sluit de rij; nooit dubbel
  if (!uit.some(k => k.equals(vault))) uit.push(vault);
  return uit;
}

/* De gelijktijdigheidsstand van een verbinding. Staat apart zodat de VOLGORDE
   beproefbaar is (test/pragmavolgorde.test.js) in plaats van alleen bedoeld. */
function zetGelijktijdigheid(db) {
  require('../lib/sqlite-gelijktijdigheid')(db);
  /* Een overschreven of gewiste waarde hoort niet in de vrije ruimte van het bestand
     te blijven staan. Dit haalt het meeste weg; de rest: ./onderhoud.js, ruimOp. */
  db.exec('PRAGMA secure_delete=ON');

  /* Het schema komt uit server/migraties: genummerde stappen die precies een
     keer draaien, met een grootboek erbij en een weigering om te starten op een
     database die nieuwer is dan deze code. Hiervoor stond de DDL hier, als een
     rij CREATE TABLE IF NOT EXISTS en ALTER TABLE in een try/catch -- dat werkt
     wel, maar je kunt zo'n database nooit vragen waar hij staat. Zie de kop van
     server/migraties/index.js voor waarom dat bij een storing het eerste is wat
     je wilt weten. */
  migraties.draai(db);

  S.SECRET = sleutelbestand.uitOmgevingOfBestand(SECRET_FILE, 'RTG_SECRET_KEY');
  S.VAULT = sleutelbestand.uitOmgevingOfBestand(VAULT_FILE, 'RTG_VAULT_KEY');
  S.RING = loadRing(RING_FILE, S.VAULT);
}

function init() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_FILE);
  S.db = db;
  S.DB_FILE = DB_FILE;
  zetGelijktijdigheid(db);
}

/* De WAL van rtg.db leegdrukken in het hoofdbestand.

   De identiteitskluis draait in WAL-modus: verse accounts staan in rtg.db-wal
   en pas een checkpoint schuift ze naar rtg.db. Een backup die alleen rtg.db
   kopieert, kopieert daardoor een bestand zonder de recentste leden -- bij een
   verse installatie zelfs een leeg bestand van 4 KB. De backup roept dit dus
   aan voordat hij kopieert. Faalt het (een ander proces leest nog), dan vangt
   de meegekopieerde -wal dat op. */
function checkpoint() {
  if (!S.db) return false;
  try { S.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); return true; }
  catch (e) { return false; }
}

/* De keyring duurzaam wegschrijven: nieuwste sleutel eerst, hex per regel, rechten
   600. Eerst een temp-bestand met fsync en dan een rename, zodat de ring nooit half
   op schijf staat -- de rotatie leunt erop dat dit KLAAR is voordat er ook maar een
   rij is hersleuteld (zie ./onderhoud roteer). Woont hier omdat dit deel de paden
   kent. */
function schrijfKluisRing(ring) {
  const tekst = ring.map(k => Buffer.from(k).toString('hex')).join('\n') + '\n';
  const tmp = RING_FILE + '.tmp';
  const fd = fs.openSync(tmp, 'w', 0o600);
  try { fs.writeFileSync(fd, tekst); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, RING_FILE);
  try { fs.chmodSync(RING_FILE, 0o600); } catch (e) {}
}

const api = {
  init, zetGelijktijdigheid, checkpoint, schrijfKluisRing, RING_FILE,
  startPostgres: mirror.startPostgres, postgresKlaar: mirror.postgresKlaar,
  onExternalChange: mirror.onExternalChange, flushBijAfsluiten: mirror.flushBijAfsluiten,
  /* Een accountmutatie buiten een HTTP-verzoek (timers, de AVG-veger): in
     productie een eigen PostgreSQL-transactie, zie ./achtergrond.js. */
  achtergrondWerk: (fn) => require('./achtergrond').buitenVerzoek(fn),
  verifyPassword: kluis.verifyPassword,
  moetVernieuwen: kluis.moetVernieuwen,
  /* Een afgeleide sleutel voor een ander doel; de ruwe sessiesleutel verlaat de
     kluis nooit. Zie ./kluis.js voor waarom dat geen netheid maar scheiding is. */
  sleutelVoor: kluis.sleutelVoor,
  /* Een merkteken onder zo'n doelsleutel: dezelfde tekst geeft hetzelfde teken,
     en zonder de sleutel is het niet na te rekenen. Zonder sleutel null. */
  merkVoor: (doel, tekst) => kluis.signMet(kluis.sleutelVoor(doel), tekst),
  // scrypt op de kosten van een wachtwoord, voor de sleutelwoorden (./wachtwoord.js)
  geheimkosten: require('./wachtwoord').geheimkosten,
  /* Routes bewaren nooit een rauw eenmalig bewijs in een dossier. Ook deze
     afdruk/vergelijking loopt via de accountsgevel, zodat geen route het
     binnenwerk van de identiteitskluis rechtstreeks hoeft te importeren. */
  hashActiebewijs: actiebewijs.hash,
  kloptActiebewijs: actiebewijs.klopt,
  /* Of RTG_REGISTRATIE_DICHT aan staat (./registratie.js); de registratieroute
     weigert daarop al voor ze iets keurt. */
  registratieDicht: () => registratie.dicht(),
  registratieUitleg: registratie.UITLEG,
  registratieWeigering: (zekeringEruit) => registratie.weigering(zekeringEruit),
  registratieStand: () => registratie.stand(),
  ...users,
  ...staff,
  /* De grendel op nieuwe accounts staat in de GEVEL en niet in ./users.js: alle
     drie de wegen (registreren, de eerste SSO-aanmelding, SCIM) komen hier
     langs, en hij gooit voor schrijfUser iets raakt. */
  createUser: async (g) => { registratie.eisOpen(); return users.createUser(g); },
  createUserSync: (g) => { registratie.eisOpen(); return users.createUserSync(g); }
};

/* De sessiecontrole hoort bij de identiteitskluis. Aanroepers gaan via deze
   gevel; routes en kernmodules hoeven niet naar de interne accounts-map te
   reiken. De wrappers binden de levende account-API aan hetzelfde oordeel. */
api.staffAccountBinding = (lidOfId, uitgegevenOp) =>
  staffSessie.accountBinding(api, lidOfId, uitgegevenOp);
api.controleerStaffSessie = sess => staffSessie.controleer(api, sess);
api.plekWerkt = (staffId, zaak) => staffSessie.plekWerkt(api, staffId, zaak);
api.registreerStaffSessie = (sessieregister, sess, lidKey, bron) =>
  staffSessie.registreer(sessieregister, sess, lidKey, bron);

/* Gekeurd (A3), en dezelfde gekeurde persoon? Alleen ja/nee en 'ander',
   'zelfde' of 'onbekend' -- de kluis geeft hier geen rij, hash of document af. */
Object.assign(api, require('./zelfdemens')({ getUserById: users.getUserById,
  getMemberState: users.getMemberState }));

module.exports = api;
