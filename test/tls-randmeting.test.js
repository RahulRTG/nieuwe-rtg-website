/* WAT DE RANDCONTROLE EN DE SONDE OVER TLS ZEGGEN.

   Allebei draaien ze zoals ze echt draaien: als eigen proces, tegen een echte
   https-server, met een certificaat dat zij vertrouwen. Het verschil tussen de
   twee is met opzet: de randcontrole blokkeert op een rand zonder hybride
   sleuteluitwisseling, de sonde meldt hem alleen. Die laatste loopt elke vijf
   minuten, en een klassieke rand is geen storing. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const https = require('node:https');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const beleid = require('../server/lib/tls-beleid');
const triage = require('../scripts/triage');
const { NOEMT_GROEP, luister, sluit } = require('./lib/handdruk');
const { vertrouwen } = require('./lib/tls-kind');

const ROOT = path.join(__dirname, '..');
const { ec, ca } = vertrouwen(['localhost']);
const HYBRIDE = beleid.inkomend({});
const KLASSIEK = { ecdhCurve: 'X25519:prime256v1' };
const KIEST_KLASSIEK = { ecdhCurve: 'X25519:X25519MLKEM768' };

function draai(script, args, env) {
  return new Promise(klaar => execFile(process.execPath, [path.join(ROOT, 'scripts', script), ...args],
    { timeout: 60000, env: { ...process.env, NODE_EXTRA_CA_CERTS: ca, RTG_METRICS_TOKEN: '', ...env } },
    (fout, stdout, stderr) => klaar({ code: fout ? fout.code : 0, uit: stdout, stderr })));
}

/* Een server die op elk pad 200 zegt. Wat de scripts verder te melden hebben over
   koppen en reizen, telt hier niet. */
async function rand(tls, werk) {
  const server = https.createServer({ ...tls, cert: ec.cert, key: ec.key }, (req, res) => { req.resume(); res.end('{}'); });
  const poort = await luister(server);
  try { return await werk('https://localhost:' + poort); } finally { await sluit(server); }
}

const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-randmeting-'));
test.after(() => fs.rmSync(map, { recursive: true, force: true }));
async function sonde(basis, env) {
  const bestand = path.join(map, 'monsters.json');
  const r = await draai('sonde.js', [basis, '--json=' + bestand, '--wacht=3000'], env);
  const { monsters } = JSON.parse(fs.readFileSync(bestand, 'utf8'));
  return { ...r, monsters, tls: monsters.find(m => m.reis === 'tls-geldigheid') };
}

test('de randcontrole noemt de hybride sleuteluitwisseling en houdt een rand zonder tegen', async () => {
  const goed = await rand(HYBRIDE, b => draai('rand.js', [b]));
  assert.match(goed.uit, /✓ Certificaat geldig voor localhost \(TLSv1\.3/);
  assert.match(goed.uit, NOEMT_GROEP ? /✓ Hybride sleuteluitwisseling: X25519MLKEM768/ : /✓ Hybride sleuteluitwisseling: ja/);

  const klassiek = await rand(KLASSIEK, b => draai('rand.js', [b]));
  assert.equal(klassiek.code, 1);
  assert.match(klassiek.uit, /✗ localhost kan geen hybride sleuteluitwisseling/);
  assert.doesNotMatch(klassiek.uit, /✓ Hybride/);

  const oud = await rand({ maxVersion: 'TLSv1.2' }, b => draai('rand.js', [b]));
  assert.equal(oud.code, 1);
  assert.match(oud.uit, /✗ Verouderd TLS in gebruik: TLSv1\.2/);
});

test('de sonde zet protocol en sleuteluitwisseling bij het certificaat, en maakt er geen storing van', async () => {
  const goed = await rand(HYBRIDE, b => sonde(b));
  assert.equal(goed.tls.protocol, 'TLSv1.3');
  assert.equal(goed.tls.hybride, true);
  assert.match(goed.uit, /TLSv1\.3, hybride sleuteluitwisseling: ja/);

  for (const [tls, reden] of [[KLASSIEK, /wordt geweigerd/], [KIEST_KLASSIEK, /koos X25519 voor een gewone client/]]) {
    const r = await rand(tls, b => sonde(b));
    assert.equal(r.tls.hybride, false);
    assert.match(r.tls.sleutels, reden);
    assert.match(r.uit, /hybride sleuteluitwisseling: NEE/);
    assert.equal(r.tls.gelukt, true, 'het certificaat is in orde, dus de reis ook');
  }

  const blind = await rand(HYBRIDE, b => sonde(b, { NODE_OPTIONS: '--require ' + path.join(__dirname, 'lib', 'node-zonder-mlkem.cjs') }));
  assert.equal(blind.tls.hybride, null, 'een Node die het zelf niet kan, zegt niet dat de rand het niet kan');
  assert.match(blind.uit, /hybride sleuteluitwisseling: niet gemeten/);
});

/* De ingebouwde fetch zei bij elke fout "fetch failed". Daarop kon de triage niet
   anders dan denken dat de app plat lag, en dan raadt hij terugrollen aan. */
test('een rand die niet antwoordt, stuurt niemand naar een terugrol', async () => {
  const dicht = await rand(HYBRIDE, b => b);       // de poort is net dichtgegaan
  const r = await sonde(dicht);
  assert.equal(r.code, 1);
  const u = triage.duid(r.monsters);
  assert.equal(u.laag, 'rand');
  assert.equal(u.terugrollen, false);
});
