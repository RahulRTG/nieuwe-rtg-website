'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { inventaris, browserOordeel } = require('../scripts/modelvrij-breedte');

test('breedtescan telt onbekende schermen zonder ze goed te keuren', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-breedte-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'server'));
  fs.mkdirSync(path.join(dir, 'public/apps'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'server/model.js'), 'provider.messages.create({});');
  fs.writeFileSync(path.join(dir, 'public/apps/nieuw.html'), '<main>Nieuwe app</main>');
  const scan = inventaris(dir, [], {});
  assert.equal(scan.schermen.length, 1);
  assert.equal(scan.schermen[0].doelgroep, null);
  assert.equal(scan.schermen[0].gelijkwaardigheid, 'NIET_BEWEZEN');
  assert.equal(scan.kandidaten[0].oordeel, 'TE_ONDERZOEKEN');
  fs.writeFileSync(path.join(dir, 'public/apps/nieuw.html'), '<main>Gewijzigd</main>');
  assert.notEqual(inventaris(dir, [], {}).bronhash, scan.bronhash);
});

test('browserdiagnose leent geen oude voltooiingsbewijzen', () => {
  const keys = require('../scripts/lib/appcontract').BEWIJZEN;
  const [regel] = browserOordeel({ regels: [{ functie: 'voorbeeld',
    bewijzen: Object.fromEntries(keys.map(k => [k, { status: 'GOED' }])) }] });
  assert.equal(regel.gelijkwaardigheid, 'NIET_BEWEZEN');
  assert.equal(regel.bewijzen.bereikbaar.status, 'GOED');
  for (const k of ['voltooibaar', 'waarheidsgetrouw', 'persistent', 'bevoegd', 'herstelbaar', 'menselijk']) {
    assert.equal(regel.bewijzen[k].status, 'NIET_GETEST');
  }
});
