'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { DatabaseSync } = require('node:sqlite');
const maakBackup = require('../server/opzet/backup');

function wereld(t, name = 'store.db') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-backup-snapshot-'));
  const file = path.join(dir, name), writer = new DatabaseSync(file);
  writer.exec('PRAGMA page_size=512; PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; CREATE TABLE facts(value TEXT, padding TEXT);');
  writer.prepare('INSERT INTO facts(rowid,value,padding) VALUES(?,?,?)').run(42, 'a0', 'a'.repeat(400));
  writer.prepare('INSERT INTO facts(rowid,value,padding) VALUES(?,?,?)').run(84, 'b0', 'b'.repeat(400));
  writer.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  const reader = new DatabaseSync(file);
  t.after(() => { reader.close(); writer.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const db = { leider: true };
  const factory = (fileSystem = fs) => maakBackup({ fs: fileSystem, path, DATA_DIR: dir, db,
    accounts: { checkpoint() {} }, checkpointSqlite() { writer.exec('PRAGMA wal_checkpoint(PASSIVE)'); }, checkpointGrootboek() {} });
  const day = () => path.join(dir, 'backups', new Date().toISOString().slice(0, 10));
  const read = () => {
    const restored = new DatabaseSync(path.join(day(), name), { readOnly: true });
    try {
      assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
      return restored.prepare('SELECT rowid, value FROM facts ORDER BY rowid').all().map(r => [r.rowid, r.value]);
    } finally { restored.close(); }
  };
  return { dir, file, name, writer, reader, db, factory, day, read };
}

for (const name of ['rtg.db', 'store.db', 'grootboek.db']) {
  test(name + ': checkpoint en nieuwe write mengen geen oude database met een nieuwe WAL', async t => {
    const w = wereld(t, name);
    w.reader.exec('BEGIN'); w.reader.prepare('SELECT * FROM facts').all();
    w.writer.exec("UPDATE facts SET value='a1' WHERE rowid=42");
    const pending = w.writer.prepare('PRAGMA wal_checkpoint(PASSIVE)').get();
    assert.ok(pending.log > pending.checkpointed, 'oude lezer houdt eerdere commit in de WAL');
    // Laat de oude bestandskopie precies op zijn onveilige grens onderbreken.
    // De echte SQLite-snapshot heeft die grens niet en wordt daarna, tijdens
    // zijn asynchrone kopie, met dezelfde tweede writer belast.
    const controlledFs = Object.create(fs);
    let interleaved = false;
    controlledFs.copyFileSync = (from, to, ...args) => {
      fs.copyFileSync(from, to, ...args);
      if (from === w.file && !interleaved) {
        interleaved = true; w.reader.exec('ROLLBACK');
        w.writer.exec('PRAGMA wal_checkpoint(TRUNCATE)');
        w.writer.exec("UPDATE facts SET value='b1' WHERE rowid=84");
      }
    };
    const backup = w.factory(controlledFs);
    const running = backup.backupData();
    if (!interleaved) {
      w.reader.exec('ROLLBACK'); w.writer.exec('PRAGMA wal_checkpoint(PASSIVE)');
      w.writer.exec("UPDATE facts SET value='b1' WHERE rowid=84");
    }
    await running;
    assert.equal(w.read()[0][1], 'a1', 'een voltooide back-up behoudt de commit van vóór de start');
    assert.deepEqual(w.read().map(r => r[0]), [42, 84], 'bestaande rowids blijven behouden');
    assert.ok(fs.existsSync(path.join(w.day(), '.complete')));
    assert.equal(require('../server/backupstand').lees(w.dir).compleet, true);
    w.writer.exec("UPDATE facts SET value='alleen-live' WHERE rowid=42");
    assert.equal(w.read()[0][1], 'a1', 'herstel leest uitsluitend de zelfstandige kopie');
  });
}

test('kapotte SQLite-bron vervangt geen eerdere complete dag of tweede kopie', async t => {
  const w = wereld(t), offsite = path.join(w.dir, 'tweede-schijf');
  const previous = process.env.RTG_BACKUP_DIR;
  process.env.RTG_BACKUP_DIR = offsite;
  t.after(() => { if (previous === undefined) delete process.env.RTG_BACKUP_DIR; else process.env.RTG_BACKUP_DIR = previous; });
  const backup = w.factory(); await backup.backupData();
  const before = fs.readFileSync(path.join(w.day(), '.complete'));
  const second = path.join(offsite, path.basename(w.day()), '.complete');
  assert.deepEqual(fs.readFileSync(second), before);
  fs.writeFileSync(path.join(w.dir, 'rtg.db'), 'geen database');
  await backup.backupData();
  assert.deepEqual(fs.readFileSync(path.join(w.day(), '.complete')), before, 'oude dag blijft intact');
  assert.deepEqual(fs.readFileSync(second), before, 'oude tweede kopie blijft intact');
  assert.ok(!fs.existsSync(path.join(w.day(), 'rtg.db')), 'geen kapotte nieuwe bron gepubliceerd');
  assert.deepEqual(w.read(), [[42, 'a0'], [84, 'b0']]);
  assert.deepEqual(fs.readdirSync(backup.BACKUP_DIR), [path.basename(w.day())], 'tijdelijke dag is opgeruimd');
});

test('gelijktijdige aanroepen delen één lopende back-up en wachten op publicatie', async t => {
  const w = wereld(t), backup = w.factory();
  const first = backup.backupData(), second = backup.backupData();
  assert.ok(first && typeof first.then === 'function', 'afronding is afwachtbaar');
  assert.equal(first, second, 'geen tweede schrijver naar dezelfde dag');
  assert.equal(fs.existsSync(w.day()), false, 'dag is vóór afronding niet gepubliceerd');
  await first;
  assert.deepEqual(w.read(), [[42, 'a0'], [84, 'b0']]);
  assert.equal(fs.statSync(path.join(w.day(), w.name)).mode & 0o777, 0o600);
});

test('verloren leiderschap publiceert de lopende dag niet', async t => {
  const w = wereld(t), backup = w.factory();
  const running = backup.backupData(); w.db.leider = false;
  await running;
  assert.equal(fs.existsSync(w.day()), false);
  assert.deepEqual(fs.readdirSync(backup.BACKUP_DIR), []);
});

test('achtergrondkopie houdt een duurzame checkpoint niet vast tot haar Promise afloopt', async t => {
  const w = wereld(t), running = w.factory().backupData();
  try {
    w.writer.exec("PRAGMA busy_timeout=1000; UPDATE facts SET value='a1' WHERE rowid=42");
    const checkpoint = w.writer.prepare('PRAGMA wal_checkpoint(FULL)').get();
    assert.equal(checkpoint.busy, 0, 'geen eigen leesslot over de asynchrone kopie');
    assert.equal(checkpoint.checkpointed, checkpoint.log, 'de gewone duurzame schrijfgrens kan afronden');
  } finally { await running; }
});

// Twee volledige starts, vijf HTTP-verzoeken en twee nette stops hebben ieder
// hun eigen begrensde helperbudget. Dit is een functionele herstelproef; de
// afzonderlijke stagingproef bewaakt responstijd en beschikbaarheid.
const herstelGeduld = 2 * require('./helper').opstartGeduld().ms + 5 * 15000 + 2 * 15000;
test('nieuwe app op teruggezette dag herstelt login en document zonder oorspronkelijke datamap', { timeout: herstelGeduld }, async t => {
  const { startServer, stopNet } = require('./helper');
  const { randomBytes } = require('node:crypto');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-backup-app-'));
  const live = path.join(home, 'live'), restored = path.join(home, 'hersteld');
  fs.mkdirSync(live); fs.mkdirSync(restored);
  const env = { RTG_STORE: 'sqlite', DATABASE_URL: '', PG_URL: '', RTG_MAGNAAT_TEST: '0', RTG_DEMO: '0',
    RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', RTG_PUSH_UIT: '1', RTG_BETALEN_UIT: '1', SMTP_URL: '',
    RTG_VAULT_KEY: randomBytes(32).toString('hex'), RTG_SECRET_KEY: randomBytes(32).toString('hex') };
  let server;
  const api = async (route, body, token) => {
    const r = await fetch(server.base + route, { method: 'POST', signal: AbortSignal.any([t.signal, AbortSignal.timeout(15000)]),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    assert.equal(r.status, 200, route); return r.json();
  };
  try {
    server = await startServer({ env: { ...env, RTG_DATA_DIR: live } });
    const account = { name: 'Herstelbewijs', email: 'snapshot@example.test', phone: '0612345678',
      password: randomBytes(24).toString('hex'), geboortedatum: '1990-01-01', tier: 'rtg' };
    const registered = await api('/api/auth/register', account); assert.ok(registered.token);
    const content = 'data:text/plain;base64,YmV3YWFyLW1pag==';
    const document = await api('/api/bestanden/upload', { naam: 'herstel.txt', dataUrl: content }, registered.token);
    assert.ok(document.id);
    const backup = maakBackup({ fs, path, DATA_DIR: live, db: { leider: true },
      accounts: { checkpoint() {} }, checkpointSqlite() {}, checkpointGrootboek() {} });
    assert.equal(await backup.backupData(), true);
    const day = fs.readdirSync(backup.BACKUP_DIR).filter(n => /^\d{4}-\d{2}-\d{2}$/.test(n)).sort().at(-1);
    await stopNet(server.child); server = null;
    fs.cpSync(path.join(backup.BACKUP_DIR, day), restored, { recursive: true });
    fs.rmSync(live, { recursive: true, force: true });
    server = await startServer({ env: { ...env, RTG_DATA_DIR: restored } });
    const login = await api('/api/auth/login', { email: account.email, password: account.password });
    assert.ok(login.token, 'account en afzonderlijk bewaarde sleutels zijn bruikbaar');
    const mine = await api('/api/bestanden/mijn', {}, login.token);
    assert.ok(mine.items.some(item => item.id === document.id));
    const recovered = await api('/api/bestanden/haal', { id: document.id }, login.token);
    assert.equal(recovered.dataUrl, content, 'databaseverwijzing en bestandsinhoud zijn beide terug');
  } finally {
    if (server) await stopNet(server.child);
    fs.rmSync(home, { recursive: true, force: true });
  }
});
