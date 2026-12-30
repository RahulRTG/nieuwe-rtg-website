/* Echte stuur- en domeinroute, SQLite-opslag en WorkOS-poort. Sessies worden
   door de bestaande HTTP-fixture uitgegeven; geen volledige passkeyproef. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-stuur-werkbewijs-'));
Object.assign(process.env, { RTG_STORE: 'sqlite', RTG_DATA_DIR: map, DATABASE_URL: '', PG_URL: '',
  REDIS_URL: '', RTG_ENC_KEY: '', RTG_VERRAAD: '', NODE_ENV: 'test', RTG_SAVE_MS: '3600000' });
const { maakStuur } = require('../server/kern/stuur');
const { beleidVoor, NIVEAUS } = require('../server/kern/stuur/beleid');
const { resolveer } = require('../server/kern/stuur/resolver');
const PAD = '/api/experience/evidence';
let h, http, stuur, bon;
const lees = (body, token = http.token) => stuur.stuurRoep({
  socket: { localPort: http.port }, get: () => 'Bearer ' + token
}, PAD, body, { wereld: 'member' });
const bron = () => JSON.stringify({ taken: h.data.werkruimtes.W.taken,
  bonnen: h.data.werkruimtes.W.actiebonnen, bewijs: h.data.experiencePlatform });
test.before(async () => {
  h = require('./lib/experience-workos-local')();
  await h.bewerk({ tenants: 'kaart', werkruimtes: 'kaart' }, v => {
    for (const [tenant, ruimte] of [['T', 'W'], ['U', 'V']]) {
      v.tenants[tenant] = { org: tenant, werkruimtes: [ruimte], contract: { pakket: 'proef', apiPerUur: 100 } };
      v.werkruimtes[ruimte] = { code: ruimte, leden: { L: {
        id: 'L', naam: 'Pia', rtgKey: 'user-42', status: 'actief', rollen: [{ id: 'projectleider' }]
      } } };
    }
  }, { duurzaam: true });
  http = await require('./lib/experience-workos-http')(h);
  stuur = maakStuur({ crypto, app: {} });
  const p = await http.post('/api/experience/intent/preview', { werkruimte: 'W', world: 'work',
    intent: 'workos.command.execute', version: 1, parameters: { bedoeling: 'maak taak Controle dakgoot' } });
  assert.equal(p.status, 200);
  const uit = await http.post('/api/experience/intent/execute', { werkruimte: 'W', previewId: p.body.preview.id,
    confirmed: true, idempotencyKey: 'stuur-werkbewijs-001' });
  assert.equal(uit.status, 200); assert.equal(uit.body.ok, true);
  bon = uit.body.actiebon;
});
test.after(async () => { if (http) await http.close(); fs.rmSync(map, { recursive: true, force: true }); });

test('Rahul vindt actiebonnen; brokeruitvoering blijft buiten zijn bereik', () => {
  assert.equal(beleidVoor(PAD, 'member').niveau, NIVEAUS.lezen,
    'Rahul moet de bestaande geautoriseerde actiebonnen kunnen teruglezen.');
  for (const rol of ['supplier', 'staff', 'office'])
    assert.equal(beleidVoor(PAD, rol).niveau, NIVEAUS.verboden);
  for (const pad of ['/api/experience/intent/preview', '/api/experience/intent/execute', '/api/experience/resume'])
    assert.equal(beleidVoor(pad, 'member').niveau, NIVEAUS.verboden);
  assert.ok(resolveer('Toon mijn actiebonnen', [PAD]).paden.includes(PAD));
});

test('Rahul leest dezelfde duurzame werkbon zonder nieuwe taak of bewijsregel', async () => {
  const voor = bron(), body = { werkruimte: 'W', world: 'work' };
  const rechtstreeks = await http.post(PAD, body);
  const uit = await lees(body);
  assert.equal(uit.status, 200);
  assert.deepEqual(uit.antwoord.evidence, rechtstreeks.body.evidence);
  assert.equal(uit.antwoord.evidence.length, 1);
  assert.equal(uit.antwoord.evidence[0].result.actiebon.id, bon.id);
  assert.equal(uit.antwoord.integrity.valid, true);
  assert.equal(uit.antwoord.integrity.independentlyVerifiable, false);
  assert.equal(bron(), voor, 'lezing verandert taak, bon en bewijsbron niet');
  const gratis = await lees(body, http.gratis);
  assert.equal(gratis.status, 200, 'actueel zakelijk lidmaatschap vraagt geen persoonlijke betaalde pas');
  assert.equal(gratis.antwoord.evidence[0].result.actiebon.id, bon.id);
});

test('zelfde actor in andere werkruimte, andere actor en privécontext vermengen geen werkbonnen', async () => {
  const voor = bron();
  for (const body of [{}, { werkruimte: 'V', world: 'work' }]) {
    const uit = await lees(body);
    assert.equal(uit.status, 200); assert.deepEqual(uit.antwoord.evidence, []);
  }
  const vreemd = await lees({ werkruimte: 'W', world: 'work', key: 'user-42', lidId: 'L', rechten: ['project'] }, http.ander);
  assert.notEqual(vreemd.status, 200); assert.equal(vreemd.antwoord?.evidence, undefined);
  assert.equal((await lees({ werkruimte: 'W' }, 'onbekend')).status, 401);
  assert.equal(bron(), voor);
});

test('ingetrokken rechten en ontbrekende sessiehercontrole sluiten ook Rahul-inzage', async () => {
  const voor = bron();
  http.opties.resolver = false;
  assert.equal((await lees({ werkruimte: 'W' })).status, 503);
  http.opties.resolver = true;
  await h.bewerk('werkruimtes', ws => { ws.W.leden.L.rollen = []; }, { duurzaam: true });
  const uit = await lees({ werkruimte: 'W', world: 'work', rechten: ['project'] });
  assert.equal(uit.status, 403); assert.equal(uit.antwoord?.evidence, undefined);
  assert.equal(bron(), voor);
});
