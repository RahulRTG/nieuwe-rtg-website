/* bijwerken.sh vraagt na een herstart of de app leeft, en draait anders terug. Met
   RTG_LOKAAL_TLS=1 spreekt de voordeur alleen https: dan moet die vraag dat ook doen,
   anders wordt een gezonde update teruggedraaid. Het echte stuk script draait hier
   tegen een echte luisteraar; launchd en macOS zijn er niet bij nodig. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { once } = require('node:events');
const { selfSigned } = require('../server/lib/x509');

const SCRIPT = fs.readFileSync(path.join(__dirname, '..', 'scripts/mac/bijwerken.sh'), 'utf8');
const STUK = /^TLS=""\n[\s\S]*?^leeft\(\) \{.*\}$/m.exec(SCRIPT)[0];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bijwerken-'));
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

async function vraag(server, regels, status = 200) {
  server.on('request', (req, res) => { res.statusCode = req.url === '/api/health' ? status : 404; res.end('{}'); });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const env = path.join(TMP, 'rtg.env'); fs.writeFileSync(env, regels.join('\n') + '\n');
  try {
    return await new Promise(r => execFile('bash', ['-c', 'set -euo pipefail\n' + STUK + '\nif leeft; then echo leeft; else echo dood; fi; echo "$BASIS"'],
      { env: { PATH: process.env.PATH, ENVBESTAND: env, POORT: String(server.address().port) } }, (e, uit) => r(String(uit).trim().split('\n'))));
  } finally { server.close(); }
}
const metTls = () => { const c = selfSigned({ names: ['localhost'], cn: 'toets' }); return https.createServer({ cert: c.certPem, key: c.keyPem }); };

test('met RTG_LOKAAL_TLS=1 leeft een gezonde app, ook met het eigen certificaat', async () => {
  const [stand, basis] = await vraag(metTls(), ['RTG_LOKAAL_TLS=0', 'PORT=1', 'RTG_LOKAAL_TLS=1']);
  assert.equal(stand, 'leeft'); assert.match(basis, /^https:/, 'de laatste regel telt');
});
test('zonder die regel blijft het http, en een zieke app heet niet gezond', async () => {
  assert.deepEqual((await vraag(http.createServer(), ['PORT=1']))[0], 'leeft');
  assert.deepEqual((await vraag(http.createServer(), ['PORT=1'], 503))[0], 'dood');
  assert.deepEqual((await vraag(metTls(), ['RTG_LOKAAL_TLS=1'], 503))[0], 'dood');
});
test('het script stelt de vraag nergens meer buiten die ene functie om', () => {
  assert.equal((SCRIPT.match(/\/api\/health" >/g) || []).length, 1);
  assert.equal((SCRIPT.match(/if leeft; then/g) || []).length, 2);
});
