'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, wachtOpWaarde } = require('./helper');
const url = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!url, 'Schoolgezag tussen processen vereist PostgreSQL');

test('beide leerlingingangen stoppen zonder notificatie na intrekking op een andere PostgreSQL-server', { timeout: 90000 }, async () => {
  const iso = await require('./lib/living-world-pg-database')(url);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-school-ai-bron-'));
  const { Pool } = require('../server/pgwire'), kluis = require('../server/kluis');
  const pool = new Pool({ connectionString: iso.url, max: 1 });
  let pauze, a, b;
  const geheim = require('node:crypto').randomBytes(32).toString('hex');
  const wrapper = path.join(tmp, 'zonder-notify.cjs');
  fs.writeFileSync(wrapper, [
    'const pg = require(' + JSON.stringify(require.resolve('../server/pg')) + '); const maak = pg.maakPg;',
    'pg.maakPg = (...args) => { const p = maak(...args), luister = p.luister; p.luister = () => luister(() => {}); return p; };',
    'require(' + JSON.stringify(require.resolve('../server/server')) + ');'
  ].join('\n'));
  const model = await require('./lib/modelserver')({ antwoord: () => 'SYNTHETISCHE-BIJLES', denkt: () => pauze?.promise });
  const start = naam => startServer({ ...(naam.startsWith('b-') ? { script: wrapper } : {}), env: { DATABASE_URL: iso.url, PG_URL: '', REDIS_URL: '',
    RTG_POLL_MS: '3600000', RTG_STORE: 'postgres', RTG_DEMO: '1', RTG_ENC_KEY: '', RTG_SECRET_KEY: geheim, RTG_BEARER_RING: '', SMTP_URL: '', RTG_DATA_DIR: path.join(tmp, naam), ...model.omgeving } });
  const post = async (server, pad, body) => {
    const r = await fetch(server.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const goed = r => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const gesprekken = async () => {
    const { rows } = await pool.query("SELECT key, val FROM kv WHERE key IN ('foundation','bijles') AND NOT weg ORDER BY key");
    return rows.map(r => { const data = JSON.parse(kluis.ontsleutel(r.val)); return [r.key, r.key === 'foundation' ? data.bijles || {} : data]; });
  };
  try {
    a = await start('a');
    for (const pad of ['/api/foundation/school/bijles/vraag', '/api/rtf/leerling/bijles/vraag']) {
      const g = goed(await post(a, '/api/foundation/gezin/maak', { gezinsnaam: 'Synthetisch', naam: 'Ouder', pin: '1234' }));
      const p = goed(await post(a, '/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token,
        naam: 'Synthetisch kind', rol: 'kind', geboortedatum: '2018-06-01', groep: 'kind' })).profiel;
      const kind = goed(await post(a, '/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: p.id }));
      assert.ok(kind.token, 'profielkeuze leverde geen sessie');
      const { rows } = await pool.query("SELECT val FROM kv WHERE key = 'foundation' AND NOT weg");
      const foundation = JSON.parse(kluis.ontsleutel(rows[0].val));
      const gedeeld = foundation.gezinnen?.[g.code];
      assert.ok(gedeeld?.profielen?.[p.id], 'profiel staat duurzaam in PostgreSQL');
      const h = require('../server/kern/bearercode')({ crypto: require('node:crypto'), namespace: 'foundation.gezinsprofiel' }).hash(kind.token);
      assert.ok((gedeeld.profielen[p.id].sessies || []).some(s => s.code_hash === h), 'uitgegeven sessie staat duurzaam in PostgreSQL');
      b = await start('b-' + model.verzoeken.length);
      const body = { code: g.code, token: kind.token, tekst: 'Wat is een halve cirkel?' };
      assert.equal(goed(await post(b, pad, body)).ai, true, 'positieve controle bereikt echt het lokale model');
      pauze = Promise.withResolvers();
      const aantal = model.verzoeken.length;
      const bezig = post(b, pad, { ...body, tekst: 'Leg de volgende stap uit.' }); bezig.catch(() => {});
      await wachtOpWaarde(() => model.verzoeken.length > aantal, { ms: 15000, wat: 'wachtende leerlingvraag op server B' });
      assert.equal(goed(await post(a, '/api/foundation/gezin/sessie/intrek', { code: g.code, token: kind.token })).gesloten, 1);
      const voor = await gesprekken();
      pauze.resolve(); pauze = null;
      const uit = await bezig;
      assert.equal(uit.status, 403, JSON.stringify(uit));
      assert.equal(JSON.stringify(uit.body).includes('SYNTHETISCHE-BIJLES'), false);
      assert.deepEqual(await gesprekken(), voor, 'ingetrokken vraag of antwoord werd alsnog bewaard');
      await stop(b.child); b = null;
    }
  } finally {
    pauze?.resolve();
    await stop(a?.child); await stop(b?.child); model.stop();
    await pool.end(); await iso.close(); fs.rmSync(tmp, { recursive: true, force: true });
  }
});
