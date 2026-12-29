/* ============================================================================
   DE LEDENPOORT VAN DE COMMUNICATIE-APP (server/kern/comm/ledenpoort.js).

   De vriendenchat en het bellen weigeren een geblokkeerde en houden de
   9+-tekstpoort aan. Hetzelfde gesprek is via /api/comm/* te beschrijven, en
   daar gold geen van beide. Wat er moet kloppen:

     - de 9+-poort weigert een tekst in /stuur en in /wijzig, voor beide leden;
     - na blokkeren schrijft GEEN van beiden nog in het bestaande gesprek
       (stuur, wijzig, reactie, por, typt), en lezen blijft kunnen;
     - een gewoon bericht tussen verbonden leden gaat ongemoeid door.

   MUTATIE GEZIEN ZAKKEN: in server/routes/member/comm.js de regel
   `poort.schrijf(mij(req), id, req.body.tekst);` weggehaald; de toetsen over
   de tekstpoort en over blokkeren zakten allebei.

   Draai los: node --test test/comm-ledenpoort.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-commpoort-'));
let srv, B, a, b, gid, berichtId;
async function api(pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(B + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
let n = 0;
async function registreer() {
  const u = Date.now().toString(36) + (n++);
  const r = await api('/api/auth/register', { name: 'Poort Lid', email: 'poort' + u + '@x.nl',
    password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 160));
  const con = await api('/api/member/connections', {}, r.body.token);
  return { token: r.body.token, key: con.body.me };
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  B = srv.base;
  a = await registreer(); b = await registreer();
  assert.equal((await api('/api/member/connect', { key: b.key }, a.token)).status, 200);
  assert.equal((await api('/api/member/connect/respond', { key: a.key, action: 'accept' }, b.token)).status, 200);
  const g = await api('/api/comm/begin', { met: b.key }, a.token);
  assert.equal(g.status, 200, JSON.stringify(g.body).slice(0, 160));
  gid = g.body.gesprek.id;
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('een gewoon bericht tussen verbonden leden gaat door', async () => {
  const s = await api('/api/comm/stuur', { id: gid, tekst: 'Tot donderdag.' }, a.token);
  assert.equal(s.status, 200, JSON.stringify(s.body).slice(0, 160));
  const m = s.body.gesprek.berichten.filter((x) => x.tekst === 'Tot donderdag.').pop();
  assert.ok(m && m.id, 'het bericht staat in het gesprek');
  berichtId = m.id;
  assert.equal((await api('/api/comm/stuur', { id: gid, tekst: 'Prima.' }, b.token)).status, 200);
});

test('de 9+-tekstpoort geldt bij versturen en bij wijzigen', async () => {
  const s = await api('/api/comm/stuur', { id: gid, tekst: 'bel me op 0612345678' }, a.token);
  assert.equal(s.status, 400);
  assert.match(s.body.error, /telefoonnummers/);
  const w = await api('/api/comm/wijzig', { id: gid, berichtId, tekst: 'bel me op 0612345678' }, a.token);
  assert.equal(w.status, 400);
  assert.match(w.body.error, /telefoonnummers/);
  const na = await api('/api/comm/gesprek', { id: gid }, b.token);
  assert.ok(!JSON.stringify(na.body).includes('0612345678'), 'de geweigerde tekst is nergens bewaard');
});

test('na blokkeren schrijft geen van beiden nog in het bestaande gesprek', async () => {
  assert.equal((await api('/api/member/block', { key: a.key }, b.token)).status, 200);
  for (const wie of [a, b]) {
    for (const [pad, body] of [
      ['/api/comm/stuur', { id: gid, tekst: 'Ben je er nog?' }],
      ['/api/comm/wijzig', { id: gid, berichtId, tekst: 'Anders.' }],
      ['/api/comm/reactie', { id: gid, berichtId, teken: '+' }],
      ['/api/comm/por', { id: gid }],
      ['/api/comm/typt', { id: gid }],
    ]) {
      const r = await api(pad, body, wie.token);
      assert.equal(r.status, 400, pad + ' moet geweigerd worden');
      assert.equal(r.body.error, 'Dit contact is niet beschikbaar.', pad);
    }
  }
  const lees = await api('/api/comm/gesprek', { id: gid }, b.token);
  assert.equal(lees.status, 200, 'teruglezen blijft kunnen');
  assert.ok(!JSON.stringify(lees.body).includes('Ben je er nog?'));
});
