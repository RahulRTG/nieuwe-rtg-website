'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const { execFile, spawnSync } = require('node:child_process');
const { maakCA } = require('../server/lib/ca');
const x509 = require('../server/lib/x509');
const beleid = require('../server/lib/tls-beleid');
const { NOEMT_GROEP } = require('./lib/handdruk');
const { meetHybride } = require('../scripts/lib/hybride-handdruk');
const {
  FORMAAT,
  keurAppUrl,
  keurHsts,
  keurRedirect,
  voerPubliekeTlsProef,
  valideerPubliekeTlsBewijs
} = require('../scripts/lib/publieke-tls-proef');

const ROOT = path.join(__dirname, '..');
const APP_URL = 'https://app.rtg.example.test';

function luister(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function sluit(server) {
  return new Promise(resolve => {
    try { if (server.closeAllConnections) server.closeAllConnections(); } catch (e) {}
    server.close(() => resolve());
  });
}

async function randFixture(opties) {
  opties = opties || {};
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-publieke-tls-'));
  const autoriteit = maakCA({ dataDir: tmp, naam: 'RTG publieke-proef-CA' });
  const leaf = opties.selfSigned
    ? x509.selfSigned({ names: [opties.certHost || 'app.rtg.example.test'], days: opties.days || 90 })
    : autoriteit.geefUitServer({ names: [opties.certHost || 'app.rtg.example.test'], days: opties.days || 90 });
  // Standaard de deur die wij zelf uitleveren; `tls` zet er een andere rand neer.
  const veilig = https.createServer({ ...(opties.tls || beleid.inkomend({})), key: leaf.keyPem, cert: leaf.chainPem || leaf.certPem }, (req, res) => {
    if (opties.hsts !== null) res.setHeader('Strict-Transport-Security',
      opties.hsts || 'max-age=31536000; includeSubDomains');
    res.statusCode = req.url === '/api/ready' ? (opties.readyStatus || 200) : (opties.rootStatus || 200);
    res.end('ok');
  });
  const plat = http.createServer((req, res) => {
    res.statusCode = opties.redirectStatus || 301;
    res.setHeader('Location', opties.location || 'https://app.rtg.example.test' + req.url);
    res.end();
  });
  const httpsPort = await luister(veilig);
  const httpPort = await luister(plat);
  return {
    tmp, autoriteit, veilig, plat, httpsPort, httpPort,
    async stop() { await Promise.all([sluit(veilig), sluit(plat)]); fs.rmSync(tmp, { recursive: true, force: true }); }
  };
}

async function proef(fixture, extra) {
  return voerPubliekeTlsProef(Object.assign({
    appUrl: APP_URL,
    connectHost: '127.0.0.1',
    httpsPort: fixture.httpsPort,
    httpPort: fixture.httpPort,
    trustAnchors: [fixture.autoriteit.caCertPem],
    timeoutMs: 3000
  }, extra || {}));
}

test('publieke TLS-proef bewijst trust, APP_URL-hostname, looptijd, HSTS en canonieke redirect', async () => {
  const f = await randFixture();
  try {
    const bewijs = await proef(f, { releaseCommit: 'a'.repeat(40), eisReleaseCommit: true });
    assert.equal(bewijs.formaat, FORMAAT);
    assert.equal(bewijs.geslaagd, true);
    assert.equal(bewijs.appUrl, 'https://app.rtg.example.test');
    assert.equal(bewijs.connectMode, 'loopback-met-publieke-SNI');
    assert.equal(bewijs.releaseCommit, 'a'.repeat(40));
    assert.equal(bewijs.tls.authorized, true);
    assert.match(bewijs.tls.subjectAltName, /DNS:app\.rtg\.example\.test/);
    assert.equal(bewijs.tls.protocol, 'TLSv1.3');
    assert.equal(bewijs.ready.status, 200);
    assert.equal(bewijs.ready.hsts.maxAge, 31536000);
    assert.equal(bewijs.https.status, 200);
    assert.deepEqual(bewijs.redirect, { status: 301,
      location: 'https://app.rtg.example.test/__rtg_tls_redirect_probe?bron=release' });
    assert.equal(valideerPubliekeTlsBewijs(bewijs, {
      appUrl: APP_URL,
      releaseCommit: 'a'.repeat(40),
      eisPubliekeDns: false
    }).ok, true);
    assert.throws(() => valideerPubliekeTlsBewijs({ ...bewijs, releaseCommit: 'b'.repeat(40) }, {
      appUrl: APP_URL, releaseCommit: 'a'.repeat(40), eisPubliekeDns: false
    }), /releasecommit/);
    assert.throws(() => valideerPubliekeTlsBewijs(bewijs, {
      appUrl: APP_URL, releaseCommit: 'a'.repeat(40)
    }), /loopbackproef/);
  } finally { await f.stop(); }
});

/* DE SLEUTELUITWISSELING. Elke rand hieronder is een echte server met een andere
   instelling; OpenSSL beslist aan beide kanten. */
test('de volledige proef legt vast dat de rand een handdruk met alleen hybride groepen aanneemt', async () => {
  const f = await randFixture();
  try {
    const { hybrideHanddruk: h, tls } = await proef(f);
    assert.deepEqual(h.aangeboden, beleid.HYBRIDE, 'er stond niets klassieks in het aanbod');
    assert.equal(h.protocol, 'TLSv1.3');
    assert.equal(h.adres, '127.0.0.1', 'welk eindpunt er antwoordde');
    assert.equal(h.gemetenMet, beleid.runtime());
    // Node 22 noemt de groep niet. Dan staat er niets, en niet wat wij hopen.
    assert.equal(h.groep, NOEMT_GROEP ? 'X25519MLKEM768' : null);
    assert.equal(tls.hybride, NOEMT_GROEP ? true : null, 'en een gewone client krijgt hem ook');
  } finally { await f.stop(); }
});

test('een rand zonder hybride groep zakt met zijn eigen code; de gezondheidscontrole blijft daarvan af', async () => {
  const f = await randFixture({ tls: { ecdhCurve: 'X25519:prime256v1' } });
  try {
    await assert.rejects(() => proef(f), e => e.code === 'RTG_TLS_KWANTUM' && /wordt geweigerd/.test(e.message));
    const klaar = await proef(f, { readinessOnly: true });
    assert.equal(klaar.geslaagd, true);
    assert.equal(klaar.tls.hybride, false, 'ook daar staat wat er is afgesproken');
    assert.equal(klaar.hybrideHanddruk, undefined);
  } finally { await f.stop(); }
});

test('kunnen is niet genoeg: een rand die een gewone client klassiek bedient, zakt ook', async () => {
  const f = await randFixture({ tls: { ecdhCurve: 'X25519:X25519MLKEM768' } });
  try {
    await assert.rejects(() => proef(f), e => e.code === 'RTG_TLS_KWANTUM' && /koos voor een gewone client X25519/.test(e.message));
  } finally { await f.stop(); }
});

test('TLS 1.2 is geen vrijgavebewijs meer, ook niet voor de gezondheidscontrole', async () => {
  const f = await randFixture({ tls: { maxVersion: 'TLSv1.2' } });
  try {
    for (const readinessOnly of [false, true])
      await assert.rejects(() => proef(f, { readinessOnly }), e => e.code === 'RTG_TLS_PROTOCOL' && /TLSv1\.2/.test(e.message));
  } finally { await f.stop(); }
});

/* De machine die meet, mag de uitslag niet maken: niet door wat haar Node niet
   kan, en niet door een instelling die voor de app bedoeld was. */
test('een Node die het zelf niet kan, zegt dat het niet te meten is; het beleid van de meter telt niet mee', async () => {
  const f = await randFixture();
  const invoer = { appUrl: APP_URL, connectHost: '127.0.0.1', httpsPort: f.httpsPort, httpPort: f.httpPort,
    trustAnchors: [f.autoriteit.caCertPem], timeoutMs: 3000 };
  const meet = (vlaggen, env) => new Promise(klaar => execFile(process.execPath, [...vlaggen, '-e', `
      const { voerPubliekeTlsProef: voer } = require('./scripts/lib/publieke-tls-proef');
      const invoer = ${JSON.stringify(invoer)};
      (async () => {
        const klaar = await voer({ ...invoer, readinessOnly: true });
        const vol = await voer(invoer).then(() => 'groen', e => e.code);
        console.log(JSON.stringify({ readiness: klaar.geslaagd, vol }));
      })();`], { cwd: ROOT, env: { ...process.env, ...env } }, (fout, stdout, stderr) => klaar(stdout || stderr)));
  try {
    assert.deepEqual(JSON.parse(await meet(['--require', path.join(__dirname, 'lib', 'node-zonder-mlkem.cjs')])),
      { readiness: true, vol: 'RTG_TLS_KWANTUM_ONMEETBAAR' });
    assert.deepEqual(JSON.parse(await meet([], { RTG_TLS_BELEID: 'klassiek' })), { readiness: true, vol: 'groen' });
  } finally { await f.stop(); }
});

/* Wat er werkelijk over de lijn gaat: de groepen (extensie 10) en de versies
   (extensie 43) uit de ClientHello. Of het aanbod niets klassieks bevat, is zo te
   lezen in plaats van af te leiden uit wie het weigert. */
function leesClientHello(b) {
  let p = 5 + 4 + 2 + 32;                       // record, handdruk, versie, willekeur
  p += 1 + b[p];                                // sessie
  p += 2 + b.readUInt16BE(p);                   // suites
  p += 1 + b[p];                                // compressie
  const eind = p + 2 + b.readUInt16BE(p), uit = {};
  for (p += 2; p < eind; p += 4 + b.readUInt16BE(p + 2)) uit[b.readUInt16BE(p)] = b.subarray(p + 4, p + 4 + b.readUInt16BE(p + 2));
  const getallen = d => Array.from({ length: d.length >> 1 }, (_, i) => d.readUInt16BE(i * 2));
  return { groepen: getallen(uit[10].subarray(2)), versies: getallen(uit[43].subarray(1)) };
}

test('de tweede handdruk biedt niets anders aan dan hybride groepen en TLS 1.3', async () => {
  let gelezen = null;
  const server = net.createServer(s => {
    let b = Buffer.alloc(0);
    s.on('error', () => {});
    s.on('data', d => {
      b = Buffer.concat([b, d]);
      if (b.length >= 5 && b.length >= 5 + b.readUInt16BE(3)) { gelezen = leesClientHello(b); s.destroy(); }
    });
  });
  const poort = await luister(server);
  try {
    await meetHybride({ host: '127.0.0.1', port: poort, servername: 'app.rtg.example.test', timeoutMs: 3000 });
    // X25519MLKEM768, SecP256r1MLKEM768 en SecP384r1MLKEM1024 in het IANA-register
    assert.deepEqual(gelezen, { groepen: [0x11ec, 0x11eb, 0x11ed], versies: [0x0304] });
  } finally { await sluit(server); }
});

test('de hybride handdruk houdt "nee" en "niet gemeten" uit elkaar', async () => {
  const f = await randFixture({ tls: { ciphers: 'TLS_AES_128_GCM_SHA256' } });
  const vals = await randFixture({ selfSigned: true });
  const dicht = net.createServer(s => { s.on('error', () => {}); s.once('data', () => s.destroy()); });
  const dichtPoort = await luister(dicht);
  try {
    const meet = (port, ca) => meetHybride({ host: '127.0.0.1', port, servername: 'app.rtg.example.test', ca, timeoutMs: 3000 });
    const ca = [f.autoriteit.caCertPem];
    assert.equal((await meet(f.httpsPort, ca)).kan, true, 'een rand die bij AES-128 blijft, zakt niet op zijn suite');
    const brak = await meet(dichtPoort, ca);
    assert.equal(brak.kan, false);
    assert.match(brak.reden, /kwam niet rond/);
    const vreemd = await meet(vals.httpsPort, ca);
    assert.equal(vreemd.kan, null, 'een vreemde aan de lijn zegt niets over de rand');
    assert.match(vreemd.reden, /self-signed/i);
    await sluit(dicht);
    const weg = await meet(dichtPoort, ca);
    assert.equal(weg.kan, null, 'geen verbinding is geen meting');
    assert.equal(weg.fout.code, 'ECONNREFUSED');
  } finally { await Promise.all([f.stop(), vals.stop(), sluit(dicht)]); }
});

test('de lezer neemt alleen v2 aan, en alleen met een geslaagde hybride handdruk', async () => {
  const f = await randFixture();
  try {
    const goed = await proef(f, { releaseCommit: 'a'.repeat(40) });
    const keur = b => valideerPubliekeTlsBewijs(b, { appUrl: APP_URL, releaseCommit: 'a'.repeat(40), eisPubliekeDns: false });
    assert.equal(keur(goed).formaat, 'rtg-publieke-tls-proef-v2');
    const h = goed.hybrideHanddruk, met = extra => ({ ...goed, hybrideHanddruk: { ...h, ...extra } });
    assert.throws(() => keur({ ...goed, formaat: 'rtg-publieke-tls-proef-v1' }), { code: 'RTG_TLS_BEWIJS' });
    assert.throws(() => keur({ ...goed, tls: { ...goed.tls, protocol: 'TLSv1.2' } }), { code: 'RTG_TLS_BEWIJS_PEER' });
    const { hybrideHanddruk, ...zonder } = goed;
    for (const [wat, bewijs] of Object.entries({
      'geen tweede handdruk': zonder,
      'niets aangeboden': met({ aangeboden: [] }),
      'iets klassieks in het aanbod': met({ aangeboden: h.aangeboden.concat('X25519') }),
      'een groep die niet is aangeboden': met({ groep: 'X25519' }),
      'TLS 1.2': met({ protocol: 'TLSv1.2' }),
      'een gewone client kreeg klassiek': { ...goed, tls: { ...goed.tls, hybride: false } }
    })) assert.throws(() => keur(bewijs), { code: 'RTG_TLS_BEWIJS_KWANTUM' }, wat);
  } finally { await f.stop(); }
});

test('een onbekend self-signed certificaat faalt dicht', async () => {
  const f = await randFixture({ selfSigned: true });
  try {
    await assert.rejects(() => proef(f, { trustAnchors: [] }), /self-signed|certificate|verify|issuer/i);
  } finally { await f.stop(); }
});

test('een vertrouwde keten voor de verkeerde SAN/hostname faalt dicht', async () => {
  const f = await randFixture({ certHost: 'aanvaller.example.test' });
  try {
    await assert.rejects(() => proef(f), /altnames|hostname|certificate|app\.rtg\.example\.test/i);
  } finally { await f.stop(); }
});

test('een certificaat met minder dan veertien dagen marge blokkeert de release', async () => {
  const f = await randFixture({ days: 5 });
  try {
    await assert.rejects(() => proef(f), /minder dan 14 dagen/);
  } finally { await f.stop(); }
});

test('ontbrekende, korte en onvolledige HSTS blokkeren', async () => {
  for (const hsts of [null, 'max-age=60; includeSubDomains', 'max-age=31536000']) {
    const f = await randFixture({ hsts });
    try { await assert.rejects(() => proef(f), /Strict-Transport-Security|HSTS/); }
    finally { await f.stop(); }
  }
  assert.throws(() => keurHsts('max-age=31536000, max-age=31536000; includeSubDomains'), /meermaals/);
});

test('poort 80 moet permanent en exact naar dezelfde APP_URL-route sturen', async () => {
  for (const opties of [
    { redirectStatus: 302 },
    { location: 'https://aanvaller.example.test/' },
    { location: 'http://app.rtg.example.test/' }
  ]) {
    const f = await randFixture(opties);
    try { await assert.rejects(() => proef(f), /HTTP|doorsturen|dezelfde route/); }
    finally { await f.stop(); }
  }
  const url = keurAppUrl(APP_URL);
  assert.throws(() => keurRedirect({ status: 301, location: 'https://app.rtg.example.test/verkeerd' }, url, '/'), /dezelfde route/);
});

test('de lokale verbindingsomleiding kan hostname/trust nooit vervangen', async () => {
  await assert.rejects(() => voerPubliekeTlsProef({ appUrl: APP_URL, connectHost: '10.0.0.5' }), /uitsluitend naar loopback/);
  await assert.rejects(() => voerPubliekeTlsProef({ appUrl: APP_URL, eisReleaseCommit: true }), /releasecommit/);
  for (const url of ['http://app.rtg.example.test', 'https://127.0.0.1', 'https://localhost',
    'https://user:pass@app.rtg.example.test', 'https://app.rtg.example.test:444'])
    assert.throws(() => keurAppUrl(url), /APP_URL/);
});

test('deploy, containerhealth en publieke probe bevatten geen TLS-bypass meer', () => {
  const live = fs.readFileSync(path.join(ROOT, 'scripts/docker/live.sh'), 'utf8');
  const overlay = fs.readFileSync(path.join(ROOT, 'docker-compose.live.yml'), 'utf8');
  const cli = fs.readFileSync(path.join(ROOT, 'scripts/publieke-tls-proef.js'), 'utf8');
  const monitor = fs.readFileSync(path.join(ROOT, '.github/workflows/live-monitor.yml'), 'utf8');
  assert.doesNotMatch(live, /--insecure|curl\s+(?:-[^\s]*k\b|--insecure)/);
  assert.doesNotMatch(overlay, /rejectUnauthorized\s*:\s*false/);
  assert.doesNotMatch(cli, /--ca(?:=|\b)|rejectUnauthorized\s*:\s*false/);
  assert.match(live, /publieke-tls-proef\.js" "\$APP_URL"[\s\\]*--connect-host=127\.0\.0\.1/);
  assert.match(live, /--bewijs=\.release\/publieke-tls-bewijs\.json/);
  assert.match(live, /--eis-release-commit/);
  assert.match(live, /require\("\/app\/release-bewijs\.json"\)[\s\S]*RTG_RELEASE_COMMIT="\$probe_commit"/,
    'de echte DNS/TLS-proef moet aan de commit uit het draaiende image zijn gebonden');
  assert.match(overlay, /publieke-tls-proef\.js.*--env-file=\/run\/secrets\/rtg_env.*--readiness-only/);
  assert.match(monitor, /--eis-release-commit[\s\S]*RTG_RELEASE_COMMIT:.*RTG_LIVE_COMMIT/,
    'de onafhankelijke monitor moet zijn TLS-bewijs aan de uitgerolde commit binden');
  assert.match(monitor,
    /set \+e[\s\S]*publieke-tls-proef\.js[\s\S]*TLS_STATUS=\$\?[\s\S]*sonde\.js[\s\S]*SONDE_STATUS=\$\?[\s\S]*set -e/,
    'een rode strenge vrijgaveproef mag de gewone gebruikerssonde niet overslaan');
  assert.match(monitor, /triage\.js --uit=sonde\.json --tls=tls-bewijs\.json/,
    'triage moet beide onafhankelijke bewijzen ontvangen');
});

test('de CLI bewaart ook een rode, niet als succes te verwarren proef', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-tls-rood-'));
  try {
    const bewijsPad = path.join(tmp, 'tls.json');
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/publieke-tls-proef.js'),
      'https://127.0.0.1', '--bewijs=' + bewijsPad, '--stil'], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const bewijs = JSON.parse(fs.readFileSync(bewijsPad, 'utf8'));
    assert.equal(bewijs.formaat, FORMAAT);
    assert.equal(bewijs.geslaagd, false);
    assert.equal(bewijs.foutcode, 'RTG_TLS_APP_URL');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
