/* App-uitnodigingen: actuele collectiestaat, een eigenaar per claim, echte
   opslagfouten en nul bijwerking zonder bevestigende opslag. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakDistributie } = require('../server/kern/appstore/distributie');
function omgeving() {
  const db = { writable: true, data: { appstore: { apps: {
    app: { sleutel: 'app', org: 'ORG', toegang: [] }, ander: { sleutel: 'ander', org: 'ANDER', toegang: [] }
  }, versies: {}, journaal: [] } } };
  const berichten = [];
  let storing = false, tijd = '2030-01-01T00:00:00.000Z';
  const save = () => { if (storing) throw new Error('opslag weigert'); };
  const bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'ontwikkeling', db, save });
  const args = { S: () => db.data.appstore, app: id => db.data.appstore.apps[id], versie: () => null,
    uitgever: () => ({ status: 'toegelaten' }), nu: () => tijd, norm: s => String(s).toUpperCase(),
    store: 'ontwikkeling', bewerkCollectie, bus: { publish: (...args) => berichten.push(args) } };
  return { db, args, berichten, d: maakDistributie(args), stuk: v => { storing = v; }, klok: v => { tijd = v; } };
}
test('uitgifte en claim zijn appgebonden, hash-only, eenmalig per lid en intrekbaar', async () => {
  const { d, db } = omgeving();
  assert.equal(d.nodigUit('ANDER', 'app', 'vreemd').status, 404);
  const u = d.nodigUit('ORG', 'app', 'tester', 1);
  assert.equal(u.status, 200); assert.match(u.code, /^[a-f0-9]{48}$/);
  assert.equal(JSON.stringify(db.data).includes(u.code), false);
  assert.equal(d.aanvaard('alice', 'ander', u.code).status, 404);
  const race = await Promise.all(['alice', 'bob'].map(key => Promise.resolve().then(() => d.aanvaard(key, 'app', u.code))));
  assert.deepEqual(race.map(r => r.status).sort(), [200, 404]);
  const winnaar = db.data.appstore.apps.app.toegang[0].key;
  assert.equal(d.aanvaard(winnaar, 'app', u.code).status, 200);
  assert.equal(db.data.appstore.journaal.filter(r => r.wat === 'app-uitnodiging-aanvaard').length, 1);
  assert.equal(d.mag(winnaar, 'app'), true);
  assert.equal(d.intrekken('ANDER', 'app', u.id).status, 404);
  assert.equal(d.intrekken('ORG', 'app', u.id).status, 200);
  assert.equal(d.aanvaard(winnaar, 'app', u.code).status, 404);
  assert.equal(d.mag(winnaar, 'app'), false);
  assert.doesNotMatch(JSON.stringify(d.overzicht('ORG', 'app')), /alice|bob|codeHash/);
});
test('uitgifte, claim en intrekking bevestigen niets bij een mislukte opslag', () => {
  const { d, db, stuk, berichten } = omgeving();
  stuk(true); const leeg = JSON.stringify(db.data);
  assert.throws(() => d.nodigUit('ORG', 'app', 'tester'), /opslag weigert/);
  assert.equal(JSON.stringify(db.data), leeg);
  assert.equal(berichten.length, 0, 'geen gebeurtenis van een geweigerde uitgifte');
  stuk(false); const u = d.nodigUit('ORG', 'app', 'tester'); const uitgegeven = JSON.stringify(db.data);
  stuk(true); assert.throws(() => d.aanvaard('alice', 'app', u.code), /opslag weigert/);
  assert.equal(JSON.stringify(db.data), uitgegeven); assert.equal(d.mag('alice', 'app'), false);
  assert.equal(berichten.length, 1, 'alleen de bevestigde uitgifte is gepubliceerd');
  stuk(false); assert.equal(d.aanvaard('bob', 'app', u.code).status, 200);
  const geclaimd = JSON.stringify(db.data); stuk(true);
  assert.throws(() => d.intrekken('ORG', 'app', u.id), /opslag weigert/);
  assert.equal(JSON.stringify(db.data), geclaimd);
  assert.equal(berichten.length, 2, 'de mislukte intrekking gaat niet naar de bus');
});
test('verlopen of ongeldige codes, ongeldige termijn en ontbrekende opslag openen niets', () => {
  const { d, db, args, klok } = omgeving();
  for (const duur of [0, -1, 366, 1.5, '2']) assert.equal(d.nodigUit('ORG', 'app', 'tester', duur).status, 400);
  const u = d.nodigUit('ORG', 'app', 'tester', 1);
  for (const code of ['', 'a'.repeat(48), u.code + '0', null]) assert.equal(d.aanvaard('alice', 'app', code).status, 404);
  klok(u.tot); assert.equal(d.aanvaard('alice', 'app', u.code).status, 404);
  const voor = JSON.stringify(db.data);
  for (const store of [undefined, 'json']) {
    const dicht = maakDistributie({ ...args, store });
    assert.equal(dicht.nodigUit('ORG', 'app', 'tester').status, 503);
    assert.equal(dicht.aanvaard('alice', 'app', u.code).status, 503);
    assert.equal(dicht.intrekken('ORG', 'app', u.id).status, 503);
  }
  assert.equal(JSON.stringify(db.data), voor);
});
