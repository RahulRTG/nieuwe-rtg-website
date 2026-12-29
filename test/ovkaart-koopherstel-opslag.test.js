/* Fysieke JSON/SQLite-opslag en een abrupt gestopt proces. De betaalprovider
   blijft gecontroleerd; dit bewijst geen echte bank- of PostgreSQL-keten. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
function wereld(t, store) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-koop-' + store + '-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  return (mode, prijs = 250) => {
    const r = spawnSync(process.execPath, [path.join(__dirname, 'lib/ovkaart-koopherstel-kind.cjs'), mode, String(prijs)], {
      cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 15000,
      env: { ...process.env, RTG_STORE: store, RTG_DATA_DIR: map, RTG_SAVE_MS: '3600000',
        RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', RTG_ENC_KEY: '', DATABASE_URL: '', PG_URL: '', REDIS_URL: '',
        RTG_VERRAAD: mode === 'weiger-uitgifte' && store === 'sqlite' ? 'schrijf-faalt' : '', NODE_ENV: 'test' }
    });
    if (mode.startsWith('crash-')) { assert.equal(r.signal, 'SIGKILL', r.stderr); return; }
    assert.equal(r.status, 0, r.stderr); assert.equal(r.signal, null);
    return JSON.parse(r.stdout.trim().split('\n').at(-1));
  };
}
function klaar(r) {
  assert.equal(r.r.ok, true, r.r.error); assert.equal(r.r.kaartje.prijs, 250);
  assert.equal(r.r.kaartje.geldigVan, '2099-01-03T09:45:00.000Z');
  assert.equal(r.r.kaartje.boekingRef, 'betaalbewijs-1'); assert.equal(r.r.kaartje.betaaldAt, 1798362312123);
  assert.equal(r.staat.mobKaartjes.length, 1); assert.equal(Object.keys(r.staat.mobKaartAankopen).length, 0);
  assert.equal(Object.keys(r.staat.koopProefPay).length, 1);
}
for (const store of ['json', 'sqlite']) {
  test('OV-koopherstel ' + store + ': SIGKILL na betaling herstelt één oorspronkelijke kaart', t => {
    const draai = wereld(t, store); draai('crash-na-pay');
    const voor = draai('lees');
    assert.equal(voor.staat.mobKaartjes.length, 0); assert.equal(Object.keys(voor.staat.koopProefPay).length, 1);
    assert.equal(Object.values(voor.staat.mobKaartAankopen)[0].kaart.prijs, 250);
    const anders = draai('ander-traject'); assert.equal(anders.r.status, 409); assert.deepEqual(anders.staat, voor.staat);
    const r = draai('hervat', 900); klaar(r); assert.equal(r.boekPogingen, 0); assert.equal(r.meldingen, 1);
    const herhaald = draai('hervat', 900); klaar(herhaald); assert.equal(herhaald.r.herhaald, true);
    assert.equal(herhaald.boekPogingen, 0); assert.equal(herhaald.meldingen, 0);
  });
  test('OV-koopherstel ' + store + ': geweigerde uitgiftecommit publiceert geen RAM-kaart', t => {
    const draai = wereld(t, store), r = draai('weiger-uitgifte');
    assert.equal(r.r.status, 503); assert.equal(r.meldingen, 0); assert.equal(r.staat.mobKaartjes.length, 0);
    assert.equal(Object.keys(r.staat.koopProefPay).length, 1);
    assert.deepEqual(draai('lees').staat, r.staat);
    const hersteld = draai('hervat', 900); klaar(hersteld); assert.equal(hersteld.boekPogingen, 0);
  });
  test('OV-koopherstel ' + store + ': SIGKILL vóór betaling geeft geen toestemming voor ander tarief', t => {
    const draai = wereld(t, store); draai('crash-voor-pay');
    const r = draai('hervat', 900);
    assert.equal(r.r.status, 409); assert.equal(r.boekPogingen, 0); assert.equal(r.staat.mobKaartjes.length, 0);
    assert.equal(Object.keys(r.staat.koopProefPay).length, 0);
    const passend = draai('hervat'); klaar(passend); assert.equal(passend.boekPogingen, 1);
  });
}
