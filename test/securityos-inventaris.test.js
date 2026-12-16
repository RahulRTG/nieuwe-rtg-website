'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { inventaris } = require('../scripts/lib/securityos-inventaris');
const eisen = require('../server/kern/securityos/eisen');
test('register bevat alle verplichte IDs precies eenmaal en erft geen appbewijs', () => {
  const r = inventaris(path.join(__dirname, '..'));
  assert.deepEqual(r.eisen.map(e => e.id), eisen.ids);
  assert.equal(new Set(r.eisen.map(e => e.id)).size, r.eisen.length);
  assert.ok(r.apps.length > 0);
  assert.ok(r.apps.every(a => a.contractAanwezig && a.status === 'niet uitgevoerd' && !a.bewijs.length));
  assert.equal(new Set(r.apps.map(a => a.id)).size, r.apps.length);
  assert.ok(r.scopeHiaten.length);
});
test('inventariscontrole weigert ontbrekende, gewijzigde of onvolledige bronkoppeling', async t => {
  const fs = require('node:fs');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rtg-securityos-inventaris-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const { hoofd } = require('../scripts/securityos');
  await assert.rejects(hoofd(['--controle'], { root }), /ENOENT/);
  await hoofd(['--inventaris'], { root });
  assert.equal((await hoofd(['--controle'], { root })).gecontroleerd, true);
  const r = inventaris(root); r.apps.pop();
  fs.writeFileSync(path.join(root, 'SECURITYOS.json'), JSON.stringify(r));
  await assert.rejects(hoofd(['--controle'], { root }), /verouderd/);
  await hoofd(['--inventaris'], { root });
  fs.mkdirSync(path.join(root, 'motor/src'), { recursive:true });
  fs.writeFileSync(path.join(root, 'motor/src/sentinel.rs'), '// nieuwe bron');
  await assert.rejects(hoofd(['--controle'], { root }), /verouderd/);
});
test('bewijscontrole ontbrekend onafhankelijk bewijs geeft een foutstatus zonder uitrol', () => {
  const { spawnSync } = require('node:child_process');
  const r = spawnSync(process.execPath, ['scripts/securityos.js', '--vrijgave'], {
    cwd:path.join(__dirname, '..'), encoding:'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /RS-5 geblokkeerd/);
});
