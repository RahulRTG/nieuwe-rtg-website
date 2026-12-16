'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const proef = require('./lib/audit-rijen-fixture');

function noopWereld(t) {
  const exec = DatabaseSync.prototype.exec; let writer;
  t.mock.method(DatabaseSync.prototype, 'exec', function(sql) {
    if (sql === 'PRAGMA synchronous=NORMAL') writer = this;
    return exec.call(this, sql);
  });
  const p = proef(t);
  assert.ok(writer); writer.exec('PRAGMA busy_timeout=0');
  return { ...p, writer };
}

for (const poort of ['save', 'collectie']) test('duurzame noop via ' + poort + ' behoudt een actieve oude lezer', async t => {
  const p = noopWereld(t);
  p.conn.exec('BEGIN'); assert.equal(p.lees('ander').waarde, 1);
  try {
    p.db.data.ander.waarde = 2; p.save();
    const stand = p.persistentieStand();
    if (poort === 'save') assert.equal(p.saveDuurzaam().duurzaam, true,
      'een FULL-WAL-barriere bevestigt de noop zonder de oude lezer te verdringen');
    else assert.deepEqual(await p.bewerkCollectie('ander', () => ({ ok: true }), { duurzaam: true }), { ok: true });
    assert.equal(p.persistentieStand(), stand, 'de fysieke barriere verzint geen collectieversie');
    assert.equal(p.lees('ander').waarde, 1, 'de bestaande leessnapshot blijft stabiel');
    assert.equal(p.writer.prepare('PRAGMA synchronous').get().synchronous, 1);
  } finally { p.conn.exec('ROLLBACK'); }
  assert.equal(p.lees('ander').waarde, 2);
});

test('noopbevestiging overleeft SIGKILL terwijl een ander proces de oude snapshot leest', t => {
  const p = noopWereld(t);
  p.conn.exec('BEGIN'); assert.equal(p.lees('ander').waarde, 1);
  try {
    const r = p.kind(`const p=require('./server/db'),s=require('./server/db/sqlite');
      p.db.data=s.loadSqlite();p.db.data.ander.waarde=99;p.save();
      if(p.saveDuurzaam().duurzaam!==true)process.exit(31);
      process.kill(process.pid,'SIGKILL');`);
    assert.equal(r.signal, 'SIGKILL', 'de schrijver moet de noop werkelijk bevestigen vóór de crash');
    assert.equal(p.lees('ander').waarde, 1);
  } finally { p.conn.exec('ROLLBACK'); }
  assert.equal(p.lees('ander').waarde, 99);
  assert.equal(p.conn.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
});

for (const poort of ['save', 'collectie']) test('een genegeerde fysieke tik kan via ' + poort + ' geen duurzaamheid bevestigen', t => {
  const p = noopWereld(t);
  p.conn.exec("CREATE TRIGGER negeer_barriere BEFORE INSERT ON meta WHEN NEW.k='_duurzaam' BEGIN SELECT RAISE(IGNORE); END");
  if (poort === 'save') assert.throws(() => p.saveDuurzaam(), /barriere niet geschreven/,
    'een genegeerde fysieke tik mag geen duurzame bevestiging krijgen');
  else assert.throws(() => p.bewerkCollectie('ander', () => ({ ok: true }), { duurzaam: true }), /niet duurzaam bevestigd/,
    'een genegeerde fysieke tik mag geen duurzame bevestiging krijgen');
  assert.equal(p.lees('ander').waarde, 1);
  assert.equal(p.writer.prepare('PRAGMA synchronous').get().synchronous, 1);
  p.conn.exec('DROP TRIGGER negeer_barriere');
  assert.equal(p.saveDuurzaam().duurzaam, true);
});

test('weigering van de fysieke tik rolt de bijbehorende domeinwrite terug', t => {
  const p = noopWereld(t);
  p.conn.exec("CREATE TRIGGER weiger_barriere BEFORE INSERT ON meta WHEN NEW.k='_duurzaam' BEGIN SELECT RAISE(ABORT,'barriere-geweigerd'); END");
  p.db.data.ander.waarde = 2;
  assert.throws(() => p.saveDuurzaam(), /barriere-geweigerd/);
  assert.equal(p.lees('ander').waarde, 1, 'geen halve domeincommit na weigering van de barriere');
  p.conn.exec('DROP TRIGGER weiger_barriere');
  assert.equal(p.saveDuurzaam().duurzaam, true);
  assert.equal(p.lees('ander').waarde, 2);
});

test('iedere noop schrijft een echt nieuw WAL-frame zonder een nieuwe collectieversie', t => {
  const p = noopWereld(t), checkpoint = p.writer.prepare('PRAGMA wal_checkpoint(PASSIVE)');
  p.writer.exec('PRAGMA wal_autocheckpoint=0');
  p.conn.exec('BEGIN'); assert.equal(p.lees('ander').waarde, 1);
  try {
    let vorige = checkpoint.get().log;
    const stand = p.persistentieStand();
    for (let i = 0; i < 3; i++) {
      assert.equal(p.saveDuurzaam().duurzaam, true);
      const volgende = checkpoint.get().log;
      assert.ok(volgende > vorige, 'ook ongewijzigde data vereist een echte nieuwe WAL-write');
      assert.equal(p.persistentieStand(), stand);
      vorige = volgende;
    }
  } finally { p.conn.exec('ROLLBACK'); }
});
