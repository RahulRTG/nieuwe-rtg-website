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

for (const domein of ['foundation', 'lifestyle', 'care']) {
  for (const stand of ['geldig', 'ontbreekt', 'lokale-kopie']) {
    test('beheerde veldsleutel ' + domein + ': ' + stand, () => {
      const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-veldkey-'));
      const namen = { foundation: ['foundation.key', 'RTG_FOUNDATION_KEY'],
        lifestyle: ['lifestyle.key', 'RTG_LIFESTYLE_KEY'], care: ['care-intake.key', 'RTG_CARE_INTAKE_KEY'] };
      const [bestand, veld] = namen[domein];
      try {
        if (stand === 'lokale-kopie') fs.writeFileSync(path.join(map, bestand), Buffer.alloc(32, 7), { mode: 0o600 });
        const script = `
          const assert = require('node:assert/strict'), crypto = require('node:crypto'), fs = require('node:fs');
          let blob;
          const werk = () => {
            if (${JSON.stringify(domein)} === 'foundation') blob = require('./server/foundation/basis')().encS('SYNTHETISCH');
            if (${JSON.stringify(domein)} === 'care') blob = require('./server/kern/care/intakesleutel')().sluit('SYNTHETISCH', 'rij-1');
            if (${JSON.stringify(domein)} === 'lifestyle') {
              const db = {data:{}};
              const api = require('./server/kern/rechterhand')({db, save(){}, crypto, DATA_DIR:process.env.RTG_DATA_DIR, liveCodename:()=> 'Valk'});
              assert.equal(api.nlWens('lid', {tekst:'SYNTHETISCH'}).ok, true);
              blob = db.data.lifestyle.lid.nalatenschap.wensen[0].tekst;
            }
          };
          if (${JSON.stringify(stand)} !== 'geldig') assert.throws(werk, /Beheerde sleutel ontbreekt|Lokale sleutelkopie/);
          else {
            werk();
            const b = Buffer.from(blob.slice(blob.indexOf(':')+1), 'base64');
            const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(process.env[${JSON.stringify(veld)}], 'hex'), b.subarray(0,12));
            if (${JSON.stringify(domein)} === 'care') d.setAAD(Buffer.from('rtg-care-intake|rij-1'));
            d.setAuthTag(b.subarray(12,28));
            assert.equal(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString(), 'SYNTHETISCH');
          }
          assert.equal(fs.existsSync(${JSON.stringify(path.join(map, bestand))}), ${stand === 'lokale-kopie'});
          process.exit(0);
        `;
        const env = { ...process.env, RTG_DATA_DIR: map, NODE_ENV: 'test', RTG_DEMO: '1',
          DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_STORE: 'sqlite', RTG_KEY_PROVIDER: 'openbao',
          RTG_SECRET_KEY: 'a'.repeat(64), RTG_VAULT_KEY: 'b'.repeat(64), RTG_ENC_KEY: 'c'.repeat(64),
          RTG_VAULT_RING: '', RTG_ENC_RING: '', [veld]: stand === 'ontbreekt' ? '' : 'd'.repeat(64) };
        const r = require('node:child_process').spawnSync(process.execPath, ['-e', script],
          { cwd: path.join(__dirname, '..'), env, encoding: 'utf8', timeout: 15000 });
        assert.equal(r.status, 0, r.stderr);
        if (stand === 'lokale-kopie') assert.deepEqual(fs.readFileSync(path.join(map, bestand)), Buffer.alloc(32, 7));
      } finally { fs.rmSync(map, { recursive: true, force: true }); }
    });
  }
}

test('beheerd geheugen weigert een achtergebleven lokale sleutelkopie', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-memorykey-'));
  try {
    fs.writeFileSync(path.join(map, 'geheugen.key'), 'd'.repeat(64), { mode: 0o600 });
    const r = require('node:child_process').spawnSync(process.execPath, ['-e', `
      require('node:assert/strict').throws(() => require('./server/db/geheugen-kluis').versleutel('SYNTHETISCH'), /Lokale sleutelkopie/);
    `], { cwd: path.join(__dirname, '..'), env: { ...process.env, RTG_DATA_DIR: map,
      RTG_KEY_PROVIDER: 'openbao', RTG_ENC_KEY: 'c'.repeat(64), RTG_ENC_RING: '' }, encoding: 'utf8', timeout: 5000 });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(fs.readFileSync(path.join(map, 'geheugen.key'), 'utf8'), 'd'.repeat(64));
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});
