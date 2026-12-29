/* SQLite/WAL: collecties hebben versies; de poll leest externe wijzigingen.
   Schrijvers delen dezelfde transactionele store.db. De auditjournalen
   hebben eigen rijen; db.data blijft de leesprojectie van dezelfde opslag.
   Een verwijderde collectie wordt een tombstone (kolom `deleted`), zodat een
   tweede instance haar niet uit een verouderde werkkopie laat herrijzen. */
const kluis = require('../kluis');
const state = require('./state');
const { merge3 } = require('./merge');
const { DATA_DIR, STORE, besloten, beslotenMap } = require('./opslag');
const bron = require('./sqlite-bron');
// De goedkope veranderingsdetectie op GROTE collecties; daar staat ook waarom
// hij veilig is en waarom geld er nooit door gaat.
const voorcheck = require('./voorcheck');
const mutaties = require('./mutatietracker');
const barriere = require('./sqlite-barriere');
const { snapshot, externeCollecties } = require('./sqlite-poll');
const db = state.db;
let auditMotorWaarde, auditPoort, auditContext;
function auditMotor() {
  sqliteInit();
  if (!auditMotorWaarde) {
    auditMotorWaarde = require('./audit-sqlite')({ db, kv: kvdb,
      decode: uitStore, encode: naarStore, bump: () => statements().bump.run() });
    if (auditContext) auditMotorWaarde.context(auditContext);
    // Bestaande domeinpoorten overleven een geslaagde herlaad. Iedere aanroep
    // gaat echter naar de huidige verbinding, nooit naar een afgewezen oude.
    if (!auditPoort) {
      auditPoort = {};
      for (const naam of Object.keys(auditMotorWaarde)) auditPoort[naam] = (...args) => {
        auditMotor(); // bronweigering geldt ook voor eerder uitgereikte poorten
        if (naam === 'context') auditContext = args[0];
        return auditMotorWaarde[naam](...args);
      };
    }
  }
  return auditPoort;
}

let kvdb = null;
const toegepast = new Map();   // collectie -> versienummer dat dit proces al toegepast heeft
const laatsteJson = new Map(); // collectie -> laatst weggeschreven JSON (om ongewijzigde over te slaan)

// Alleen op schijf is de JSON versleuteld; laatsteJson blijft leesbaar.
const uitStore = v => kluis.ontsleutel(v);       // ruwe kolomwaarde -> leesbare JSON
const naarStore = j => kluis.versleutel(j);      // leesbare JSON -> op te slaan waarde

let bronFout = null;
function sluitBron() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  saveSqlite.stopVangrail();
  for (const k of new Set([...toegepast.keys(), ...laatsteJson.keys(), ...Object.keys(db.data || {})]))
    voorcheck.vergeet(k);
  try { if (kvdb) kvdb.close(); }
  finally {
    kvdb = null; stmt = null; auditMotorWaarde = null;
    toegepast.clear(); laatsteJson.clear();
  }
}
function weigerBron(e) {
  bronFout = bron.fout(e);
  try { sluitBron(); } catch (sluitFout) { /* de bronweigering blijft leidend */ }
  db.data = null; // geen oude werkkopie bewaren als een nieuwe load is geweigerd
  return bronFout;
}
function leesBinnen() {
  const rows = kvdb.prepare('SELECT key, val, ver, deleted FROM kv').all();
  const audit = auditMotor().snapshots(), data = {}, json = new Map();
  for (const r of rows) {
    if (![0, 1].includes(r.deleted) || !Number.isSafeInteger(r.ver) || r.ver < 0)
      throw new Error('Ongeldige KV-versie of wismetadata.');
    if (r.deleted) continue;
    const j = uitStore(r.val); data[r.key] = JSON.parse(j); json.set(r.key, j);
  }
  return { rows, audit, data, json };
}
function sqliteInit() {
  if (bronFout) throw bronFout;
  if (kvdb) return;
  try {
    const geopend = bron.open(); kvdb = geopend.kv;
    const beeld = bron.initialiseer(kvdb, geopend.vers, leesBinnen);
    // Pas na de bronlezing: deze instellingen mogen geen afgewezen bron
    // in WAL/schema omzetten. Er is nog steeds één KV-verbinding.
    beslotenMap(DATA_DIR); besloten(bron.bestand);
    require('../lib/sqlite-gelijktijdigheid')(kvdb);
    // Wat gewist wordt (een stem na het sluiten, een vergeten lid) blijft anders in
    // vrijgekomen pagina's leesbaar. Gemeten op 8 MB per save: geen verschil in tijd.
    kvdb.exec('PRAGMA secure_delete=ON');
    kvdb.exec('PRAGMA journal_size_limit=' + Number(process.env.RTG_SQLITE_WAL_MAX || 8 * 1024 * 1024));
    kvdb.exec('PRAGMA cache_size=-16384');
    return beeld;
  } catch (e) { throw weigerBron(e); }
}
function loadSqlite(initialiseer) {
  try {
    sluitBron(); db.data = null; bronFout = null;
    let beeld;
    if (bron.onderzoek().vers) {
      // De lage laadfunctie maakt op een verse plek nog geen leeg schema.
      // Alleen de normale load bezit seed/save; die moet echt herleesbaar zijn.
      if (!initialiseer) return null;
      const seed = initialiseer();
      if (!kvdb) throw new Error('De seed heeft geen SQLite-commit opgeleverd.');
      beeld = snapshot(kvdb, leesBinnen);
      bron.bevestigSeed(seed, beeld.data);
    } else beeld = sqliteInit();
    const data = auditMotor().laad(beeld.data, beeld.audit);
    for (const r of beeld.rows) toegepast.set(r.key, r.ver);
    for (const [k, j] of beeld.json) laatsteJson.set(k, j);
    return data;
  } catch (e) { throw weigerBron(e); }
}
// Bereid de vaste statements eenmaal per verbinding voor.
let stmt = null;
function statements() {
  if (stmt) return stmt;
  stmt = {
    barriere: kvdb.prepare(barriere.SQL),
    bump: kvdb.prepare("UPDATE meta SET v = v + 1 WHERE k = 'ver'"),
    huidig: kvdb.prepare("SELECT v FROM meta WHERE k = 'ver'"),
    versie: kvdb.prepare('SELECT ver, deleted FROM kv WHERE key = ?'),
    lees: kvdb.prepare('SELECT val, ver, deleted FROM kv WHERE key = ?'),
    versies: kvdb.prepare('SELECT key, ver FROM kv'),
    up: kvdb.prepare('INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,0) ON CONFLICT(key) DO UPDATE SET val=excluded.val, ver=excluded.ver, deleted=0'),
    weg: kvdb.prepare('INSERT INTO kv(key,val,ver,deleted) VALUES(?,NULL,?,1) ON CONFLICT(key) DO UPDATE SET val=NULL, ver=excluded.ver, deleted=1')
  };
  return stmt;
}
// Metadata uit dezelfde KV-verbinding: een ontbrekende werkkopie bewijst geen
// ontbrekende grafsteen. De ledger mag hiervoor geen tweede store.db openen.
function leesCollectieMeta(naam) {
  sqliteInit();
  const rij = statements().versie.get(naam);
  if (!rij) return { aanwezig: false, gewist: false, versie: null };
  if (rij.deleted !== 0 && rij.deleted !== 1) throw new Error('Ongeldige KV-wismetadata.');
  return { aanwezig: true, gewist: rij.deleted === 1, versie: String(rij.ver) };
}
// Vaste volgorde: bestaande KV-verbinding, daarna de bestaande ledgerverbinding.
// De callback leest pas onder beide sloten en mag geen Promise teruggeven.
function metBoekingenBron(leesLedger) {
  if (bronFout) throw bronFout;
  if (!kvdb) throw new Error('Geen toegelaten SQLite-bron voor boekingencontrole.');
  const verbinding = kvdb, lees = statements().lees;
  verbinding.exec('BEGIN IMMEDIATE');
  try {
    const uit = leesLedger(() => {
      const rij = lees.get('boekingen');
      return rij ? { ...rij, val: rij.deleted ? rij.val : uitStore(rij.val) } : null;
    });
    if (uit && typeof uit.then === 'function') throw new Error('Boekingenbroncontrole moet synchroon blijven.');
    if (kvdb !== verbinding || bronFout) throw new Error('SQLite-bron veranderde tijdens boekingencontrole.');
    return uit;
  } finally { verbinding.exec('ROLLBACK'); }
}
// Plan, transactie en publicatie na de commit: ./sqlite-save.js.
const saveSqlite = require('./sqlite-save')({ db, verbinding: () => { sqliteInit(); return kvdb; },
  statements, auditMotor, mutaties, voorcheck, merge3, uitStore, naarStore, laatsteJson, toegepast,
  bevestigNoop: () => barriere.bevestigDuurzameBarriere(kvdb, statements().barriere) });

// Haal de collecties op die een ANDER proces sinds onze laatste versie schreef,
// en zet ze in db.data. Zo blijven losse domeinprocessen bij elkaar in de pas.
const pollSqlite = require('./sqlite-poll')({
  lees: () => kvdb && externeCollecties(kvdb, statements(), toegepast, auditMotor().snapshots),
  publiceerAudit: lijst => auditMotor().publiceerSnapshots(lijst),
  toegepast, laatsteJson, db, uitStore, merge3, voorcheck, mutaties, externCb: state.getExternCb });
let pollTimer = null;
// Start de kruisproces-synchronisatie (alleen bij de SQLite-opslag).
function startSqliteSync() {
  if (STORE !== 'sqlite' || pollTimer) return;
  sqliteInit();
  pollTimer = setInterval(() => pollSqlite(), Number(process.env.RTG_POLL_MS || 750));
  if (pollTimer.unref) pollTimer.unref();
}

/* Alleen de duurzame schrijver heeft al geflusht. Backup en afsluiten houden
   hun eigen volledige flush; de WAL-grens staat naast de transactielaag. Bij
   afsluiten vervalt de geplande vangrail: de laatste save is zelf volledig. */
const wal = require('./sqlite-checkpoint')({ verbinding: () => kvdb, saveSqlite });
const { checkpointSqlite, vouwWalSqlite, veegSqlite } = wal;
function afrondSqlite() { saveSqlite.stopVangrail(); wal.afrondSqlite(); }

const persistentieStandSqlite = require('./sqlite-persistentie')({
  init: sqliteInit,
  huidig: () => statements().huidig.get()
});

const bewerkCollectieSqlite = require('./collectie-sqlite')({
  db, verbinding: () => { sqliteInit(); return kvdb; }, statements, uitStore, naarStore,
  laatsteJson, toegepast, voorcheck, mutaties,
  bevestigWal: () => barriere.bevestigDuurzameBarriere(kvdb, statements().barriere)
});
const economischeBoekingSqlite = require('./economische-boeking-sqlite')({ db,
  verbinding: () => { sqliteInit(); return kvdb; }, statements, merge3, uitStore, naarStore, laatsteJson, toegepast, voorcheck });

module.exports = { loadSqlite, saveSqlite, auditMotor, bewerkCollectieSqlite, economischeBoekingSqlite, pollSqlite, startSqliteSync, afrondSqlite, checkpointSqlite, vouwWalSqlite, veegSqlite,
  leesCollectieMeta, metBoekingenBron, persistentieStandSqlite, planVangrail: () => saveSqlite.planVangrail() };
