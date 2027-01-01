/* DE GELDCODE OP TWEE SERVERS MET EEN DATABASE (server/kern/pay/geldcode.js). Het lid wist zich op de
   ene server; daarna halen twee accounts het geld tegelijk op, elk op een eigen server.

   Draai: DATABASE_URL=postgres://... node --test test/geldcode.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, wachtOpWaarde } = require('./helper');
const BRON = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!BRON, 'DATABASE_URL ontbreekt; twee servers op een saldo vragen PostgreSQL');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('twee servers, een code: het geld komt precies een keer over', { skip: !BRON }, async () => {
  const pg = await require('./lib/living-world-pg-database')(BRON), mappen = [], servers = [];
  const api = async (srv, pad, body, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(body || {}),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  try {
    for (let i = 0; i < 2; i++) {
      mappen.push(fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-geldcode-pg-')));
      servers.push(await startServer({ env: { DATABASE_URL: pg.url, PG_URL: '', REDIS_URL: '', SMTP_URL: '', RTG_STORE: 'postgres', RTG_AI_UIT: '1', RTG_DATA_DIR: mappen[i] } }));
    }
    let n = 0;
    const lid = async srv => {
      const r = await api(srv, '/api/auth/register', { name: 'Geldcode ' + ++n, email: 'gcpg' + Date.now() + n + '@toets.example', password: 'geheim123', geboortedatum: '1985-05-05', tier: 'rtg' });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal((await api(srv, '/api/verify/upload', { image: PNG }, r.body.token)).status, 200);
      return r.body.token;
    };
    const saldo = async (srv, token) => (await api(srv, '/api/pay/overzicht', {}, token)).body.saldo;
    const [een, twee] = servers, weg = await lid(een), a = await lid(een), b = await lid(twee);
    assert.equal((await api(een, '/api/pay/oplaad', { centen: 5150, idem: 'pg' }, weg)).status, 200);
    const code = (await api(een, '/api/privacy/delete', {}, weg)).body.geldcode;
    assert.equal((await api(een, '/api/privacy/delete', { geldGezien: true, geldcode: code }, weg)).status, 200);

    const uit = await Promise.all([api(een, '/api/pay/geldcode', { code }, a), api(twee, '/api/pay/geldcode', { code }, b)]);
    const samen = await wachtOpWaarde(async () => { const s = [await saldo(een, a), await saldo(twee, b)]; return s[0] + s[1] === 5150 && s; },
      { ms: 20000, wat: 'het hele bedrag op een van beide: ' + JSON.stringify(uit) });
    assert.ok(samen.includes(5150) && samen.includes(0), JSON.stringify(samen));
    assert.equal(uit.filter(r => r.status === 200).length, 1, JSON.stringify(uit));
    // nog eens: er staat niets meer, op geen van beide servers
    for (const [srv, t] of [[een, a], [twee, b]]) assert.equal((await api(srv, '/api/pay/geldcode', { code }, t)).status, 409);
    assert.equal(await saldo(een, a) + await saldo(twee, b), 5150);
  } finally {
    for (const s of servers) await stop(s.child);
    for (const m of mappen) fs.rmSync(m, { recursive: true, force: true });
    await pg.close();
  }
});
