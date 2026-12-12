/* Echte procescrash en SQL-writefouten. PostgreSQL alleen met een expliciete,
   geïsoleerde database; dezelfde proef draait standaard op SQLite. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
let pgUrl = process.env.RTG_APP_MEDIA_PG_URL;
const pgBron = process.env.DATABASE_URL || process.env.PG_URL;
function proces(dir, store, modus) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['test/lib/appmedia-opslag-proces.cjs', modus], {
      cwd: ROOT, env: { ...process.env, RTG_STORE: store, RTG_DATA_DIR: dir, RTG_ENC_KEY: '',
        DATABASE_URL: store === 'postgres' ? pgUrl : '', PG_URL: '', REDIS_URL: '' }, stdio: ['ignore', 'pipe', 'pipe']
    });
    let uit = ''; p.stdout.on('data', b => { uit += b; }); p.stderr.on('data', b => { uit += b; });
    const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('Proefproces te traag: ' + uit)); }, 30000);
    p.on('error', reject); p.on('close', (code, signal) => { clearTimeout(timer);
      resolve({ code, signal, uit, data: uit.match(/UITKOMST:(.*)/)?.[1] && JSON.parse(uit.match(/UITKOMST:(.*)/)[1]) }); });
  });
}
for (const store of ['sqlite', 'postgres']) {
  const skip = store === 'postgres' && require('./infra').vereist('pg', !!(pgUrl || pgBron), 'appmedia-crashproef vereist PostgreSQL voor een eigen proefdatabase');
  test('appmedia: bevestiging, crashherstel en commitfouten op echte ' + store, { skip, timeout: 240000 }, async t => {
    if (store === 'postgres' && !pgUrl) {
      const iso = await require('./lib/living-world-pg-database')(pgBron);
      pgUrl = iso.url; t.after(() => iso.close());
    }
    for (const modus of ['crash', 'reserveer-fout', 'ontvangst-fout', 'wis-fout']) {
      await t.test(modus, async t => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-appmedia-crash-'));
        t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
        const r = await proces(dir, store, modus);
        if (modus === 'crash') { assert.equal(r.signal, 'SIGKILL', r.uit); assert.match(r.uit, /BYTES_GESCHREVEN/); }
        else { assert.equal(r.code, 0, r.uit); assert.equal(r.data.antwoord.status, 503, r.uit); }
        const voor = await proces(dir, store, 'inspecteer');
        assert.equal(voor.code, 0, voor.uit); assert.equal(voor.data.records.length, 1);
        const m = voor.data.records[0];
        assert.equal(m.stand, { crash: 'bewaren', 'reserveer-fout': 'controleren', 'ontvangst-fout': 'bewaren', 'wis-fout': 'wissen' }[modus]);
        assert.equal(m.bestaat, ['crash', 'ontvangst-fout'].includes(modus));
        if (modus === 'reserveer-fout') { assert.equal(m.ref, null); assert.deepEqual(voor.data.bestanden, []); }
        else assert.match(m.ref, /^prive-[a-f0-9]{32}\.png$/);
        const na = await proces(dir, store, 'herstel');
        assert.equal(na.code, 0, na.uit); assert.equal(na.data.records[0].stand, 'gewist');
        assert.equal(na.data.records[0].bestaat, false); assert.deepEqual(na.data.bestanden, []);
        const herlezen = await proces(dir, store, 'inspecteer');
        assert.equal(herlezen.code, 0, herlezen.uit); assert.equal(herlezen.data.records[0].stand, 'gewist', 'achtergrondontvangst staat ook na herstart vast');
      });
    }
  });
}
