'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, wachtOpWaarde } = require('./helper');
const url = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!url, 'Gedeeld AI-geheugen vereist PostgreSQL');
test('wissen op een tweede proces sluit modelverzending en antwoord', { timeout: 90000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-fluister-bron-'));
  const { Pool } = require('../server/pgwire'), kluis = require('../server/kluis');
  const pool = new Pool({ connectionString: iso.url, max: 1 });
  const arm = path.join(tmp, 'arm'), begonnen = path.join(tmp, 'begonnen'), vrij = path.join(tmp, 'vrij');
  const wrapper = path.join(tmp, 'modelgrens.cjs');
  fs.writeFileSync(wrapper, [
    'const fs = require("node:fs");',
    'const pg = require(' + JSON.stringify(require.resolve('../server/pg')) + '); const maak = pg.maakPg;',
    'pg.maakPg = (...args) => { const p = maak(...args), luister = p.luister; p.luister = () => luister(() => {}); return p; };',
    'const pad = ' + JSON.stringify(require.resolve('../server/kern/fluister/gesprek-model')) + '; const bouw = require(pad);',
    'require.cache[pad].exports = ctx => { const model = bouw(ctx); return async (...args) => {',
    'if (fs.existsSync(' + JSON.stringify(arm) + ')) { fs.writeFileSync(' + JSON.stringify(begonnen) + ', "");',
    'await new Promise(resolve => { const timer = setInterval(() => { if (fs.existsSync(' + JSON.stringify(vrij) + ')) { clearInterval(timer); resolve(); } }, 10); }); }',
    'return model(...args); }; };',
    'require(' + JSON.stringify(require.resolve('../server/server')) + ');'
  ].join('\n'));
  let a, b, pauze;
  const model = await require('./lib/modelserver')({ antwoord: () => 'PRIVE-MODELANTWOORD', denkt: () => pauze?.promise });
  const crypto = require('node:crypto'), geheim = crypto.randomBytes(32).toString('hex'), vault = crypto.randomBytes(32).toString('hex');
  const start = naam => startServer({ ...(naam === 'b' ? { script: wrapper } : {}), env: {
    DATABASE_URL: iso.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', RTG_POLL_MS: '3600000',
    RTG_DEMO: '1', RTG_ENC_KEY: '', RTG_SECRET_KEY: geheim, RTG_VAULT_KEY: vault,
    RTG_BEARER_RING: '', SMTP_URL: '', RTG_DATA_DIR: path.join(tmp, naam), ...model.omgeving
  } });
  const post = async (server, pad, body, token) => {
    const r = await fetch(server.base + '/api/' + pad, { method: 'POST', headers: {
      'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
    }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() };
  };
  const goed = r => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const geheugen = async key => {
    const { rows } = await pool.query("SELECT val FROM kv WHERE key = 'fluister' AND NOT weg");
    assert.equal(rows.length, 1); return JSON.parse(kluis.ontsleutel(rows[0].val))[key];
  };
  try {
    a = await start('a'); const leden = [];
    for (const naam of ['voor', 'tijdens']) {
      const lid = goed(await post(a, 'auth/register', { name: 'Geheugen Proef', email: naam + '@rtg.test',
        phone: '+31612340000', password: 'Wachtwoord123', geboortedatum: '1990-05-20' }));
      goed(await post(a, 'fluister', { q: 'onthoud SYNTHETISCH-GEHEIM' }, lid.token));
      leden.push({ naam, token: lid.token, key: 'user-' + lid.state.user.id });
    }
    b = await start('b'); assert.notEqual(a.child.pid, b.child.pid);
    for (const { naam, token, key } of leden) await t.test(naam, async () => {
      const vraag = { q: 'Vertel iets over de kleuren van de zee' };
      assert.equal(goed(await post(b, 'fluister', vraag, token)).antwoord, 'PRIVE-MODELANTWOORD');
      const aantal = model.verzoeken.length;
      if (naam === 'voor') fs.writeFileSync(arm, ''); else pauze = Promise.withResolvers();
      const bezig = post(b, 'fluister', vraag, token); bezig.catch(() => {});
      try {
        await wachtOpWaarde(() => naam === 'voor' ? fs.existsSync(begonnen) : model.verzoeken.length > aantal,
          { ms: 15000, wat: 'Fluister op de gekozen modelgrens' });
        goed(await post(a, 'fluister/vergeet', { wat: 'alles' }, token));
        const gewist = await geheugen(key); assert.deepEqual(gewist.weetjes, []); assert.deepEqual(gewist.gesprek, []);
        fs.writeFileSync(vrij, ''); pauze?.resolve(); pauze = null;
        const uit = await bezig;
        assert.ok([403, 409].includes(uit.status), JSON.stringify(uit));
        assert.doesNotMatch(JSON.stringify(uit.body), /PRIVE|SYNTHETISCH/);
        assert.equal(model.verzoeken.length, aantal + (naam === 'tijdens' ? 1 : 0), 'geen oude verzending of herkansing na wissen');
        assert.deepEqual(await geheugen(key), gewist, 'de oude beurt herstelt geen gewist geheugen');
      } finally { fs.writeFileSync(vrij, ''); fs.rmSync(arm, { force: true }); pauze?.resolve(); pauze = null; await bezig; }
    });
  } finally {
    fs.writeFileSync(vrij, ''); pauze?.resolve(); await stop(a?.child); await stop(b?.child); model.stop();
    await pool.end(); await iso.close(); fs.rmSync(tmp, { recursive: true, force: true });
  }
});
