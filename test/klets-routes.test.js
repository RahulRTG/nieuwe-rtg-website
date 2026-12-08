/* ============================================================================
   HET SALONGESPREK OVER DE ROUTES: /api/klets/zet, /api/klets/start en
   /api/klets/gesprek.

   test/klets.test.js toetst de drie sloten in het proces op een nagebouwde db.
   Over de route komen de sleutels uit de SESSIE en de vriendschap uit de echte
   vriendenlaag, en dat is wat hier wordt vastgelegd:

     - alleen tussen verbonden leden, en alleen als BEIDEN het aan hebben;
     - de ander leest hetzelfde gesprek, met "mij" vanuit zijn eigen kant;
     - een derde vindt het gesprek niet, en gasten komen er niet in;
     - zonder model (geen AI-sleutel) verzint hij geen "echt" gesprek.

   MUTATIE GEZIEN ZAKKEN: in server/kern/kletspraat/index.js de regel
   `if (!kletsAan(vriend)) return ...` weggehaald; de toets zakte op "de ander
   heeft het nog niet aan".

   Draai los: node --test test/klets-routes.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('node:http');
const { startServer, stop } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kletsroutes-'));
let srv, B, a, b, derde, gast, provider, modelBeurten = '';
async function api(pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(B + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
let n = 0;
async function registreer() {
  const u = Date.now().toString(36) + (n++);
  const r = await api('/api/auth/register', { name: 'Klets Lid', email: 'klets' + u + '@x.nl',
    password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 160));
  const con = await api('/api/member/connections', {}, r.body.token);
  return { token: r.body.token, key: con.body.me };
}

test.before(async () => {
  provider = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: modelBeurten }, finish_reason: 'stop' }] }));
    });
  });
  await new Promise(resolve => provider.listen(0, '127.0.0.1', resolve));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP,
    RTG_AI_UIT: '0', RTG_EXTERNE_AI_UIT: '1', ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '',
    GEMINI_API_KEY: '', GOOGLE_API_KEY: '', LOCAL_AI_URL: 'http://127.0.0.1:' + provider.address().port,
    LOCAL_AI_MODEL: 'klets-teststub', LOCAL_AI_CONTEXT: '32768' } });
  B = srv.base;
  a = await registreer(); b = await registreer(); derde = await registreer();
  assert.equal((await api('/api/member/connect', { key: b.key }, a.token)).status, 200);
  assert.equal((await api('/api/member/connect/respond', { key: a.key, action: 'accept' }, b.token)).status, 200);
  gast = (await api('/api/login', { tier: 'guest' })).body.token;
});
test.after(async () => {
  await stop(srv && srv.child);
  if (provider) await new Promise(resolve => provider.close(resolve));
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('alleen tussen vrienden die het allebei aan hebben', async () => {
  for (const pad of ['/api/klets/zet', '/api/klets/start', '/api/klets/gesprek']) {
    assert.equal((await api(pad, { aan: true, vriend: a.key, id: 'x' }, gast)).status, 403, pad + ': gasten niet');
    assert.equal((await api(pad, { aan: true }, null)).status, 401, pad + ': zonder sessie niet');
  }
  const zet = await api('/api/klets/zet', { aan: true }, a.token);
  assert.equal(zet.status, 200);
  assert.equal(zet.body.aan, true);
  assert.equal((await api('/api/klets', {}, a.token)).body.aan, true, 'de schakelaar is bewaard');

  const nogNiet = await api('/api/klets/start', { vriend: b.key }, a.token);
  assert.equal(nogNiet.status, 403, 'de ander heeft het nog niet aan');
  assert.match(nogNiet.body.error, /niet\) aan staan|nog\) niet aan/);

  await api('/api/klets/zet', { aan: true }, derde.token);
  assert.equal((await api('/api/klets/start', { vriend: derde.key }, a.token)).status, 403, 'geen vrienden, geen gesprek');
  assert.equal((await api('/api/klets/start', { vriend: a.key }, a.token)).status, 400, 'niet met jezelf');
});

test('het gesprek is van hen tweeen: beiden lezen het, ieder vanuit de eigen kant, een derde niet', async () => {
  await api('/api/klets/zet', { aan: true }, a.token);
  await api('/api/klets/zet', { aan: true }, b.token);
  const g = await api('/api/klets/start', { vriend: b.key }, a.token);
  assert.equal(g.status, 200, JSON.stringify(g.body).slice(0, 200));
  assert.equal(g.body.echt, false, 'zonder model geen echt gesprek');
  assert.deepEqual(g.body.beurten, []);
  assert.equal(g.body.handmatig, true);
  assert.match(g.body.noot, /geen gesprek/);

  const bijB = await api('/api/klets/gesprek', { id: g.body.id }, b.token);
  assert.equal(bijB.status, 404, 'de handmatige kaart is geen opgeslagen gesprek');
  assert.equal((await api('/api/klets/gesprek', { id: g.body.id }, derde.token)).status, 404, 'een derde vindt het niet');

  // Nu dezelfde route met een gecontroleerd stubantwoord: een altijd lege
  // gesprekslezer mag deze privacy- en bewaarproef niet kunnen laten slagen.
  modelBeurten = JSON.stringify(Array.from({ length: 6 }, (_, i) => ({
    wie: i % 2 ? 'b' : 'a', tekst: 'Gecontroleerde testbeurt ' + i + '.'
  })));
  const gevuld = await api('/api/klets/start', { vriend: b.key }, a.token);
  assert.equal(gevuld.status, 200);
  assert.equal(gevuld.body.echt, true);
  assert.equal(gevuld.body.beurten.length, 6);
  const eigen = await api('/api/klets/gesprek', { id: gevuld.body.id }, a.token);
  const ander = await api('/api/klets/gesprek', { id: gevuld.body.id }, b.token);
  assert.equal(eigen.status, 200);
  assert.equal(ander.status, 200);
  assert.deepEqual(eigen.body.beurten.map(x => x.tekst), gevuld.body.beurten.map(x => x.tekst));
  assert.deepEqual(ander.body.beurten.map(x => x.tekst), gevuld.body.beurten.map(x => x.tekst));
  assert.deepEqual(eigen.body.beurten.map(x => x.mij), [true, false, true, false, true, false]);
  assert.deepEqual(ander.body.beurten.map(x => x.mij), [false, true, false, true, false, true]);
  assert.equal((await api('/api/klets/gesprek', { id: gevuld.body.id }, derde.token)).status, 404,
    'een derde krijgt ook een werkelijk gevuld gesprek niet');

  // uitzetten sluit de deur voor een volgend gesprek
  assert.equal((await api('/api/klets/zet', { aan: false }, b.token)).body.aan, false);
  assert.equal((await api('/api/klets/start', { vriend: a.key }, b.token)).status, 403, 'wie uit staat, start niets');
});
