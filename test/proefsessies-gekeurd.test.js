'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, keurLidGoed } = require('./helper');
const { haalSessies, haalGekeurdProeflid } = require('../scripts/lib/proefsessies');
test('een afzonderlijk gekeurd proeflid opent Vonk; ongekeurd en minderjarig blijven geweigerd',
  { timeout: 60000 }, async () => {
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gekeurd-proeflid-'));
    let srv;
    const opties = { betaaldeTestDatamap: data };
    const api = async (pad, token) => {
      const r = await fetch(srv.base + '/api/' + pad, { method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: '{}' });
      return { status: r.status, body: await r.json() };
    };
    try {
      srv = await startServer({ env: { RTG_DATA_DIR: data, SMTP_URL: '', DATABASE_URL: '', PG_URL: '' } });
      const gewoon = await haalSessies(srv.base, ['lid'], opties);
      assert.deepEqual(gewoon.overgeslagen, []);
      const basis = gewoon.sessies.lid.waarde;
      const gekeurd = await haalGekeurdProeflid(srv.base, opties);
      assert.equal(gekeurd.ok, true, gekeurd.reden);
      const token = gekeurd.sessie.waarde;
      const identiteit = await api('auth/me', basis);
      assert.notEqual((await api('auth/me', token)).body.user.id, identiteit.body.user.id,
        'de keuringsfixture mag het basislid niet opwaarderen');
      assert.equal((await api('verify/status', basis)).body.status, 'pending');
      assert.equal((await api('vonk/selectie', basis)).status, 403);
      assert.equal((await api('verify/status', token)).body.status, 'verified');
      assert.equal((await api('vonk/selectie', token)).status, 200,
        'de werkelijk gekeurde volwassen proefcontext moet Vonk openen');
      const jaar = new Date().getUTCFullYear() - 10;
      await keurLidGoed(srv.base, basis, identiteit.body.user.codename, jaar + '-01-01');
      const kind = await api('vonk/selectie', basis);
      assert.equal(kind.status, 403);
      assert.match(kind.body.error, /18 jaar/);
      const ontbreekt = await haalGekeurdProeflid('http://127.0.0.1:1');
      assert.equal(ontbreekt.ok, false);
      assert.match(ontbreekt.reden, /eigen testdatabase/);
    } finally { if (srv) await stopHard(srv.child); fs.rmSync(data, { recursive: true, force: true }); }
  });
