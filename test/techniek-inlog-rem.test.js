/* Regressietest N40: /api/techniek/inloggen gebruikt maakWachtwoordRem,
   normaliseert witruimte, lekt geen plaintext login in de beveiligingsmelding
   en staat in INLOG_PADEN. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isInlogPad, INLOG_PADEN } = require('../server/middleware/remmen');
const maakTechniekInlog = require('../server/routes/techniek/inlog');

test('N40: /api/techniek/inloggen staat op INLOG_PADEN', () => {
  assert.ok(INLOG_PADEN.includes('/api/techniek/inloggen'));
  assert.equal(isInlogPad('/api/techniek/inloggen'), true);
  assert.equal(isInlogPad('/api/techniek/inloggen/'), true);
});

test('N40: witruimte op login opent geen verse emmer en melding bevat geen plaintext e-mail', async () => {
  const routes = {};
  const meldingen = [];
  const loginFails = new Map();
  const app = { post: (p, fn) => { routes[p] = fn; } };
  const tooManyTries = (res, k) => {
    const r = loginFails.get(k);
    if (r && r.until > Date.now()) { res.status(429).json({ error: 'te veel' }); return true; }
    return false;
  };
  const noteFailedTry = (k, ip, max = 10) => {
    const r = loginFails.get(k) || { n: 0, until: 0 };
    r.n += 1;
    if (r.n >= max) r.until = Date.now() + 60_000;
    loginFails.set(k, r);
  };
  const accounts = {
    isActief: () => true,
    findByLogin: () => null,
    verifyPassword: async () => false,
    verifyActionToken: () => null
  };
  const beveilig = { meld: (soort, ernst, tekst) => meldingen.push({ soort, ernst, tekst }) };
  const tweefactor = { rem: { dicht: () => false, mis: () => {}, gelukt: () => {} }, standVan: () => ({ aan: false }), toets: () => ({ ok: false }) };

  maakTechniekInlog({
    app, accounts, beveilig, magInzien: () => false, isEigenaar: () => false,
    tooManyTries, noteFailedTry, loginFails, kern: { tweefactor }
  });

  const roep = async (login) => {
    let status = 200;
    let body = null;
    const res = { status: (c) => { status = c; return res; }, json: (d) => { body = d; return res; } };
    await routes['/api/techniek/inloggen']({ ip: '1.2.3.4', body: { login, wachtwoord: 'fout' } }, res);
    return { status, body };
  };

  for (let i = 0; i < 10; i++) {
    const r = await roep(' '.repeat(i) + 'Eigenaar@Voorbeeld.nl' + ' '.repeat(i % 3));
    assert.equal(r.status, 401);
  }
  const elfde = await roep('eigenaar@voorbeeld.nl');
  assert.equal(elfde.status, 429, 'witruimte-/hoofdlettervariant mag geen nieuwe emmer openen');
  assert.ok(meldingen.length >= 1);
  for (const m of meldingen) {
    assert.equal(/eigenaar@voorbeeld\.nl/i.test(m.tekst), false, 'plaintext e-mail mag niet in melding staan');
  }
});
