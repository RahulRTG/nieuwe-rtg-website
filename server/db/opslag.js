/* Opslag, deel "bestandslaag": de paden en de opslagkeuze, de rechten op de
   datamap/bestanden, het atomisch-en-duurzaam wegschrijven (fsync) en het lezen/
   schrijven van de volledige lokale snapshot (db.json). Gedeeld door de index-
   orchestratie en de Postgres-write-behind. */
const fs = require('fs');
const path = require('path');
const kluis = require('../kluis'); // versleuteling-at-rest (met RTG_ENC_KEY)
const state = require('./state');

// De datamap is instelbaar met RTG_DATA_DIR (handig voor tests en om data en
// sleutels op productie los van de app-schijf te zetten). Standaard server/data.
const DATA_DIR = process.env.RTG_DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DATABASE_URL = process.env.DATABASE_URL || process.env.PG_URL || null;
const REDIS_URL = process.env.REDIS_URL;
/* De opslagkeuze: Postgres zodra er een DATABASE_URL is; anders houdt een
   bestaande installatie zijn db.json (niets verandert onder je voeten), en
   krijgt een VERSE installatie de SQLite-motor. RTG_STORE blijft altijd de baas.
   De regel zelf staat in ./keuze, want de configuratiekeuring moet hem ook
   kunnen stellen -- en die had er een eigen, net andere benadering van. */
const { kiesStore, heeftGrootboek } = require('./keuze');
const STORE = kiesStore(process.env, fs.existsSync(DB_FILE));

// Voor brontoelating is alleen ENOENT afwezigheid; lees-/padfouten blijven fouten.
function bestandsstand(bestand) {
  try { return fs.lstatSync(bestand); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}

// Privacy op schijf: de datamap en de databestanden bevatten chats, sessies en
// (tijdelijk) snaps. Alleen de eigenaar mag ze lezen (map 0700, bestanden 0600).
function besloten(f) { try { fs.chmodSync(f, 0o600); } catch (e) {} }
function beslotenMap(d) { try { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); fs.chmodSync(d, 0o700); } catch (e) { try { fs.mkdirSync(d, { recursive: true }); } catch (x) {} } }

/* Alle bytes, niet een deel ervan: een geslaagde write kan minder schrijven dan
   gevraagd. */
function schrijfAlles(fd, bytes) {
  let offset = 0;
  while (offset < bytes.length) {
    const n = fs.writeSync(fd, bytes, offset, bytes.length - offset, null);
    if (!Number.isInteger(n) || n <= 0 || n > bytes.length - offset)
      throw new Error('De snapshotwrite heeft niet alle bytes vastgelegd.');
    offset += n;
  }
}

/* Atomisch én duurzaam wegschrijven. Naast hernoemen (atomisch: het oude
   bestand blijft heel bij een crash midden in de save) forceren we de bytes met
   fsync naar schijf, en daarna de map, zodat de hernoeming zelf een
   stroomstoring overleeft. Zonder die fsync kan de directory de nieuwe naam al
   hebben terwijl de data nog in de buffer stond: dat geeft een leeg of half
   bestand na een stroomuitval.

   Wie een bestaand bestand omzet (../archiefregels.js, en het hersleutelen in
   scripts/lib/opslagsleutel-bestanden.js) is niet de enige schrijver. Die geeft een
   eigen opties.tijdelijk mee en stelt de laatste vraag voor het hernoemen zelf:
   opties.voorWissel gooit als het niet mag, opties.mits antwoordt nee en dan komt er
   false terug. In beide gevallen blijft het oude bestand staan. */
function schrijfDuurzaam(doel, data, mode, opties) {
  const vereist = opties?.vereist === true;
  // fs.writeSync accepteert ArrayBufferViews, niet alleen Buffer. Gebruik
  // byteLength/byteOffset: .length telt bij Uint16Array elementen en ontbreekt
  // bij DataView. Ongeldige invoer faalt vóór het tijdelijke bestand opent.
  if (typeof data !== 'string' && !ArrayBuffer.isView(data))
    throw new TypeError('Een snapshot vereist tekst of een ArrayBufferView.');
  const bytes = typeof data === 'string' ? Buffer.from(data)
    : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const tmp = opties?.tijdelijk || doel + '.tmp';
  const fd = fs.openSync(tmp, 'w', mode || 0o600);
  try {
    // Pas na de volledige buffer mag de nieuwe snapshot de oude naam overnemen.
    schrijfAlles(fd, bytes);
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
  try { fs.chmodSync(tmp, mode || 0o600); } catch (e) {}
  opties?.voorWissel?.();
  if (opties?.mits && !opties.mits()) { fs.unlinkSync(tmp); return false; }
  fs.renameSync(tmp, doel);
  // Een best-effort cache blijft bruikbaar op platforms zonder directory-fsync.
  // Een vereiste snapshot mag dat ontbrekende bewijs niet als succes melden.
  // Na rename is de nieuwe inhoud mogelijk al zichtbaar: een fout hier bewijst
  // nadrukkelijk GEEN rollback naar het vorige bestand.
  try { const dfd = fs.openSync(path.dirname(doel), 'r'); try { fs.fsyncSync(dfd); } finally { fs.closeSync(dfd); } }
  catch (e) {
    if (vereist) throw Object.assign(new Error('Snapshot zichtbaar maar directorybevestiging ontbreekt: ' + e.message),
      { cause: e, code: 'SNAPSHOT_ONBEVESTIGD', snapshotZichtbaar: true });
  }
  return true;
}

// Zoek de nieuwste bruikbare dagbackup (server maakt die in DATA_DIR/backups).
function laadUitBackup() {
  try {
    const bdir = path.join(DATA_DIR, 'backups');
    if (!fs.existsSync(bdir)) return null;
    for (const d of fs.readdirSync(bdir).sort().reverse()) {
      const f = path.join(bdir, d, 'db.json');
      if (fs.existsSync(f)) {
        try { const data = JSON.parse(kluis.ontsleutel(fs.readFileSync(f, 'utf8'))); console.warn('[db] hersteld uit dagbackup:', f); return data; }
        catch (e) { console.warn('[db] backup onbruikbaar (' + f + '):', e.message); }
      }
    }
  } catch (e) { console.warn('[db] backupmap onleesbaar:', e.message); }
  return null;
}

/* `streng` is voor wie de uitkomst meteen als DE gegevens wegschrijft: de overstap
   van db.json naar SQLite, naar de geheugenopslag of naar een lege PostgreSQL. Past
   de sleutel niet, dan is het bestand heel en mist er een sleutel; terugvallen zou
   dan een oudere kopie of verse gegevens tot de nieuwe waarheid maken. Zonder
   `streng` is de snapshot alleen een warme cache naast PostgreSQL. */
function leesLokaleSnapshot({ streng = false } = {}) {
  try {
    if (!fs.existsSync(DB_FILE)) return null;
    return JSON.parse(kluis.ontsleutel(fs.readFileSync(DB_FILE, 'utf8')));
  } catch (e) {
    if (streng && e.code === kluis.SLEUTELFOUT) throw e;
    // Een corrupte of onleesbare snapshot mag niet geruisloos verdwijnen: dan
    // valt de app stil terug op een backup (of leeg) zonder dat iemand het merkt.
    console.warn('[db] snapshot onleesbaar (' + DB_FILE + '):', e.message, '- val terug op backup');
    return laadUitBackup();
  }
}

// De volledige lokale snapshot (in Postgres-modus enkel een warme-start-cache).
function schrijfLokaleSnapshot() {
  beslotenMap(DATA_DIR);
  const uit = kluis.AAN ? kluis.versleutel(JSON.stringify(state.db.data)) : JSON.stringify(state.db.data, null, 2);
  schrijfDuurzaam(DB_FILE, uit, 0o600);
  besloten(DB_FILE);
}
function schrijfLokaleSnapshotStil() { try { schrijfLokaleSnapshot(); } catch (e) {} }

module.exports = {
  DATA_DIR, DB_FILE, DATABASE_URL, REDIS_URL, STORE, kiesStore, heeftGrootboek,
  besloten, beslotenMap, bestandsstand, schrijfAlles, schrijfDuurzaam, laadUitBackup, leesLokaleSnapshot,
  schrijfLokaleSnapshot, schrijfLokaleSnapshotStil
};
