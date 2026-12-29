/* TWEE SERVERS, EN EEN ERVAN VERANDERT IETS BUITEN EEN VERZOEK (server/db/resync.js), op een echte PostgreSQL met LISTEN
   aan. Een huisklok of een binnenkomende mail zet een stand, en er wacht een gevolg op. Legt een andere server intussen iets
   anders vast, dan geldt dat, en gebeurt het gevolg niet. De losse stappen staan in resync-licht.test.js; hier gaat het om
   de aansluiting: server/db/postgres.js geeft door dat er iets openstaat, en server/pg/inlezen.js leest dan niet bij. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { promisify } = require('node:util');
const draai = promisify(require('node:child_process').execFile);
const URL_ = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!URL_, 'DATABASE_URL ontbreekt; het gaat hier om twee servers op PostgreSQL');

test('wat een andere server vastlegde wint, het gevolg blijft uit, en deze server blijft werken',
  { timeout: 60000 }, async t => {
    const iso = await require('./lib/living-world-pg-database')(URL_), map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-buiten-'));
    t.after(async () => { await iso.close(); fs.rmSync(map, { recursive: true, force: true }); });
    const { stdout } = await draai(process.execPath, [path.join(__dirname, 'fixtures/opslag-buiten-verzoek.cjs')], { timeout: 50000,
      env: { ...process.env, DATABASE_URL: iso.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', RTG_DATA_DIR: map, RTG_ENC_KEY: '', PG_POOL_MAX: '4' } });
    const uit = JSON.parse(stdout.trim().split('\n').pop());
    assert.deepEqual(uit.anders, { database: 'geannuleerd', server: 'geannuleerd', open: true, gevolg: [], gemeld: true });
    assert.deepEqual(uit.gewist, { database: true, server: true, open: true }, 'een gewiste collectie blijft weg, en de server gaat weer open');
    assert.deepEqual(uit.daarna, { database: 1, gevolg: ['teller'], open: true }, 'daarna gaat alles gewoon door');
  });
