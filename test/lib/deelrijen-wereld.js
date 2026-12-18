/* Een echte SQLite-opslag met de synthetische deelrijenregistratie, per
   wereld een verse modulegraaf op een eigen of gedeelde datamap (de opzet van
   test/collectie-snelpad.test.js). Gedeeld door test/deelrijen-sqlite.test.js
   (save, poll, migratie, terugrol) en test/deelrijen-poort.test.js (de
   collectiepoort en de randen), zodat beide dezelfde opslag beproeven.

   laatsteJson, toegepast en het memo zijn privé in server/db/sqlite.js; de
   save en de poll krijgen ze aangereikt, en die ene overdracht kijkt
   laadWereld af. De collectiepoort krijgt dezelfde kaarten. Laadt
   test/helper.js niet en start geen server. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { DELEN } = require('./deelrijen-reeks');

const WORTEL = path.join(__dirname, '..', '..'), SERVER = path.join(WORTEL, 'server') + path.sep;
const bron = p => path.join(WORTEL, 'server', p);

const OMGEVING = ['RTG_STORE', 'RTG_DATA_DIR', 'DATABASE_URL', 'PG_URL', 'RTG_ENC_KEY', 'RTG_SQLITE_VOLLEDIG_MS', 'RTG_ROL'];
// extra: meer registraties naast DELEN, { naam: delen }; kaal: geen enkele (het pad van de hele tekst)
function laadWereld(map, { sleutel = null, rol = '', extra = {}, kaal = false } = {}) {
  const oud = Object.fromEntries(OMGEVING.map(n => [n, process.env[n]]));
  Object.assign(process.env, { RTG_STORE: 'sqlite', RTG_DATA_DIR: map, DATABASE_URL: '', PG_URL: '',
    RTG_ENC_KEY: sleutel || '', RTG_SQLITE_VOLLEDIG_MS: '0', RTG_ROL: rol });
  try {
    for (const id of Object.keys(require.cache)) if (id.startsWith(SERVER)) delete require.cache[id];
    const deelrijen = require(bron('db/deelrijen'));
    for (const [naam, delen] of Object.entries(kaal ? {} : { ...DELEN, ...extra })) deelrijen.registreer(naam, delen);
    const savePad = require.resolve(bron('db/sqlite-save')), pollPad = require.resolve(bron('db/sqlite-poll'));
    const echteSave = require(savePad), echtePoll = require(pollPad);
    let deps = null, poll = null;
    require.cache[savePad].exports = d => { deps = d; return echteSave(d); };
    const pollWikkel = d => (poll = echtePoll(d));
    Object.assign(pollWikkel, echtePoll);
    require.cache[pollPad].exports = pollWikkel;
    const db = require(bron('db'));
    require.cache[savePad].exports = echteSave; require.cache[pollPad].exports = echtePoll;
    // elke geschreven rijenset, en op verzoek een afbreuk tussen rijen en kopregel
    const echtSchrijf = deelrijen.schrijf, w = { geschreven: [], breekAf: false };
    deelrijen.schrijf = (kv, p) => {
      const n = echtSchrijf(kv, p);
      if (w.breekAf) { w.breekAf = false; throw new Error('proef: afgebroken na de rijen'); }
      w.geschreven.push({ sleutel: p.sleutel, n });
      return n;
    };
    const waarschuwingen = [], warn = console.warn;
    console.warn = (...a) => waarschuwingen.push(a.join(' '));
    try { db.load(); } finally { console.warn = warn; }
    return Object.assign(w, { map, db, deps, deelrijen, waarschuwingen, poll: () => poll(),
      kv: () => deps.verbinding(), d: () => db.db.data,
      lezer: require(bron('db/kv-lezer')), kluis: require(bron('kluis')), botsing: require(bron('db/botsing')),
      snelpad: require(bron('db/collectie-snelpad')), teller: require(bron('db/deelrijen-migratie')).teller });
  } finally {
    for (const n of OMGEVING) { if (oud[n] === undefined) delete process.env[n]; else process.env[n] = oud[n]; }
  }
}
const sluit = w => { try { w.kv().close(); } catch (e) { /* al dicht */ } };
function nieuweMap(t, naam = 'rtg-deelrijen-') {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), naam));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  return map;
}

/* Een opslag zoals de vorige software hem achterliet: alleen kv en meta, en
   elke collectie als hele blob. Een ankerrij voorkomt de seedwereld. */
function oudeOpslag(map, rijen, versleutel = t => t) {
  fs.mkdirSync(map, { recursive: true });
  const kv = new DatabaseSync(path.join(map, 'store.db'));
  kv.exec('PRAGMA journal_mode=WAL; CREATE TABLE kv (key TEXT PRIMARY KEY, val TEXT, ver INTEGER NOT NULL DEFAULT 0, ' +
    'deleted INTEGER NOT NULL DEFAULT 0); CREATE INDEX idx_kv_ver ON kv(ver); ' +
    "CREATE TABLE meta (k TEXT PRIMARY KEY, v INTEGER); INSERT INTO meta VALUES('ver',0)");
  let v = 0;
  for (const [k, tekst] of Object.entries({ anker: '{"n":1}', ...rijen }))
    kv.prepare('INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,0)').run(k, versleutel(tekst), ++v);
  kv.prepare("UPDATE meta SET v=? WHERE k='ver'").run(v);
  kv.close();
}

/* Wat er op schijf staat, gelezen zonder de wereld: de vorm (blob of rijen,
   nooit een mengsel), de ruwe kopregel (bij rijen) en de leesbare tekst. */
function opSchijf(w, naam) {
  const kv = new DatabaseSync(path.join(w.map, 'store.db'), { readOnly: true });
  try {
    const rij = kv.prepare('SELECT val, ver, deleted FROM kv WHERE key = ?').get(naam);
    const rijen = kv.prepare('SELECT count(*) AS n FROM kv_deel WHERE sleutel = ?').get(naam).n;
    const merk = kv.prepare('SELECT count(*) AS n FROM kv_deel_merk WHERE sleutel = ?').get(naam).n;
    const vorm = !rij ? 'geen' : rij.deleted ? 'grafsteen' : w.deelrijen.isKop(rij.val) ? 'rijen' : 'blob';
    if (vorm === 'blob') assert.deepEqual([rijen, merk], [0, 0], naam + ': een blob zonder rijen en zonder merk');
    if (vorm === 'rijen') assert.ok(rijen >= 1 && merk === 1, naam + ': een kopregel met skelet en merk');
    return { vorm, ver: rij && rij.ver, rijen, merk, kop: vorm === 'rijen' ? rij.val : null, tekst: w.lezer.leesKvTekst(kv, naam),
      meta: kv.prepare("SELECT v FROM meta WHERE k='ver'").get().v };
  } finally { kv.close(); }
}
const zonderMax = memo => memo && { skelet: memo.skelet, delen: [...memo.delen].map(([d, { rij }]) => [d, [...rij].sort()]).sort() };

module.exports = { WORTEL, laadWereld, sluit, nieuweMap, oudeOpslag, opSchijf, zonderMax };
