/* HET ZAAKCONTRACT HEEFT EEN TERUGWEG: weigeren, intrekken en verlopen, met bericht aan
   wie aan zet is. Voor deze toets kon een medewerker alleen tekenen of zwijgen, en bleef
   een contract voor altijd wachten. Draai: node --test test/zaakcontract-lus.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, stopHard } = require('./helper');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-zaakcontract-')), ZAAK = 'MERIDIAAN';
const env = { SMTP_URL: '', RTG_DATA_DIR: TMP };
let srv, mgr, wer, lid;
const api = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const goed = async (...x) => { const r = await api(...x); assert.equal(r.status, 200, x[0] + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const titels = async (tok) => (await goed('/api/supplier/notifications', {}, tok)).notifications.map(n => n.title);
const maak = async (titel, aan) => (await goed('/api/supplier/contract/maak', { soort: 'personeel', titel,
  tekst: 'De afspraken staan hieronder en gelden voor allebei.', ...aan }, mgr)).contract.ref;
const stand = async (ref, tok) => (await goed('/api/supplier/contracten', {}, tok)).contracten.find(c => c.ref === ref);
const managers = () => api('/api/supplier/login', { code: ZAAK, staffId: 99, pin: '1234' }).then(r => r.body.token);

test.before(async () => {
  srv = await startServer({ env });
  mgr = await managers();
  const n = await goed('/api/supplier/staff/add', { name: 'Zora' }, mgr);
  wer = { id: n.staff.id, pin: n.pin, tok: (await goed('/api/supplier/login', { code: ZAAK, staffId: n.staff.id, pin: n.pin })).token };
  const r = await goed('/api/auth/register', { name: 'Lid Een', email: 'zc@example.test', password: 'Geheim-12345!', phone: '0612345678', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  lid = { tok: r.token, codenaam: (await goed('/api/auth/me', {}, r.token)).user.codename };
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('de medewerker hoort het, weigert met reden, en daarna gaat er niets meer', async () => {
  const ref = await maak('Oproepcontract', { staffId: wer.id });
  assert.ok((await titels(wer.tok)).includes('Contract voor u'));
  assert.equal((await api('/api/supplier/contract/weiger', { ref }, mgr)).status, 404, 'alleen de ontvanger weigert');
  await goed('/api/supplier/contract/weiger', { ref, reden: 'Te weinig uren.' }, wer.tok);
  assert.equal((await api('/api/supplier/contract/weiger', { ref, x: 1 }, wer.tok)).status, 409);
  assert.equal((await titels(mgr)).filter(t => t === 'Contract geweigerd').length, 1);
  const c = await stand(ref, mgr);
  assert.deepEqual([c.status, c.gesloten.reden], ['geweigerd', 'Te weinig uren.']);
  assert.equal((await api('/api/supplier/contract/teken', { ref, naam: 'Zora', akkoord: true }, wer.tok)).status, 409);
  assert.equal((await api('/api/supplier/contract/intrek', { ref }, mgr)).status, 409);
});

test('de zaak trekt een wachtend contract in, maar niet als de ontvanger al tekende', async () => {
  const ref = await maak('Vast contract', { staffId: wer.id });
  assert.equal((await api('/api/supplier/contract/intrek', { ref }, wer.tok)).status, 403);
  await goed('/api/supplier/contract/intrek', { ref }, mgr);
  assert.equal((await api('/api/supplier/contract/intrek', { ref, x: 1 }, mgr)).status, 409);
  assert.equal((await titels(wer.tok)).filter(t => t === 'Contract ingetrokken').length, 1);
  const twee = await maak('Tweede contract', { staffId: wer.id });
  await goed('/api/supplier/contract/teken', { ref: twee, naam: 'Zora', akkoord: true }, wer.tok);
  assert.equal((await api('/api/supplier/contract/intrek', { ref: twee }, mgr)).status, 409);
  await goed('/api/supplier/contract/teken', { ref: twee, naam: 'Directie', akkoord: true }, mgr);
  assert.equal((await stand(twee, wer.tok)).status, 'getekend');
});

test('een contract waar niemand op reageert, verloopt; het lid kan dan niet meer tekenen', async () => {
  const ref = await maak('Blijft liggen', { staffId: wer.id });
  assert.ok(lid.codenaam, 'het lid heeft een codenaam');
  const vanLid = await maak('Voor het lid', { codenaam: lid.codenaam });
  assert.equal((await goed('/api/contracten/mijn', {}, lid.tok)).contracten[0].status, 'wacht');
  await new Promise(r => setTimeout(r, 1500));
  await stopHard(srv.child);
  srv = await startServer({ env: { ...env, RTG_KLOK: '+31d' } });
  mgr = await managers();
  assert.equal((await stand(ref, mgr)).status, 'verlopen');
  const r = await api('/api/supplier/contract/teken', { ref, naam: 'Directie', akkoord: true }, mgr);
  assert.equal(r.status, 409); assert.match(r.body.error, /verlopen/);
  lid.tok = (await goed('/api/auth/login', { login: 'zc@example.test', password: 'Geheim-12345!' })).token;
  assert.equal((await goed('/api/contracten/mijn', {}, lid.tok)).contracten[0].status, 'verlopen');
  assert.equal((await api('/api/contract/teken', { ref: vanLid, naam: 'Lid', akkoord: true }, lid.tok)).status, 409);
});
