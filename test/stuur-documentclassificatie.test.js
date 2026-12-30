'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-stuur-document-'));
let srv, token, id;
async function api(pad, body = {}, auth = token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: {
    'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {})
  }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
const open = () => api('/api/kantoorpakket/open', { id });
const viaRahul = () => api('/api/member/doe', { pad: '/api/kantoorpakket/open',
  body: { id, classificatie: 'intern', uitgang: 'lijst' } });
test.before(async () => {
  srv = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '', STUN_UIT: '1' } });
  const email = 'stuur-document@voorbeeld.test';
  const reg = await api('/api/auth/register', { name: 'Documenteigenaar', email,
    password: 'geheim123', geboortedatum: '1980-05-05', tier: 'rtg', pasApp: 'rtg' }, null);
  token = reg.body.token; assert.ok(token);
  maakBetaaldRtgTestaccount(TMP, email);
  const gemaakt = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Bestaand werkproduct' });
  assert.equal(gemaakt.status, 200); id = gemaakt.body.id;
  assert.equal((await api('/api/kantoorpakket/bewaar', { id,
    inhoud: { tekst: 'PRIVE-DOCUMENTINHOUD-426' } })).status, 200);
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('Rahul leest toegestane documenten, maar de modeluitgang sluit zodra de eigenaar strikt kiest', async () => {
  for (const classificatie of ['intern', 'vertrouwelijk', 'strikt', 'intern']) {
    assert.equal((await api('/api/kantoorpakket/beheer', { id, classificatie })).status, 200);
    const voor = await open();
    assert.equal(voor.status, 200, 'handmatige toegang voor de eigenaar blijft bestaan');
    const r = await viaRahul();
    if (classificatie === 'strikt') {
      assert.equal(r.status, 403);
      assert.match(r.body.error, /strikt geclassificeerd/);
      assert.ok(!JSON.stringify(r.body).includes('PRIVE-DOCUMENTINHOUD-426'));
      assert.equal(r.body.antwoord, undefined);
    } else {
      assert.equal(r.body.status, 200);
      assert.deepEqual(r.body.antwoord, voor.body);
    }
    assert.deepEqual(await open(), voor, 'de lees- en weigerroute wijzigen het document niet');
  }
});

test('ook formulieruitslagen houden vragen en ingezonden antwoorden binnen de modelgrens', async () => {
  const gemaakt = await api('/api/kantoorpakket/maak', { soort: 'formulier', titel: 'Rondvraag' });
  assert.equal(gemaakt.status, 200);
  const formulier = gemaakt.body.id;
  assert.equal((await api('/api/kantoorpakket/bewaar', { id: formulier,
    inhoud: { wijze: 'anoniem', vragen: [{ soort: 'open', tekst: 'PRIVE-VRAAG-629' }] } })).status, 200);
  assert.equal((await api('/api/kantoorpakket/vul', { id: formulier,
    antwoorden: ['PRIVE-ANTWOORD-629'] })).status, 200);
  const pad = '/api/kantoorpakket/uitslag';
  for (const classificatie of ['intern', 'vertrouwelijk', 'strikt', 'intern']) {
    assert.equal((await api('/api/kantoorpakket/beheer', { id: formulier, classificatie })).status, 200);
    const voor = await api(pad, { id: formulier });
    assert.equal(voor.status, 200);
    assert.equal(voor.body.vragen[0].teksten[0].tekst, 'PRIVE-ANTWOORD-629');
    assert.equal(voor.body.vragen[0].teksten[0].van, undefined, 'anonieme antwoorden blijven anoniem');
    const r = await api('/api/member/doe', { pad, body: { id: formulier, classificatie: 'intern' } });
    if (classificatie === 'strikt') {
      assert.equal(r.status, 403, 'Een strikte formulieruitslag mag niet naar het model.');
      assert.match(r.body.error, /strikt geclassificeerd/);
      assert.doesNotMatch(JSON.stringify(r.body), /PRIVE-(VRAAG|ANTWOORD)-629/);
    } else {
      assert.equal(r.body.status, 200);
      assert.deepEqual(r.body.antwoord, voor.body);
    }
    assert.deepEqual(await api(pad, { id: formulier }), voor);
  }
});
