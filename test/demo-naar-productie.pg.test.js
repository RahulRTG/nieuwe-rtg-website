/* EEN POSTGRESQL-DATABASE DIE OOIT ALS DEMO DRAAIDE, EN NU ECHT WORDT. In productie wijzigen accounts daar
   alleen binnen een vastlegging, en de gedeelde stand komt pas na het starten binnen: de opruiming van de demo
   heeft hier dus een eigen weg (server/opzet/opslagstart.js). Wat er wordt nagekeken: test/lib/demonaarproductie.js. */
'use strict';
const test = require('node:test');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const URL = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!URL, 'DATABASE_URL ontbreekt; deze overgang speelt op PostgreSQL');
const { publiekeEnv } = require('./lib/auditanker-sleutels');
const { demoNaarProductie } = require('./lib/demonaarproductie');

test('eerst demo, dan productie op dezelfde PostgreSQL: hij start, de demo is weg en dicht', async () => {
  const { Pool } = require('../server/pgwire');
  const iso = await require('./lib/living-world-pg-database')(URL);
  const pool = new Pool({ connectionString: iso.url, max: 1 });
  const ankers = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ankers-'));
  const plekken = ['een', 'twee'].map(n => { const p = path.join(ankers, n); fs.mkdirSync(p); return p; });
  try {
    await demoNaarProductie({ later: 'Later-Gezet-In-De-Demo-1',
      extra: { DATABASE_URL: iso.url, PG_URL: '', REDIS_URL: '' },
      prod: { RTG_OWNER_EMAIL: 'directie@voorbeeld.test', REDIS_URL: process.env.REDIS_URL || '', RTG_MEDIA_BACKEND: 's3', RTG_MEDIA_S3_ENDPOINT: 'https://media.voorbeeld.test',
        RTG_MEDIA_S3_BUCKET: 'rtg-test', RTG_MEDIA_S3_KEY: 'test-key', RTG_MEDIA_S3_SECRET: 'test-secret',
        RTG_AUDIT_ANKER_DIRS: plekken.join(','), ...publiekeEnv(ankers) },
      staf: async () => (await pool.query("SELECT count(*)::int n FROM supplier_staff WHERE active::text IN ('1', 't', 'true')")).rows[0].n
    });
  } finally { await pool.end(); await iso.close(); fs.rmSync(ankers, { recursive: true, force: true }); }
});
