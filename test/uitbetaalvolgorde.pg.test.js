/* De bank krijgt pas een opdracht als de boeking in PostgreSQL vaststaat. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'De uitbetaalvolgorde vereist een eigen PostgreSQL-proefdatabase');
test('echte PG: geen bank zonder vastgelegde boeking, en precies een opdracht', { skip, timeout: 40000 }, async () => {
  const iso = await require('./lib/living-world-pg-database')(url);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-uitvolgorde-'));
  try {
    const env = { ...process.env, RTG_STORE: 'postgres', DATABASE_URL: iso.url, PG_URL: '',
      RTG_DATA_DIR: dir, NODE_ENV: 'test', NODE_NO_WARNINGS: '1', REDIS_URL: '', RTG_ENC_KEY: '' };
    delete env.RTG_MOTOR_GELD; delete env.RTG_MOTOR_GELD_URL;
    const uit = spawnSync(process.execPath, [path.join(__dirname, 'lib/uitbetaalvolgorde-pgkind.js')], { env, encoding: 'utf8', timeout: 30000 });
    assert.equal(uit.status, 0, uit.stdout + uit.stderr);
  } finally { await iso.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
