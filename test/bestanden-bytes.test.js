/* Bestanden must finish its byte and directory flush before publishing metadata.
   Real temporary files plus controlled syscall failures; not a host power-loss test. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { maakBestanden } = require('../server/kern/bestanden');
const fixtureText = 'RTG Drop synthetic pilot\n';
function fixture(t, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bestanden-bytes-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const db = { data: {} }, events = [];
  const vault = maakBestanden({ db, dir, crypto, store: 'sqlite', schoon: s => s,
    save() {}, bijeen: async fn => { events.push('metadata'); await fn(); }, inBundel: () => false,
    bewerkCollectie: async (key, fn) => { const copy = structuredClone(db.data[key] || {});
      const r = fn(copy); db.data[key] = copy; return r; },
    keyVanCodenaam: async key => ({ key }), codenaamVan: key => key, sseToCustomer() {},
    antivirus: { keurDataUrl: async () => ({ ok: true }) }, ...extra });
  const upload = () => vault.bestandenUpload('owner', { naam: 'synthetic.txt',
    dataUrl: 'data:text/plain;base64,' + Buffer.from(fixtureText).toString('base64') });
  const items = () => db.data.bestanden?.['lid:owner']?.items || [];
  return { dir, db, events, vault, upload, items };
}
test('a failed file flush cannot publish a Bestanden item or report success', async t => {
  const f = fixture(t);
  t.mock.method(fs, 'fsyncSync', () => { throw Object.assign(Error('synthetic disk failure'), { code: 'EIO' }); });
  const r = await f.upload();
  assert.equal(r.status, 503); assert.equal(r.code, 'file_storage_unavailable');
  assert.equal(f.items().length, 0); assert.deepEqual(f.events, []);
  assert.deepEqual(fs.readdirSync(path.join(f.dir, 'bestanden')), []);
});
test('file contents and directory entries flush before metadata is confirmed', async t => {
  const f = fixture(t), sync = fs.fsyncSync;
  t.mock.method(fs, 'fsyncSync', fd => { f.events.push(fs.fstatSync(fd).isDirectory() ? 'directory' : 'file'); return sync(fd); });
  const r = await f.upload();
  assert.ok(r.id, JSON.stringify(r));
  assert.equal(f.events[0], 'file');
  assert.ok(f.events.slice(0, -1).filter(x => x === 'directory').length >= 2);
  assert.equal(f.events.at(-1), 'metadata');
  const read = f.vault.bestandenHaal('owner', r.id);
  assert.equal(Buffer.from(read.dataUrl.split(',')[1], 'base64').toString(), fixtureText);
});
test('a directory flush failure cleans only the unreferenced new blob', async t => {
  const f = fixture(t), sync = fs.fsyncSync;
  t.mock.method(fs, 'fsyncSync', fd => {
    if (fs.fstatSync(fd).isDirectory()) throw Object.assign(Error('synthetic directory failure'), { code: 'EIO' });
    return sync(fd);
  });
  const r = await f.upload();
  assert.equal(r.status, 503); assert.equal(f.items().length, 0); assert.deepEqual(f.events, []);
  assert.deepEqual(fs.readdirSync(path.join(f.dir, 'bestanden')), []);
});
test('a filename collision cannot overwrite or remove an existing blob', async t => {
  const name = Buffer.alloc(16, 7).toString('hex') + '.bin';
  const f = fixture(t, { crypto: { ...crypto, randomBytes: n => n === 16 ? Buffer.alloc(16, 7) : crypto.randomBytes(n) } });
  const dir = path.join(f.dir, 'bestanden'); fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, name), 'pre-existing synthetic blob');
  const r = await f.upload();
  assert.equal(r.status, 503); assert.equal(f.items().length, 0);
  assert.equal(fs.readFileSync(path.join(dir, name), 'utf8'), 'pre-existing synthetic blob');
});
test('failed byte persistence of a new version preserves the complete original item', async t => {
  const f = fixture(t), first = await f.upload();
  const before = structuredClone(f.items()[0]);
  t.mock.method(fs, 'fsyncSync', () => { throw Object.assign(Error('synthetic version failure'), { code: 'EIO' }); });
  const r = await f.vault.bestandenVersieNieuw('owner', first.id, 'data:text/plain;base64,' + Buffer.from('second synthetic version').toString('base64'));
  assert.equal(r.status, 503); assert.deepEqual(f.items()[0], before);
  assert.deepEqual(fs.readdirSync(path.join(f.dir, 'bestanden')), [before.ref]);
});

test('a lost metadata result never deletes bytes that a committed item may reference', async t => {
  const f = fixture(t, { bijeen: async fn => { await fn(); throw Error('synthetic response lost'); } });
  const r = await f.upload();
  assert.equal(r.status, 503);
  assert.equal(f.items().length, 1, 'fixture models a committed item with a lost result');
  assert.equal(f.vault.bestandenHaal('owner', f.items()[0].id).dataUrl,
    'data:text/plain;base64,' + Buffer.from(fixtureText).toString('base64'));
});
test('existing kluis encryption remains readable by a new process after byte persistence', t => {
  const { spawnSync } = require('node:child_process');
  const f = fixture(t), env = { ...process.env, RTG_ENC_KEY: '1'.repeat(64) };
  const script = "const b=require('./server/kern/bestanden-bytes')({dir:process.argv[1],crypto:require('node:crypto')});";
  const write = spawnSync(process.execPath, ['-e', script +
    'process.stdout.write(b.schrijfBytes(Buffer.from(' + JSON.stringify(fixtureText) + ')));', f.dir],
    { cwd: path.join(__dirname, '..'), env, encoding: 'utf8' });
  assert.equal(write.status, 0, write.stderr);
  assert.match(write.stdout, /^[a-f0-9]{32}\.bin$/);
  const stored = fs.readFileSync(path.join(f.dir, 'bestanden', write.stdout));
  assert.equal(stored.includes(Buffer.from(fixtureText)), false);
  const read = spawnSync(process.execPath, ['-e', script +
    'process.stdout.write(b.leesBytes(process.argv[2]));', f.dir, write.stdout],
    { cwd: path.join(__dirname, '..'), env, encoding: 'utf8' });
  assert.equal(read.status, 0, read.stderr); assert.equal(read.stdout, fixtureText);
});
