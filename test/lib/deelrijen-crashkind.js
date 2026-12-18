/* Kindproces voor de killproeven van de deelrijen (test/deelrijen-sqlite.test.js).
   Het opent de opslag in RTG_DATA_DIR met de synthetische
   registratie, doet wat het punt vraagt en stopt zichzelf met SIGKILL op dat
   punt:

     migratie-voor  op de COMMIT van de opstartmigratie, ervoor;
     migratie-na    direct na die COMMIT;
     save-tussen    in een save, na de ledenrijen en voor de kopregel;
     save-na        na de COMMIT van een save, voor memo en laatsteJson;
     poll           midden in de poll van een tweede proces: eerst schrijft een
                    kleinkind (punt 'schrijf') een nieuwe versie, dan polt dit
                    proces en sterft terwijl het de rijen leest;
     terug-voor     in scripts/deelrijen-terug.js, na de eerste hele blob en
                    voor de COMMIT;
     terug-na       direct na de COMMIT van die terugrol.

   node deelrijen-crashkind.js <punt>

   De melding gaat synchroon naar KILL_UIT, zodat zij er ook na de kill staat:
   wat er bedoeld was (de tekst van de save of de schrijver), en de
   synchronisatiestand op de COMMIT. Geen productaanroeper. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync, StatementSync } = require('node:sqlite');
const { DELEN } = require('./deelrijen-reeks');

const punt = process.argv[2];
const PUNTEN = ['migratie-voor', 'migratie-na', 'save-tussen', 'save-na', 'poll', 'schrijf', 'terug-voor', 'terug-na'];
assert.ok(PUNTEN.includes(punt), 'onbekend punt ' + punt);

const deelrijen = require('../../server/db/deelrijen');
for (const [naam, delen] of Object.entries(DELEN)) deelrijen.registreer(naam, delen);

const melding = {};
const meld = extra => fs.writeFileSync(process.env.KILL_UIT, JSON.stringify(Object.assign(melding, extra)));
const sterf = extra => { meld(extra); process.kill(process.pid, 'SIGKILL'); };
const stand = kv => kv.prepare('PRAGMA synchronous').get().synchronous;
const gemerkt = kv => {
  try { return kv.prepare("SELECT count(*) AS n FROM kv_deel_merk WHERE sleutel = 'proefNest'").get().n; }
  catch (e) { return 0; }
};
const echtExec = DatabaseSync.prototype.exec, echtRun = StatementSync.prototype.run, echtAll = StatementSync.prototype.all;
const isKopRegel = sql => sql.startsWith('INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,0)');

/* Een wijziging die elke soort raakt: een nieuw, een gewijzigd en een gewist
   lid, een lijst die groeit en een ander skelet. */
function muteer(x) {
  x.kaart['nieuw-' + punt] = { door: punt };
  x.kaart.a = { gewijzigd: true };
  delete x.kaart.b;
  x.lijst.push(punt);
  x.z = 'skelet ' + punt;
  return JSON.stringify(x);
}

if (punt === 'migratie-voor' || punt === 'migratie-na') {
  /* De opslag heeft proefNest nog als blob. De eerste COMMIT waarin de sleutel
     gemerkt is, is die van de migratie (het schema merkt niets). */
  DatabaseSync.prototype.exec = function (sql) {
    if (sql !== 'COMMIT') return echtExec.call(this, sql);
    // de staande stand: die van de schemacommit, na de opstartinstellingen
    if (!gemerkt(this)) { melding.staand = stand(this); return echtExec.call(this, sql); }
    melding.bijCommit = stand(this);
    if (punt === 'migratie-na') echtExec.call(this, sql);
    sterf({ punt });
  };
  require('../../server/db').load();
} else if (punt === 'save-tussen' || punt === 'save-na') {
  const dbm = require('../../server/db');
  dbm.load();
  let kop = false;
  StatementSync.prototype.run = function (...a) {
    if (isKopRegel(this.sourceSQL) && a[0] === 'proefNest' && deelrijen.isKop(a[1])) {
      kop = true;
      if (punt === 'save-tussen') sterf({ punt, rijenAlGeschreven: true });
    }
    return echtRun.apply(this, a);
  };
  DatabaseSync.prototype.exec = function (sql) {
    if (melding.staand === undefined) melding.staand = stand(this);
    if (sql !== 'COMMIT' || !kop) return echtExec.call(this, sql);
    melding.bijCommit = stand(this);
    echtExec.call(this, sql);
    sterf({ punt });
  };
  melding.bedoeld = muteer(dbm.db.data.proefNest);
  dbm.saveDuurzaam(['proefNest']);
} else if (punt === 'schrijf') {
  // het kleinkind van 'poll': een gewone save in een eigen proces
  const dbm = require('../../server/db');
  dbm.load();
  const bedoeld = muteer(dbm.db.data.proefNest);
  dbm.save(['proefNest']);
  fs.writeFileSync(process.env.KILL_UIT + '.schrijver', bedoeld);
  process.exit(0);
} else if (punt === 'poll') {
  // De poll van dit proces vangen, zoals test/collectie-snelpad.test.js dat doet.
  const pollPad = require.resolve('../../server/db/sqlite-poll'), echtePoll = require(pollPad);
  let poll = null;
  const wikkel = d => (poll = echtePoll(d));
  Object.assign(wikkel, echtePoll);
  require.cache[pollPad].exports = wikkel;
  const dbm = require('../../server/db');
  dbm.load();
  melding.voor = JSON.stringify(dbm.db.data.proefNest);
  const kind = spawnSync(process.execPath, [__filename, 'schrijf'], { env: process.env, encoding: 'utf8', timeout: 60000 });
  assert.equal(kind.status, 0, 'de schrijver: ' + kind.stdout + kind.stderr);
  melding.bedoeld = fs.readFileSync(process.env.KILL_UIT + '.schrijver', 'utf8');
  StatementSync.prototype.all = function (...a) {
    const uit = echtAll.apply(this, a);
    if (this.sourceSQL.includes('FROM kv_deel WHERE sleutel=?1')) sterf({ punt, rijenGelezen: uit.length });
    return uit;
  };
  poll();
} else {
  const { terug } = require('../../scripts/deelrijen-terug');
  StatementSync.prototype.run = function (...a) {
    const uit = echtRun.apply(this, a);
    if (punt === 'terug-voor' && this.sourceSQL.startsWith('UPDATE kv SET val = ?')) sterf({ punt });
    return uit;
  };
  DatabaseSync.prototype.exec = function (sql) {
    if (sql !== 'COMMIT') return echtExec.call(this, sql);
    melding.bijCommit = stand(this);
    echtExec.call(this, sql);
    sterf({ punt });
  };
  terug(path.resolve(process.env.RTG_DATA_DIR));
}
// Hier hoort het kind nooit te komen: elk punt eindigt in een SIGKILL.
meld({ teruggekeerd: true });
process.exit(3);
