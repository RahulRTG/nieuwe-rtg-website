'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { laad, leesBesloten } = require('../scripts/lib/beheerde-sleutels');

// De echte Transit-engine draait verplicht via scripts/openbao-proef.js.
test('geen geconfigureerde voorziening verandert niets; onbekende provider weigert', async () => {
  const env = {};
  assert.equal(await laad(env), false); assert.deepEqual(env, {});
  await assert.rejects(laad({ RTG_KEY_PROVIDER: 'onbekend' }), { code: 'RTG_SLEUTELVOORZIENING' });
});
test('onveilige rechten en symlinks zijn geen sleutelbron', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-keyrechten-'));
  try {
    const p = path.join(map, 'token'); fs.writeFileSync(p, 'test', { mode: 0o600 });
    assert.equal(leesBesloten(p), 'test');
    fs.chmodSync(p, 0o644); assert.throws(() => leesBesloten(p), { code: 'RTG_SLEUTELVOORZIENING' });
    fs.chmodSync(p, 0o600); fs.symlinkSync(p, path.join(map, 'link'));
    assert.throws(() => leesBesloten(path.join(map, 'link')), { code: 'RTG_SLEUTELVOORZIENING' });
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});
test('beheerde stand maakt geen lokale terugvalsleutel of ring', () => {
  const oud = process.env.RTG_KEY_PROVIDER; process.env.RTG_KEY_PROVIDER = 'openbao';
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-keyterugval-'));
  try {
    assert.throws(() => require('../server/lib/sleutelbestand').uitOmgevingOfBestand(path.join(map, 'vault'), 'RTG_TEST_ONBEKENDE_SLEUTEL'));
    assert.throws(() => require('../server/accounts/ringbestand').schrijf(path.join(map, 'ring'), [Buffer.alloc(32)]));
    assert.deepEqual(fs.readdirSync(map), []);
    const bestand = path.join(map, 'vault'); fs.writeFileSync(bestand, Buffer.alloc(32), { mode: 0o600 });
    assert.throws(() => require('../server/lib/sleutelbestand').uitOmgevingOfBestand(bestand, 'RTG_TEST_ONBEKENDE_SLEUTEL'), /Lokale sleutelkopie/);
    assert.throws(() => require('../server/accounts/ringbestand').lees(bestand, Buffer.alloc(32)), /Lokale sleutelring/);
    assert.deepEqual(fs.readFileSync(bestand), Buffer.alloc(32), 'bestaande sleutels nooit vervangen of verwijderen');
  } finally {
    if (oud === undefined) delete process.env.RTG_KEY_PROVIDER; else process.env.RTG_KEY_PROVIDER = oud;
    fs.rmSync(map, { recursive: true, force: true });
  }
});
