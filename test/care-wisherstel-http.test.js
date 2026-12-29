'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopNet } = require('./helper');
test('echte leden-HTTP-keten herbevestigt zonder nieuwe weetjes te wissen; zonder sessie geweigerd', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-synthetic-wisherstel-http-'));
  let srv;
  t.after(async () => { if (srv) await stopNet(srv.child); fs.rmSync(dir, { recursive: true, force: true }); });
  srv = await startServer({ env: { RTG_DATA_DIR: dir, RTG_STORE: 'json', SMTP_URL: '', REDIS_URL: '', DATABASE_URL: '', PG_URL: '' } });
  const api = async (pad, body, token) => {
    const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const token = (await api('login', { tier: 'rtg' })).body.token; assert.ok(token);
  assert.equal((await api('fluister/onthoud', { tekst: 'SYNTHETISCH-OUD' }, token)).status, 200);
  const wis = await api('fluister/vergeet', { wat: 'alles' }, token);
  assert.equal(wis.status, 200); assert.match(wis.body.wisOntvangst, /^[0-9a-f-]{36}$/);
  await api('fluister/onthoud', { tekst: 'SYNTHETISCH-NIEUW' }, token);
  const body = { wat: 'bevestig', wisOntvangst: wis.body.wisOntvangst, key: 'NIET-DE-SESSIE' };
  assert.equal((await api('fluister/vergeet', body)).status, 401);
  const r = await api('fluister/vergeet', body, token);
  assert.equal(r.status, 200); assert.deepEqual(r.body, { ok: true, herbevestigd: true });
  const p = await api('fluister/profiel', {}, token);
  assert.deepEqual(p.body.weetjes.map(w => w.tekst), ['SYNTHETISCH-NIEUW']);
  assert.equal(p.body.wisOntvangst, undefined, 'ontvangst niet in gewoon profiel');
});
