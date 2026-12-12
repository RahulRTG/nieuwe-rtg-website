/* Browsermetingen onderscheiden gratis registratie van een expliciete
   bestaande RTG-pas in hun eigen tijdelijke testdatabase. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard } = require('./helper');
const { haalSessies, verbindProeflid, verbindGezinProeflid } = require('../scripts/lib/proefsessies');
test('werkelijke pas, betaalde functie en sociale fixtures; standaardregistratie blijft gratis',
  { timeout: 60000 }, async () => {
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-browser-pas-'));
    let srv;
    const opties = { betaaldeTestDatamap: data };
    const api = async (pad, token) => {
      const r = await fetch(srv.base + '/api/' + pad, { method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: '{}' });
      return { status: r.status, body: await r.json() };
    };
    try {
      srv = await startServer({ env: { RTG_DATA_DIR: data, SMTP_URL: '', DATABASE_URL: '', PG_URL: '' } });
      const gratis = await haalSessies(srv.base, ['lid']);
      assert.deepEqual(gratis.overgeslagen, []);
      assert.equal(gratis.sessies.lid.tier, 'guest');
      assert.equal(gratis.sessies.lid.betaaldeTestfixture, false);
      assert.equal((await api('site/mijn', gratis.sessies.lid.waarde)).status, 403);
      const betaald = await haalSessies(srv.base, ['lid'], opties);
      assert.deepEqual(betaald.overgeslagen, []);
      assert.equal(betaald.sessies.lid.tier, 'rtg');
      assert.equal(betaald.sessies.lid.betaaldeTestfixture, true);
      assert.equal((await api('site/mijn', betaald.sessies.lid.waarde)).status, 200);
      const contact = await verbindProeflid(srv.base, opties);
      assert.equal(contact.ok, true, contact.reden);
      assert.equal((await api('auth/me', contact.token)).body.user.tier, 'rtg');
      assert.equal((await api('auth/me', contact.contactToken)).body.user.tier, 'rtg');
      const gezin = await verbindGezinProeflid(srv.base, opties);
      assert.equal(gezin.ok, true, gezin.reden);
      assert.equal((await api('auth/me', gezin.token)).body.user.tier, 'rtg');
      const fout = await haalSessies(srv.base, ['lid'], { betaaldeTestDatamap: path.join(data, 'bestaat-niet') });
      assert.equal(fout.sessies.lid, undefined);
      assert.equal(fout.overgeslagen.length, 1, 'ontbrekende eigen fixture wordt niet als RTG-pas gerapporteerd');
    } finally { if (srv) await stopHard(srv.child); fs.rmSync(data, { recursive: true, force: true }); }
  });
