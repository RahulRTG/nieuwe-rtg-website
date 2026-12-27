/* ============================================================================
   DE KOPIE VAN VOOR EEN UPGRADE LIGT NIET LEESBAAR EN NIET VOOR ALTIJD.

   De upgradeknop van de zelfzorg zet eerst de hele kast weg. Dat was de complete
   db.data als platte JSON, naast een db.json die met RTG_ENC_KEY wel verzegeld is,
   en geen enkele opruimronde keek ernaar: die kent alleen mappen met een datum.

   1. met een sleutel is de kopie verzegeld, en terug te lezen met de weg die het
      kantoor te zien krijgt (npm run archief);
   2. hij gaat weg met de dagback-ups van die dag, en niets anders gaat mee;
   3. een oude platte kopie wordt bij de eerste ronde alsnog verzegeld.

   Dat hij ook echt terug te zetten is, bewijst test/rust-naast.test.js.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
     upgraden.js zonder kluis.versleutel              toets 1
     de opruimregel in opzet/backup.js weg            toets 2
     ... of zonder de grens van veertien dagen        toets 2, 3
     verzegel(BACKUP_DIR, ...) weg                    toets 3

   Draai: node --test test/upgradekopie.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-upgradekopie-'));
process.env.RTG_ENC_KEY = 'c'.repeat(64);
process.env.RTG_DATA_DIR = path.join(TMP, 'proces');
delete process.env.RTG_BACKUP_DIR;
test.after(() => { fs.rmSync(TMP, { recursive: true, force: true }); });

const kluis = require('../server/kluis');
const maakUpgrade = require('../server/kern/zelfzorg/upgraden');
const maakBackup = require('../server/opzet/backup');
const NAALD = 'NAALD-KAST-VOOR-DE-UPGRADE-6614';

let teller = 0;
function wereld() {
  const dir = path.join(TMP, 'w' + (++teller)), map = path.join(dir, 'backups');
  fs.mkdirSync(map, { recursive: true });
  const db = { data: { __schema: 1, orders: [{ ref: 'RTG-O-1', allergyNote: NAALD }] }, leider: true };
  fs.writeFileSync(path.join(dir, 'papieren.json'), '{}');   // iets om te back-uppen
  return { dir, map, db,
    upgrade: () => maakUpgrade({ db, save() {}, schrijf: () => ({ at: 't' }), fs, path, DATA_DIR: dir, z() {} }).upgrade('Testmens'),
    backup: () => maakBackup({ fs, path, DATA_DIR: dir, db, accounts: { checkpoint() {} },
      checkpointSqlite() {}, checkpointGrootboek() {} }).backupData(),
    kopieen: () => fs.readdirSync(map).filter(n => n.startsWith('pre-upgrade')).sort() };
}
const lees = (pad, sleutel) => spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'archief.js'), pad],
  { encoding: 'utf8', env: { ...process.env, RTG_ENC_KEY: sleutel } });

test('1. de kopie is verzegeld en gaat open met de weg die het kantoor ziet', () => {
  const w = wereld();
  const { acties, bijgewerkt } = w.upgrade();
  assert.equal(bijgewerkt, true);
  const [naam] = w.kopieen();
  const pad = path.join(w.map, naam);
  assert.ok(!fs.readFileSync(pad).includes(NAALD), 'er staat niets leesbaars in');
  assert.equal(fs.statSync(pad).mode & 0o777, 0o600);
  assert.ok(acties[0].wat.includes(naam) && acties[0].wat.includes('npm run archief'), acties[0].wat);

  const goed = lees(pad, process.env.RTG_ENC_KEY);
  assert.equal(goed.status, 0, goed.stderr);
  const kast = JSON.parse(goed.stdout);
  assert.equal(kast.orders[0].allergyNote, NAALD);
  assert.equal(kast.__schema, 1, 'de kast van voor de upgrade');

  const fout = lees(pad, 'een andere wachtzin');
  assert.equal(fout.status, 1);
  assert.match(fout.stderr, /geen enkel record open/);
  assert.equal(fout.stdout, '');
});

test('2. de kopie gaat weg met de dagback-ups van die dag', async () => {
  const w = wereld();
  const dag = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const kopie = n => 'pre-upgrade-v1-' + dag(n) + 'T10-00-00-000Z.json';
  for (const n of [40, 14, 13]) fs.writeFileSync(path.join(w.map, kopie(n)), 'RTGENC1:x');
  fs.writeFileSync(path.join(w.map, 'handmatige-kopie-' + dag(40) + '.json'), 'x');

  await w.backup();
  assert.deepEqual(w.kopieen(), [kopie(40), kopie(14), kopie(13)], 'zolang er geen veertien dagen zijn, gaat er niets weg');

  for (let n = 14; n > 0; n--) fs.mkdirSync(path.join(w.map, dag(n)));
  await w.backup();
  assert.ok(!fs.existsSync(path.join(w.map, dag(14))), 'de vijftiende dag is opgeruimd');
  assert.deepEqual(w.kopieen(), [kopie(13)], 'en de kopieen van dagen die weg zijn ook');
  assert.ok(fs.existsSync(path.join(w.map, 'handmatige-kopie-' + dag(40) + '.json')), 'wat niet van ons is blijft liggen');
});

test('3. een oude platte kopie wordt alsnog verzegeld en blijft leesbaar', async () => {
  const w = wereld();
  const pad = path.join(w.map, 'pre-upgrade-v1-2026-01-05T10-00-00-000Z.json');
  fs.writeFileSync(pad, JSON.stringify(w.db.data));
  await w.backup();
  assert.ok(!fs.readFileSync(pad).includes(NAALD));
  assert.deepEqual(JSON.parse(lees(pad, process.env.RTG_ENC_KEY).stdout), w.db.data);
  assert.deepEqual(JSON.parse(kluis.ontsleutel(fs.readFileSync(pad, 'utf8'))), w.db.data, 'en als db.json leest de start hem ook');
});
