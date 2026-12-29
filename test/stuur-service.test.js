/* Eigen hulpvragen via Rahul: echte domeinlezingen, accountisolatie en de
   klantprojectie blijven gelijk aan handmatige bediening. Een werkelijk
   kantoorantwoord blijft na nette herstart leesbaar. Geen algemene duurzame
   agenttaak, stroomuitvalgarantie of nieuwe menselijke overdracht geclaimd. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stopNet, kantoorAlsPersoon } = require('./helper');
const { beleidVoor, NIVEAUS } = require('../server/kern/stuur/beleid');
const { resolveer } = require('../server/kern/stuur/resolver');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-stuur-service-'));
const env = { RTG_DATA_DIR: TMP, SMTP_URL: '', OFFICE_CODE: 'RTG-OFFICE' };
const LIJST = '/api/service/mijn', ZAAK = '/api/service/zaak';
let srv, lid, ander, kantoor, id;
async function api(pad, body = {}, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: {
    'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
  }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
const doe = (token, pad, body = {}) => api('/api/member/doe', { pad, body }, token);
const identiteit = n => ({ name: 'Service ' + n, email: 'stuur-service-' + n + '@voorbeeld.test',
  password: 'geheim123', geboortedatum: '1990-01-01', pasApp: 'rtg' });
test.before(async () => {
  srv = await startServer({ env });
  lid = (await api('/api/auth/register', identiteit('eigen'))).body.token;
  ander = (await api('/api/auth/register', identiteit('ander'))).body.token;
  assert.ok(lid && ander);
  kantoor = await kantoorAlsPersoon(srv.base);
  const r = await api('/api/service/open', { onderwerp: 'bestelling', titel: 'Mijn levering ontbreekt',
    tekst: 'De levering is nog niet aangekomen.' }, lid);
  assert.equal(r.status, 200);
  id = r.body.zaak.id;
  assert.ok(id);
});
test.after(async () => { if (srv) await stopNet(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('eigen servicelezingen zijn vindbaar; beslissingen en supportmachtigingen blijven gesloten', async () => {
  for (const pad of [LIJST, ZAAK]) {
    assert.equal(beleidVoor(pad, 'member').niveau, NIVEAUS.lezen,
      'Rahul moet de bestaande eigen serviceprojectie kunnen lezen.');
    for (const rol of ['supplier', 'staff', 'office'])
      assert.equal(beleidVoor(pad, rol).niveau, NIVEAUS.verboden);
  }
  const kaart = (await api('/api/member/doe/kaart', {}, lid)).body.paden;
  for (const pad of [LIJST, ZAAK]) assert.ok(kaart.includes(pad));
  const selectie = resolveer('Toon mijn hulpvragen bij de klantenservice', kaart);
  assert.ok(selectie.paden.includes(LIJST));
  for (const pad of ['/api/service/open', '/api/service/bericht', '/api/service/mens',
    '/api/service/bevestig', '/api/service/bevestiging/toon', '/api/service/weiger']) {
    assert.equal((await doe(lid, pad, { id })).status, 403, pad);
  }
});

test('Rahul leest dezelfde klantprojectie zonder interne triage of verandering', async () => {
  const voor = (await api(ZAAK, { id }, lid)).body.zaak;
  const lijst = await doe(lid, LIJST, { melder: 'vervalst', tier: 'business' });
  assert.equal(lijst.body.status, 200);
  assert.ok(lijst.body.antwoord.zaken.some(z => z.id === id));
  const via = await doe(lid, ZAAK, { id });
  assert.equal(via.body.status, 200);
  assert.equal(via.body.ok, true);
  const z = via.body.antwoord.zaak;
  for (const veld of ['melder', 'team', 'eigenaar', 'rahul', 'prioriteitOpbouw', 'koppelingenLijst'])
    assert.equal(Object.hasOwn(z, veld), false, veld);
  assert.deepEqual(z.tijdlijn, voor.tijdlijn);
  assert.equal(z.stand, voor.stand);
  assert.deepEqual((await api(ZAAK, { id }, lid)).body.zaak.tijdlijn, voor.tijdlijn);
});

test('andere accounts en vervalste context openen geen servicezaak', async () => {
  const vreemd = await doe(ander, ZAAK, { id, melder: 'eigen', tier: 'business', wereld: 'office' });
  const ontbreekt = await doe(ander, ZAAK, { id: 'SUP-ONBEKEND' });
  assert.equal(vreemd.body.status, 404);
  assert.deepEqual(vreemd.body.antwoord, ontbreekt.body.antwoord);
  assert.deepEqual((await doe(ander, LIJST, { id })).body.antwoord.zaken, []);
  assert.equal((await doe(null, ZAAK, { id })).status, 401);
});

test('menselijke opvolging blijft via Rahul leesbaar na een nette serverherstart', async () => {
  const antwoord = 'Wij onderzoeken de ontbrekende levering; deze is nog niet opgelost.';
  assert.equal((await api('/api/office/service/bericht', { id, tekst: antwoord }, kantoor)).status, 200);
  const voor = (await api(ZAAK, { id }, lid)).body.zaak;
  assert.ok(voor.tijdlijn.some(r => r.tekst === antwoord && r.van === 'mens'));
  await stopNet(srv.child);
  assert.notEqual(srv.child.signalCode, 'SIGKILL', 'De herstartproef vereist een nette stop.');
  srv = null;
  srv = await startServer({ env });
  lid = (await api('/api/auth/login', identiteit('eigen'))).body.token;
  ander = (await api('/api/auth/login', identiteit('ander'))).body.token;
  assert.ok(lid && ander, 'Na herstart opnieuw geauthenticeerd.');
  const via = await doe(lid, ZAAK, { id });
  assert.equal(via.body.status, 200);
  assert.deepEqual(via.body.antwoord.zaak.tijdlijn, voor.tijdlijn);
  assert.equal(via.body.antwoord.zaak.stand, voor.stand);
  assert.ok((await doe(lid, LIJST)).body.antwoord.zaken.some(z => z.id === id));
  assert.equal((await doe(ander, ZAAK, { id })).body.status, 404);
});
