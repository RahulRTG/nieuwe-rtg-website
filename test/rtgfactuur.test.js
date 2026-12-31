/* EEN FACTUUR VAN RTG AAN EEN ZAAK AFBOEKEN (rand van 30 december 2026).

   Het kantoor ziet het geld op het afschrift en boekt af: op naam, met reden, langs de
   afwikkeling van de factuur zelf. Twee klikken boeken een keer; een vergissing is te
   herstellen; de zaak, een vreemde of de gedeelde code kan het niet. Echte routes.
   Draai: node --test test/rtgfactuur.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, kantoorAlsPersoon } = require('./helper');
const { rtgLoonfactuur } = require('./lib/rtgfactuur-fixture');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-rtgfactuur-'));
let srv, h;
const api = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const goed = async (...x) => { const r = await api(...x); assert.equal(r.status, 200, x[0] + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const open = async (tok) => (await goed('/api/office/pay/rtgfactuur/open', {}, tok || h.kantoor)).facturen;
const boek = (b, tok) => api('/api/office/pay/rtgfactuur', b, tok || h.kantoor);
const bijZaak = async () => (await goed('/api/supplier/facturen/mijn', {}, h.zaak)).gekocht.find(f => f.id === h.factuur.id);
const titels = async (t) => (await goed('/api/supplier/notifications', {}, h.zaak)).notifications.filter(n => n.title === t).length;

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'RTGF-1' } });
  h = await rtgLoonfactuur(srv.base, goed, await kantoorAlsPersoon(srv.base));
});
test.after(async () => { await stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('alleen het kantoor op naam, met reden, datum en kenmerk, en het bedrag van nu', async () => {
  const rij = (await open()).find(f => f.id === h.factuur.id);
  assert.deepEqual([rij.openCenten, rij.zaak, rij.voldaan], [605, h.code, null]);
  assert.deepEqual(await open(), await open(), 'lezen verandert niets');
  const b = { factuurId: rij.id, wat: 'voldaan', centen: 605, datum: '2026-01-05', kenmerk: 'AFS-1', reden: 'Staat op het afschrift' };
  assert.equal((await boek(b, h.zaak)).status, 401, 'de zaak boekt haar eigen schuld niet af');
  assert.equal((await api('/api/office/pay/rtgfactuur', b)).status, 401);
  const gedeeld = (await goed('/api/office/login', { code: 'RTGF-1' })).token;
  assert.equal((await boek(b, gedeeld)).status, 403, 'de gedeelde code is niemand');
  assert.equal((await boek({ ...b, reden: '' })).status, 400);
  assert.equal((await boek({ ...b, kenmerk: '' })).status, 400);
  assert.equal((await boek({ ...b, datum: '2999-01-01' })).status, 400);
  assert.equal((await boek({ ...b, centen: 604 })).status, 409, 'een ander bedrag dan op het scherm');
  assert.equal((await boek({ ...b, factuurId: 'f-bestaat-niet' })).status, 404);
  assert.equal((await bijZaak()).betaald, false);
  assert.equal(await titels('Factuur van RTG voldaan'), 0);
});

test('een factuur van een andere verkoper raakt het kantoor niet aan', async () => {
  const f = (await goed('/api/supplier/facturen/maak', { koperNaam: 'Klant', regels: [{ omschrijving: 'Uur', aantal: 1, stuk: 50, btw: 21 }] }, h.zaak)).factuur;
  assert.equal((await open()).some(x => x.id === f.id), false);
  assert.equal((await boek({ factuurId: f.id, wat: 'voldaan', centen: 5000, datum: '2026-01-05', kenmerk: 'X', reden: 'poging' })).status, 404);
});

test('twee klikken boeken een keer; de zaak hoort het en ziet hem voldaan', async () => {
  const b = { factuurId: h.factuur.id, wat: 'voldaan', centen: 605, datum: '2026-01-05', kenmerk: 'AFS-1', reden: 'Staat op het afschrift' };
  const twee = await Promise.all([1, 2].map(x => boek({ ...b, x })));
  assert.deepEqual(twee.map(r => r.status), [200, 200]);
  assert.equal(twee.filter(r => r.body.herhaald).length, 1);
  assert.equal((await bijZaak()).betaald, true);
  assert.equal(await titels('Factuur van RTG voldaan'), 1);
  const rij = (await open()).find(f => f.id === h.factuur.id);
  assert.deepEqual([rij.openCenten, rij.voldaan.kenmerk, rij.voldaan.reden], [0, 'AFS-1', 'Staat op het afschrift']);
  assert.ok(rij.voldaan.door, 'er staat wie het deed');
  assert.doesNotMatch(JSON.stringify(rij), /@/, 'geen adres');
});

test('een vergissing is te herstellen, en daarna kan hij opnieuw worden afgeboekt', async () => {
  const terug = { factuurId: h.factuur.id, wat: 'herstel', reden: 'Verkeerde zaak' };
  const twee = await Promise.all([1, 2].map(x => boek({ ...terug, x })));
  assert.deepEqual([twee.map(r => r.status), twee.filter(r => r.body.herhaald).length], [[200, 200], 1]);
  assert.equal((await bijZaak()).betaald, false);
  assert.equal(await titels('Factuur van RTG staat weer open'), 1);
  assert.equal((await boek({ factuurId: h.factuur.id, wat: 'voldaan', centen: 605, datum: '2026-01-06', kenmerk: 'AFS-2', reden: 'Nu wel' })).body.centen, 605);
  assert.equal((await bijZaak()).betaald, true);
});

test('wie zelf bij de zaak werkt, boekt haar factuur niet af', async () => {
  const n = await goed('/api/supplier/staff/add', { name: 'Kantoor Mens', role: 'staff', func: 'Hulp' }, h.zaak);
  await goed('/api/account/koppel', { soort: 'personeel', code: h.code, staffId: n.staff.id, pin: n.pin }, h.eigenaarLid);
  const r = await boek({ factuurId: h.factuur.id, wat: 'herstel', reden: 'toch niet' });
  assert.equal(r.status, 403);
  assert.match(r.body.error, /werkt zelf bij deze zaak/);
});
