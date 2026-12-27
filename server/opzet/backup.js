/* ============================================================================
   DE DAGELIJKSE BACK-UP.

   Stond in server/server.js. Dit is geen bedrading maar een taak op zichzelf --
   de enige plek waar dit huis besluit WAT er bij een herstart terug moet komen
   -- en dat hoort niet verstopt tussen de opstartregels van een bestand van
   tweehonderd kilobyte.

   Draait bij de start en daarna elke vierentwintig uur; het cluster roept hem
   ook aan direct na een overname (zie de cluster-route in server.js), want een
   server die net het roer heeft gekregen hoort niet een dag te wachten.

   WAT ERIN HOORT staat in ./backup-lijst.js, op EEN plek. Die
   opsomming stond ooit twee keer letterlijk in backupData -- een keer voor de
   lokale kopie en een keer voor RTG_BACKUP_DIR -- en er ontbraken drie dingen
   in de tweede. Die uitleg staat hieronder waar hij hoort.

   Alleen de LEIDER maakt de backup (db.leider): anders trekken drie servers
   tegelijk aan dezelfde bestanden. Dat was db.writable, en dat viel samen zolang
   er precies een schrijvende server was; in spreidingsmodus schrijven ze
   allemaal en is de leider een aparte vlag (server/db/state.js).
   ========================================================================== */
'use strict';

const klok = require('../lib/klok');
const { STORE } = require('../db/opslag');
const archiefregels = require('../archiefregels');
const sqliteSnapshot = require('./backup-sqlite');

// De naam die ../kern/zelfzorg/upgraden.js aan zijn kopie geeft, met de dag erin.
const UPGRADEKOPIE = /^pre-upgrade-v\d+-(\d{4}-\d{2}-\d{2})T.*\.json$/;

module.exports = function maakBackup(deps) {
  const { fs, path, DATA_DIR, db, accounts, checkpointSqlite, checkpointGrootboek } = deps;

  const BACKUP_DIR = path.join(DATA_DIR, 'backups');
  // De lijsten staan in ./backup-lijst.js; server/backupstand.js leest ze ook.
  const { BACKUP_BESTANDEN, BACKUP_MAPPEN, bronVan } = require('./backup-lijst');
  /* In de vloot is elke groep leider, en met PostgreSQL delen ze een datamap. Dan
     zet alleen de groep om die er ook in archiveert (./kernlaag7b.js). */
  const groep = process.env.RTG_DOMAINS;
  const zetOm = STORE !== 'postgres' || !groep || /\boffice\b/.test(groep);

  /* Een map kopieren, plat en zonder verrassingen: alleen gewone bestanden, een
     niveau diep per submap. Het archief is een map met maandbestanden, geen boom
     van symlinks, dus dit is genoeg -- en het weigert netjes wat het niet kent
     in plaats van er iets van te maken. */
  function bronType(bron, type, optioneel = false) {
    let st;
    try { st = fs.lstatSync(bron); }
    catch (e) { if (optioneel && e.code === 'ENOENT') return false; throw e; }
    if (st.isSymbolicLink() || !(type === 'map' ? st.isDirectory() : st.isFile())) {
      throw new Error('back-upbron is geen reguliere ' + type);
    }
    return true;
  }
  function kopieerMap(van, naar, optioneel = false) {
    if (!bronType(van, 'map', optioneel)) return 0;
    const namen = fs.readdirSync(van, { withFileTypes: true });
    fs.mkdirSync(naar, { recursive: true, mode: 0o700 });
    let aantal = 0;
    for (const d of namen) {
      const bron = path.join(van, d.name), doel = path.join(naar, d.name);
      if (d.isDirectory()) aantal += kopieerMap(bron, doel);
      else if (d.isFile()) {
        bronType(bron, 'bestand');
        fs.copyFileSync(bron, doel);
        try { fs.chmodSync(doel, 0o600); } catch (e) {}
        aantal++;
      } else throw new Error('back-upbron bevat een niet-regulier item');
    }
    return aantal;
  }

  /* Een dagmap wordt pas zichtbaar als alles erin staat. Vroeger schreef de
     server rechtstreeks naar backups/2026-08-14; een sidecar of beheerder kon
     die map midden in het kopiëren pakken en hield dan een keurige maar halve
     back-up over. De .complete-marker en de rename maken "bestaat" nu gelijk
     aan "afgerond". */
  function vervangAtomisch(tijdelijk, doel) {
    const oud = doel + '.vorige';
    // Herstel eerst een onderbroken wissel van een vorige procescrash.
    if (!fs.existsSync(doel) && fs.existsSync(oud)) fs.renameSync(oud, doel);
    fs.rmSync(oud, { recursive: true, force: true });
    if (fs.existsSync(doel)) fs.renameSync(doel, oud);
    try {
      fs.renameSync(tijdelijk, doel);
      fs.rmSync(oud, { recursive: true, force: true });
    } catch (e) {
      if (!fs.existsSync(doel) && fs.existsSync(oud)) fs.renameSync(oud, doel);
      throw e;
    }
  }

  async function vulDagmap(dir, day) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    let aantal = 0;
    const sqliteSnapshots = [];
    for (const f of BACKUP_BESTANDEN) {
      if (f.endsWith('.db-wal')) continue; // verwerkt door SQLite, nooit los kopiëren
      const from = bronVan(DATA_DIR, f);
      if (bronType(from, 'bestand', true)) {
        const doel = path.join(dir, f);
        if (f.endsWith('.db')) {
          await sqliteSnapshot(from, doel);
          sqliteSnapshots.push(f);
        } else fs.copyFileSync(from, doel);
        try { fs.chmodSync(doel, 0o600); } catch (e) {}
        aantal++;
      }
    }
    for (const m of BACKUP_MAPPEN) aantal += kopieerMap(path.join(DATA_DIR, m), path.join(dir, m), true);
    if (!aantal) throw new Error('geen enkel databestand gevonden; lege back-up wordt geweigerd');
    fs.writeFileSync(path.join(dir, '.complete'), JSON.stringify({ dag: day, klaar: klok.datum().toISOString(), bestanden: aantal, sqliteSnapshots }) + '\n', { mode: 0o600 });
  }

  function kopieerVoltooideDag(bron, basis, day) {
    fs.mkdirSync(basis, { recursive: true, mode: 0o700 });
    const tijdelijk = path.join(basis, '.' + day + '-' + process.pid + '-' + klok.nu());
    const doel = path.join(basis, day);
    fs.rmSync(tijdelijk, { recursive: true, force: true });
    try {
      kopieerMap(bron, tijdelijk);
      if (!fs.existsSync(path.join(tijdelijk, '.complete')))
        throw new Error('bronback-up heeft geen .complete-marker');
      vervangAtomisch(tijdelijk, doel);
    } catch (e) {
      fs.rmSync(tijdelijk, { recursive: true, force: true });
      throw e;
    }
  }

  let lopend;
  function backupData() {
    if (lopend) return lopend;
    if (!db.leider) return Promise.resolve(false);
    lopend = maakDag().finally(() => { lopend = null; });
    return lopend;
  }
  async function maakDag() {
    try {
      /* Eerst verzegelen wat nog van voor RTG_ENC_KEY leesbaar in archief/ ligt.
         Hier, omdat alleen de leider dit draait en nog voor de eerste kopie: wat
         er leesbaar in gaat, blijft leesbaar in elke set die ervan is gemaakt. */
      if (zetOm) {
        archiefregels.verzegel(path.join(DATA_DIR, 'archief'));
        archiefregels.verzegel(BACKUP_DIR, UPGRADEKOPIE);
      }
      // Checkpoint blijft onderhoud, maar is geen voorwaarde voor een correcte
      // kopie. Ook met een oude WAL-lezer maakt SQLite een consistente snapshot.
      try { accounts.checkpoint(); } catch (e) {}
      try { checkpointSqlite(); } catch (e) {}
      // en het transactiegrootboek, dat een EIGEN sqlite-bestand met eigen WAL is
      try { checkpointGrootboek(); } catch (e) {}

      const day = klok.datum().toISOString().slice(0, 10);
      fs.mkdirSync(BACKUP_DIR, { recursive: true, mode: 0o700 });
      const tijdelijk = path.join(BACKUP_DIR, '.' + day + '-' + process.pid + '-' + klok.nu());
      const dir = path.join(BACKUP_DIR, day);
      fs.rmSync(tijdelijk, { recursive: true, force: true });
      try {
        await vulDagmap(tijdelijk, day);
        if (!db.leider) throw new Error('leiderschap verloren tijdens de back-up');
        vervangAtomisch(tijdelijk, dir);
      } catch (e) {
        fs.rmSync(tijdelijk, { recursive: true, force: true });
        throw e;
      }
      /* Hooguit 14 dagen bewaren -- en dan ook echt alleen DAGEN.

         Hier stond `fs.readdirSync(BACKUP_DIR).sort()` over ALLES wat er lag.
         Ligt er iets anders in die map (een los bestand, een handmatige kopie,
         een .DS_Store), dan telde dat mee als "dag". Erger: zulke namen sorteren
         NA de datummappen, dus `slice(0, lengte - 14)` sneed er precies de
         oudste ECHTE backups af terwijl de rommel bleef staan. Hoe meer troep,
         hoe minder backups -- en niets zei dat.

         Een datummap herkennen we aan zijn vorm, en we kijken of het een map is.
         Wat daar niet aan voldoet telt niet mee en wordt ook niet weggegooid:
         het is niet van ons. */
      const isDag = (n) => /^\d{4}-\d{2}-\d{2}$/.test(n);
      const days = fs.readdirSync(BACKUP_DIR)
        .filter(n => isDag(n) && (() => { try { return fs.statSync(path.join(BACKUP_DIR, n)).isDirectory(); } catch (e) { return false; } })())
        .sort();
      for (const d of days.slice(0, Math.max(0, days.length - 14)))
        fs.rmSync(path.join(BACKUP_DIR, d), { recursive: true, force: true });
      /* De kopie van voor een upgrade is ook van ons maar geen dag, en bleef dus
         altijd liggen. Hij gaat weg zodra er geen dagback-up van die dag meer is. */
      if (days.length >= 14) for (const n of fs.readdirSync(BACKUP_DIR)) {
        const kopie = UPGRADEKOPIE.exec(n);
        if (kopie && kopie[1] < days[days.length - 14]) fs.rmSync(path.join(BACKUP_DIR, n), { force: true });
      }
      // extra kopie naar een tweede schijf/mount (RTG_BACKUP_DIR), zodat een
      // backup ook een crash van de app-schijf overleeft.
      if (process.env.RTG_BACKUP_DIR) {
        const offBasis = path.resolve(process.env.RTG_BACKUP_DIR);
        if (offBasis === path.resolve(BACKUP_DIR))
          throw new Error('RTG_BACKUP_DIR wijst naar de lokale backupmap; een tweede kopie moet elders staan');
        kopieerVoltooideDag(dir, offBasis, day);
      }
      return true;
    } catch (e) { console.warn('[backup] mislukt:', e.message); return false; }
  }

  return { backupData, BACKUP_DIR, BACKUP_BESTANDEN, BACKUP_MAPPEN };
};
