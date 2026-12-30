/* EEN REM VOOR ELKE DEUR DIE BINNEN EEN SESSIE HET WACHTWOORD VRAAGT
   (N13 en N43 van de V1-audit).

   Gemeten op een echte server, want de fout zat in de bedrading: de rem bestond
   al bij de herbevestiging en hing niet aan de andere deuren. De brontoets
   onderaan houdt een nieuwe deur tegen die weer zelf gaat vergelijken.

   Draai: node --test test/wachtwoordbevestiging.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');
const { maakWachtwoordBevestiging } = require('../server/kern/identiteit/wachtwoordbevestiging');

const DEUREN = [
  ['/api/mijn/tweefactor/begin', {}],
  ['/api/mijn/tweefactor/codes', { code: '000000' }],
  ['/api/mijn/tweefactor/uit', { code: '000000' }],
  ['/api/mijn/herstelkanaal/telefoon', { telefoon: '0612345678' }],
  ['/api/mijn/herstelkanaal/email', { email: 'nieuw@voorbeeld.nl' }],
  ['/api/auth/password', { nieuw: 'nieuwgeheim123' }]
];

test('elke deur telt op dezelfde emmer: na tien gokken zijn ze allemaal dicht, ook voor het juiste wachtwoord', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wwbevestig-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  try {
    const post = async (pad, body, token) => {
      const r = await fetch(base + pad, { method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify(body) });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    const lid = async (n) => {
      const email = 'rem' + n + '@voorbeeld.nl';
      const r = await post('/api/auth/register', { name: 'Remmer ' + n, email, phone: '061111111' + n,
        password: 'geheim12345', geboortedatum: '1990-03-03', tier: 'rtg', pasApp: 'rtg' });
      assert.ok(r.body.token, JSON.stringify(r.body).slice(0, 200));
      return { email, token: r.body.token };
    };
    const a = await lid(1), b = await lid(2);

    for (let i = 0; i < 12; i++) {
      const [pad, body] = DEUREN[i % DEUREN.length];
      assert.equal((await post(pad, { ...body, huidig: '' }, a.token)).status, 403, 'een leeg veld is geen gok: ' + pad);
    }
    for (let i = 0; i < 10; i++) {
      const [pad, body] = DEUREN[i % DEUREN.length];
      assert.equal((await post(pad, { ...body, huidig: 'fout' + i }, a.token)).status, 403, 'gok ' + i + ' op ' + pad);
    }
    for (const [pad, body] of DEUREN) {
      assert.equal((await post(pad, { ...body, huidig: 'geheim12345' }, a.token)).status, 429, pad + ' hoort dicht te zijn');
    }
    assert.equal((await post('/api/mijn/tweefactor/begin', { huidig: 'geheim12345' }, b.token)).status, 200,
      'een ander account merkt er niets van');
    const inlog = await post('/api/auth/login', { email: a.email, password: 'geheim12345', pasApp: 'rtg' });
    assert.equal(inlog.status, 200, 'de voordeur blijft open voor de echte houder');
    assert.equal((await post('/api/mijn/sessies/sluit-overige', {}, inlog.body.token)).status, 200, 'en die kan de dief eruit zetten');
    assert.equal((await post('/api/mijn/sessies', {}, a.token)).status, 401);
  } finally {
    await stop(child);
    fs.rmSync(TMP, { recursive: true, force: true });
  }
});

const antwoord = () => { const r = { code: null }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; return r; };

test('een golf tegelijk gaat niet langs de grens, en een omgevallen controle telt niet', async () => {
  const fails = new Map();
  let gekeken = 0;
  const w = maakWachtwoordBevestiging({
    accounts: { verifyPassword: async (pw) => { gekeken++; await new Promise((r) => setTimeout(r, 5)); if (pw === 'stuk') throw new Error('x'); return false; } },
    tooManyTries: () => false,
    noteFailedTry: (k) => { const f = fails.get(k) || { n: 0 }; f.n++; fails.set(k, f); },
    loginFails: fails
  });
  const u = { id: 'golf', password_hash: 'h' };
  const r = await Promise.all(Array.from({ length: 40 }, () => w.toets({ ip: '1' }, antwoord(), u, 'gok')));
  assert.equal(gekeken, 10, 'er zijn er tien nagekeken en niet veertig');
  assert.equal(r.filter((x) => x.verstuurd).length, 30);
  const v = { id: 'stuk', password_hash: 'h' };
  for (let i = 0; i < 12; i++) assert.equal((await w.toets({ ip: '1' }, antwoord(), v, 'stuk')).status, 503);
  assert.equal(fails.has('herbevestig:stuk'), false, 'een storing is geen fout wachtwoord');
});

/* Wie een wachtwoord zelf vergelijkt, staat hier met de rem die hij dan wel
   heeft. Een nieuwe deur die niet in de lijst staat, laat deze toets zakken. */
test('geen route vergelijkt een wachtwoord buiten een gedeelde rem', () => {
  const EIGEN_REM = {
    'server/routes/auth/inlog.js': 'maakWachtwoordRem',
    'server/routes/supplier/werving/personeel-aanmelden.js': 'maakWachtwoordRem',
    'server/routes/supplier/pda/posities-inlog.js': 'maakWachtwoordRem',
    'server/routes/techniek/inlog.js': 'maakWachtwoordRem'
  };
  const wortel = path.join(__dirname, '..');
  const gevonden = [];
  const loop = (map) => { for (const e of fs.readdirSync(map, { withFileTypes: true })) {
    const vol = path.join(map, e.name);
    if (e.isDirectory()) loop(vol);
    else if (e.name.endsWith('.js') && /\bverifyPassword\(/.test(fs.readFileSync(vol, 'utf8'))) gevonden.push(path.relative(wortel, vol));
  } };
  loop(path.join(wortel, 'server', 'routes'));
  assert.deepEqual(gevonden.sort(), Object.keys(EIGEN_REM).sort());
  for (const [f, rem] of Object.entries(EIGEN_REM)) assert.ok(fs.readFileSync(path.join(wortel, f), 'utf8').includes(rem), f);
});
