'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'Lidbetaling vereist een eigen PostgreSQL-proefdatabase');
for (const soort of ['order', 'rit', 'rekening']) for (const tegoed of [0, 500]) for (const mode of ['ja', 'herstel']) {
  test(soort + ': echte PG-' + (mode === 'herstel' ? 'herstelcommit bevestigt bestaande ontvangst' : 'requestcommit houdt geld en lidafhandeling samen') + ', tegoed ' + tegoed,
    { skip, timeout: 30000 }, async () => {
      const iso = await require('./lib/living-world-pg-database')(url);
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lidbetaling-pg-'));
      try {
        const env = { ...process.env, RTG_STORE: 'postgres', DATABASE_URL: iso.url, PG_URL: '',
          RTG_DATA_DIR: dir, NODE_ENV: 'test', NODE_NO_WARNINGS: '1', REDIS_URL: '', RTG_ENC_KEY: '' };
        delete env.RTG_MOTOR_GELD; delete env.RTG_MOTOR_GELD_URL;
        const uit = await new Promise((resolve, reject) => {
          const child = spawn(process.execPath, [path.join(__dirname, 'lib/lidbetaling-pgkind.js'), soort, String(tegoed), mode],
            { env, stdio: ['ignore', 'pipe', 'pipe'] });
          let stdout = '', stderr = '';
          const timer = setTimeout(() => child.kill('SIGKILL'), 25000);
          child.stdout.on('data', x => { stdout += x; }); child.stderr.on('data', x => { stderr += x; });
          child.on('error', reject);
          child.on('exit', (code, signal) => { clearTimeout(timer); resolve({ code, signal, stdout, stderr }); });
        });
        assert.equal(uit.code, 0, uit.stdout + uit.stderr);
        const r = JSON.parse(uit.stdout.trim().split('\n').pop());
        assert.equal(r.ok, true); assert.equal(r.voorAntwoord, mode === 'herstel' ? 1 : 2); assert.equal(r.provider, 0);
      } finally { await iso.close(); fs.rmSync(dir, { recursive: true, force: true }); }
    });
}
