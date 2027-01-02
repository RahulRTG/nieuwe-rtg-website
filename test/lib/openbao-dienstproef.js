'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const https = require('node:https');
const net = require('node:net');
const { spawn, execFileSync } = require('node:child_process');
const { startServer, stop } = require('../helper');
const { laad, VELDEN, context, leesBesloten } = require('../../scripts/lib/beheerde-sleutels');

// Verplichte dienstproef via scripts/openbao-proef.js; ontbrekende infrastructuur faalt.
async function poort() {
  const s = net.createServer(); await new Promise(r => s.listen(0, '127.0.0.1', r));
  const p = s.address().port; await new Promise(r => s.close(r)); return p;
}

test('echte OpenBao: TLS, beperkte rechten, contextbinding, rotatie en Raft-herstel',
  { timeout: 60000 }, async t => {
    const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-openbao-'));
    let proc, app;
    t.after(async () => {
      if (app) await stop(app.child);
      if (proc && proc.exitCode === null) { proc.kill('SIGTERM'); await new Promise(r => proc.once('exit', r)); }
      fs.rmSync(map, { recursive: true, force: true });
    });
    const key = path.join(map, 'tls.key'), cert = path.join(map, 'tls.crt');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
      '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', key, '-out', cert], { stdio: 'ignore' });
    const p = await poort(), cluster = await poort();
    const opslag = path.join(map, 'raft'); fs.mkdirSync(opslag);
    const cfg = path.join(map, 'bao.hcl');
    fs.writeFileSync(cfg, `disable_mlock = true\nstorage "raft" {\npath = "${opslag}"\nnode_id = "rtg-proef"\nperformance_multiplier = 1\n}\ncluster_addr = "https://127.0.0.1:${cluster}"\nlistener "tcp" {\naddress = "127.0.0.1:${p}"\ncluster_address = "127.0.0.1:${cluster}"\ntls_cert_file = "${cert}"\ntls_key_file = "${key}"\ntls_min_version = "tls13"\n}\napi_addr = "https://127.0.0.1:${p}"\n`);
    proc = spawn(process.env.RTG_OPENBAO_BIN, ['server', '-config=' + cfg], { stdio: 'ignore' });
    let root;
    const vraag = (pad, body, token = root) => new Promise((resolve, reject) => {
      const q = https.request(`https://127.0.0.1:${p}/v1/` + pad, { ca: fs.readFileSync(cert), agent: false,
        method: body === undefined ? 'GET' : 'POST', headers: token ? { 'X-Vault-Token': token } : {} }, r => {
        let s = ''; r.on('data', d => { s += d; }); r.on('end', () => {
          let data; try { data = JSON.parse(s); } catch (_) { data = {}; } resolve({ status: r.statusCode, ...data });
        });
      });
      q.on('error', reject); q.setTimeout(3000, () => q.destroy(new Error('test timeout op ' + pad)));
      q.end(body === undefined ? undefined : JSON.stringify(body));
    });
    const wacht = async status => {
      let laatste = null;
      for (let i = 0; i < 100; i++) {
        try { laatste = (await vraag('sys/health')).status; if (laatste === status) return; }
        catch (e) { laatste = e.code || 'verbindingsfout'; }
        await new Promise(r => setTimeout(r, 50));
      }
      assert.fail('OpenBao-status ' + status + ' niet bereikt; laatste: ' + laatste + ', proces: ' + proc.exitCode);
    };
    await wacht(501);
    const init = await vraag('sys/init', { secret_shares: 3, secret_threshold: 2 });
    assert.equal(init.status, 200); root = init.root_token;
    const ontsluit = async sleutels => {
      assert.equal((await vraag('sys/unseal', { key: sleutels[0] })).sealed, true, 'een houder opent niet');
      assert.equal((await vraag('sys/unseal', { key: sleutels[0] })).sealed, true, 'dezelfde houder telt niet tweemaal');
      assert.equal((await vraag('sys/unseal', { key: sleutels[1] })).sealed, false);
      await wacht(200);
    };
    await ontsluit(init.keys);
    assert.equal((await vraag('sys/mounts/transit', { type: 'transit' })).status, 204);
    for (const naam of new Set(Object.values(VELDEN)))
      assert.ok([200, 204].includes((await vraag('transit/keys/' + naam, { type: 'aes256-gcm96', derived: true, exportable: false })).status));
    const waarden = { RTG_VAULT_KEY: 'a'.repeat(64), RTG_VAULT_RING: '', RTG_ENC_KEY: 'b'.repeat(64), RTG_ENC_RING: '', RTG_SECRET_KEY: 'c'.repeat(64),
      RTG_FOUNDATION_KEY: 'd'.repeat(64), RTG_LIFESTYLE_KEY: 'e'.repeat(64), RTG_CARE_INTAKE_KEY: 'f'.repeat(64) };
    const envelop = { version: 2, omgeving: 'rtg-proef', velden: {} };
    for (const [naam, sleutel] of Object.entries(VELDEN)) {
      const r = await vraag('transit/encrypt/' + sleutel, { context: context(envelop.omgeving, naam),
        plaintext: Buffer.from(JSON.stringify({ version: 1, waarde: waarden[naam] })).toString('base64') });
      assert.equal(r.status, 200); envelop.velden[naam] = r.data.ciphertext;
    }
    const policy = fs.readFileSync(path.join(__dirname, '../../deploy/openbao-runtime.hcl'), 'utf8');
    assert.equal((await vraag('sys/policies/acl/rtg-runtime', { policy })).status, 204);
    const runtime = await vraag('auth/token/create', { policies: ['rtg-runtime'], no_default_policy: true, ttl: '5m' });
    assert.equal(runtime.status, 200);
    assert.equal((await vraag('sys/storage/raft/snapshot', undefined, runtime.auth.client_token)).status, 403, 'runtime mag geen kluissnapshot lezen');
    const tokenPad = path.join(map, 'token'), envelopPad = path.join(map, 'envelop');
    fs.writeFileSync(tokenPad, runtime.auth.client_token, { mode: 0o600 });
    const schrijf = () => fs.writeFileSync(envelopPad, JSON.stringify(envelop), { mode: 0o600 }); schrijf();
    const env = { RTG_KEY_PROVIDER: 'openbao', RTG_OPENBAO_URL: `https://127.0.0.1:${p}`, RTG_KEY_CONTEXT: envelop.omgeving,
      RTG_OPENBAO_TOKEN_FILE: tokenPad, RTG_KEY_ENVELOPE_FILE: envelopPad, RTG_OPENBAO_CA_FILE: cert };
    envelop.version = 1; schrijf();
    await assert.rejects(laad({ ...env }), { code: 'RTG_SLEUTELVOORZIENING' }, 'oude onvolledige sleutelcontracten openen niet');
    envelop.version = 2; schrijf();
    const geladen = { ...env }; assert.equal(await laad(geladen), true);
    for (const naam of Object.keys(VELDEN)) assert.equal(geladen[naam], waarden[naam]);
    const appData = path.join(map, 'app');
    app = await startServer({ env: { ...geladen, RTG_DATA_DIR: appData,
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_STORE: 'sqlite', SMTP_URL: '' } });
    const post = async (pad, body) => {
      const r = await fetch(app.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      assert.equal(r.status, 200); return r.json();
    };
    const gezin = await post('/api/foundation/gezin/maak', { gezinsnaam: 'Synthetisch', naam: 'Ouder', pin: '1234' });
    await post('/api/foundation/gezin/bericht', { code: gezin.code, token: gezin.token, tekst: 'BEHEERD-GEZINSBERICHT' });
    const berichten = await fetch(app.base + '/api/foundation/gezin/' + gezin.code + '/berichten',
      { headers: { Authorization: 'Bearer ' + gezin.token } });
    assert.equal(berichten.status, 200);
    assert.match(JSON.stringify(await berichten.json()), /BEHEERD-GEZINSBERICHT/);
    for (const bestand of ['vault.key', 'secret.key', 'foundation.key', 'lifestyle.key', 'care-intake.key', 'geheugen.key'])
      assert.equal(fs.existsSync(path.join(appData, bestand)), false, 'geen lokale kopie: ' + bestand);
    await stop(app.child); app = null;

    for (const naam of new Set(Object.values(VELDEN))) {
      assert.equal((await vraag('transit/keys/' + naam + '/rotate', {}, runtime.auth.client_token)).status, 403);
      assert.ok([200, 204].includes((await vraag('transit/keys/' + naam + '/rotate', {})).status));
    }
    assert.equal(await laad({ ...env }), true, 'bestaande envelop blijft na KEK-rotatie leesbaar');
    for (const [naam, sleutel] of Object.entries(VELDEN)) {
      const r = await vraag('transit/rewrap/' + sleutel, { ciphertext: envelop.velden[naam], context: context(envelop.omgeving, naam) });
      assert.equal(r.status, 200); envelop.velden[naam] = r.data.ciphertext;
    }
    schrijf(); for (const waarde of Object.values(envelop.velden)) assert.match(waarde, /^vault:v2:/);
    assert.equal(await laad({ ...env }), true, 'herverzegelde envelop blijft functioneel gelijk');
    for (const naam of ['RTG_FOUNDATION_KEY', 'RTG_LIFESTYLE_KEY', 'RTG_CARE_INTAKE_KEY']) {
      const bewaard = envelop.velden[naam];
      delete envelop.velden[naam]; schrijf();
      await assert.rejects(laad({ ...env }), { code: 'RTG_SLEUTELVOORZIENING' }, 'ontbrekend compartiment sluit');
      envelop.velden[naam] = envelop.velden.RTG_VAULT_KEY; schrijf();
      await assert.rejects(laad({ ...env }), { code: 'RTG_SLEUTELVOORZIENING' }, 'ander compartiment is geen vervangsleutel');
      envelop.velden[naam] = bewaard; schrijf();
    }
    const oud = envelop.velden.RTG_SECRET_KEY; envelop.velden.RTG_SECRET_KEY = envelop.velden.RTG_VAULT_KEY; schrijf();
    const nietGeladen = { ...env };
    await assert.rejects(laad(nietGeladen), { code: 'RTG_SLEUTELVOORZIENING' });
    assert.deepEqual(nietGeladen, env, 'geen gedeeltelijk geladen sleutels bij een fout');
    envelop.velden.RTG_SECRET_KEY = oud; schrijf();
    const ring = envelop.velden.RTG_VAULT_RING;
    envelop.velden.RTG_VAULT_RING = envelop.velden.RTG_VAULT_KEY; schrijf();
    await assert.rejects(laad({ ...env }), { code: 'RTG_SLEUTELVOORZIENING' }, 'ook velden onder dezelfde Transit-sleutel zijn afzonderlijk gebonden');
    envelop.velden.RTG_VAULT_RING = ring; schrijf();
    const zonderCa = { ...env }; delete zonderCa.RTG_OPENBAO_CA_FILE;
    await assert.rejects(laad(zonderCa), { code: 'RTG_SLEUTELVOORZIENING' }, 'onvertrouwd TLS-certificaat weigert');
    await assert.rejects(laad({ ...env, RTG_KEY_CONTEXT: 'andere-omgeving' }));
    await assert.rejects(laad({ ...env, RTG_OPENBAO_URL: `http://127.0.0.1:${p}` }));
    await assert.rejects(laad({ ...env, RTG_VAULT_KEY: 'plaintext-override' }));
    assert.equal((await vraag('sys/seal', {})).status, 204);
    await assert.rejects(laad({ ...env }), { code: 'RTG_SLEUTELVOORZIENING' });
    await ontsluit(init.keys);
    assert.equal(await laad({ ...env }), true, 'heropenen van dezelfde kluis herstelt dezelfde bestaande sleutels');
    assert.equal((await vraag('auth/token/revoke', { token: runtime.auth.client_token })).status, 204);
    const ingetrokken = { ...env };
    await assert.rejects(laad(ingetrokken), { code: 'RTG_SLEUTELVOORZIENING' });
    assert.deepEqual(ingetrokken, env, 'ingetrokken runtimebevoegdheid laat geen sleutels achter');

    // Alleen wegwerpdata: herstel een echte snapshot in een NIEUWE kluis.
    const snapshot = path.join(map, 'herstel.snap');
    const cli = args => execFileSync(process.env.RTG_OPENBAO_BIN, ['operator', 'raft', 'snapshot', ...args],
      { env: { ...process.env, BAO_ADDR: env.RTG_OPENBAO_URL, BAO_CACERT: cert, BAO_TOKEN: root }, stdio: 'pipe', timeout: 10000 });
    cli(['save', snapshot]);
    assert.ok(fs.statSync(snapshot).size > 0);
    proc.kill('SIGTERM'); await new Promise(r => proc.once('exit', r));
    fs.rmSync(opslag, { recursive: true }); fs.mkdirSync(opslag);
    proc = spawn(process.env.RTG_OPENBAO_BIN, ['server', '-config=' + cfg], { stdio: 'ignore' });
    await wacht(501);
    const tijdelijk = await vraag('sys/init', { secret_shares: 3, secret_threshold: 2 });
    assert.equal(tijdelijk.status, 200); root = tijdelijk.root_token;
    await ontsluit(tijdelijk.keys);
    assert.throws(() => cli(['restore', snapshot]), 'vreemde herstelset wordt zonder expliciete herstelhandeling geweigerd');
    cli(['restore', '-force', snapshot]);
    proc.kill('SIGTERM'); await new Promise(r => proc.once('exit', r));
    proc = spawn(process.env.RTG_OPENBAO_BIN, ['server', '-config=' + cfg], { stdio: 'ignore' });
    await wacht(503); root = init.root_token;
    await assert.rejects(laad({ ...env }), { code: 'RTG_SLEUTELVOORZIENING' }, 'herstelde kluis blijft gesloten');
    await ontsluit(init.keys);
    await assert.rejects(laad({ ...env }), { code: 'RTG_SLEUTELVOORZIENING' }, 'intrekking van voor snapshot blijft gelden');
    const nieuw = await vraag('auth/token/create', { policies: ['rtg-runtime'], no_default_policy: true, ttl: '5m' });
    assert.equal(nieuw.status, 200); fs.writeFileSync(tokenPad, nieuw.auth.client_token);
    const hersteld = { ...env }; await laad(hersteld);
    for (const naam of Object.keys(VELDEN)) assert.equal(hersteld[naam], waarden[naam], 'bestaande sleutel na herstel: ' + naam);
    app = await startServer({ env: { ...hersteld, RTG_DATA_DIR: appData,
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_STORE: 'sqlite', SMTP_URL: '' } });
    const terug = await fetch(app.base + '/api/foundation/gezin/' + gezin.code + '/berichten',
      { headers: { Authorization: 'Bearer ' + gezin.token } });
    assert.equal(terug.status, 200);
    assert.match(JSON.stringify(await terug.json()), /BEHEERD-GEZINSBERICHT/);

  });
