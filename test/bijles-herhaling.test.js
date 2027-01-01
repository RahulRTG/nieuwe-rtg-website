'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { startServer, stop } = require('./helper');
const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bijles-herhaling-'));
let srv, provider, oproepen = 0;
async function post(pad, body, headers = {}) {
  const r = await fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
test.before(async () => {
  provider = http.createServer((req, res) => {
    req.resume(); req.on('end', () => {
      oproepen++;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: 'Eigen uitleg ' + oproepen }, finish_reason: 'stop' }] }));
    });
  });
  await new Promise(r => provider.listen(0, '127.0.0.1', r));
  srv = await startServer({ env: { RTG_DATA_DIR: map, SMTP_URL: '', RTG_AI_UIT: '0',
    RTG_EXTERNE_AI_UIT: '1', ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', GEMINI_API_KEY: '', GOOGLE_API_KEY: '',
    LOCAL_AI_URL: 'http://127.0.0.1:' + provider.address().port, LOCAL_AI_MODEL: 'bijles-herhaling' } });
});
test.after(async () => {
  await stop(srv && srv.child);
  if (provider) await new Promise(r => provider.close(r));
  fs.rmSync(map, { recursive: true, force: true });
});
for (const wereld of ['lid', 'gezin']) test(wereld + ': iedere vraagherhaling toetst actuele toegang', async () => {
  let body = {}, headers = {}, vraagpad, gesprekpad, intrekpad;
  if (wereld === 'lid') {
    const r = await post('/api/auth/register', { name: 'Bijles Proef', email: 'bijles-herhaal@example.test',
      phone: '0612345678', password: 'Bijlesproef123!', geboortedatum: '1990-01-15', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' });
    assert.equal(r.status, 200);
    headers.Authorization = 'Bearer ' + r.body.token;
    vraagpad = '/api/bijles/vraag'; gesprekpad = '/api/bijles/gesprek'; intrekpad = '/api/logout';
  } else {
    const r = await post('/api/foundation/gezin/maak', { gezinsnaam: 'Bijles Proef', naam: 'Ouder', pin: '1234' });
    assert.equal(r.status, 200);
    body = { code: r.body.code, token: r.body.token };
    vraagpad = '/api/foundation/school/bijles/vraag'; gesprekpad = '/api/foundation/school/bijles/gesprek';
    intrekpad = '/api/foundation/gezin/sessie/intrek';
  }
  const herhaal = [];
  for (const vorm of ['idem', 'idempotentieSleutel', 'idempotencyKey', 'header']) {
    const sleutel = 'bijles-vraag-' + vorm;
    const b = { ...body, tekst: 'Hoe tel ik op? ' + vorm, ...(vorm === 'header' ? {} : { [vorm]: sleutel }) };
    const h = { ...headers, ...(vorm === 'header' ? { 'Idempotency-Key': sleutel } : {}) };
    const voor = oproepen;
    const a = await post(vraagpad, b, h);
    assert.equal(a.status, 200); assert.equal(a.body.ai, true);
    const opnieuw = await post(vraagpad, b, h);
    const { herhaald, ...antwoord } = opnieuw.body;
    assert.equal(opnieuw.status, a.status); assert.deepEqual(antwoord, a.body);
    assert.equal(oproepen, voor + 1, 'herhaling maakt geen tweede modelbeurt');
    assert.equal((await post(vraagpad, { ...b, tekst: 'Een andere vraag' }, h)).status, 409);
    herhaal.push(() => post(vraagpad, b, h));
  }
  const gesprek = await post(gesprekpad, body, headers);
  assert.equal(gesprek.body.beurten.length, 8);
  assert.ok(gesprek.body.beurten.every(b => Object.keys(b).sort().join(',') === 'at,rol,tekst'));
  assert.equal((await post(intrekpad, body, headers)).status, 200);
  for (const opnieuw of herhaal) {
    const r = await opnieuw();
    assert.equal(r.status, wereld === 'lid' ? 401 : 403);
    assert.equal(r.body.text, undefined);
  }
});
