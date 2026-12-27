'use strict';
/* Elke TLS-deur van de app onder hetzelfde beleid, met echte handdrukken.

   Het beleid zelf staat in test/tls-beleid.test.js. Hier gaat het om de deuren:
   de voordeur (lib/tls.js), het HTTP/2-pad (lib/http2.js), de deur van het trio
   op het eigen netwerk, IMAP en inkomende post. Vier daarvan draaiden op de kale
   standaard van Node en namen een client aan die niets anders kende dan TLS 1.2
   met CBC en SHA-1. En de voordeur verloor bij het herladen van het certificaat
   zijn mTLS-anker, zonder dat iemand het merkte.

   Draai los: node --test test/tls-deuren.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const x509 = require('../server/lib/x509');
const { maakCA } = require('../server/lib/ca');
const { vrijePoortReeks } = require('./helper');
const { NOEMT_GROEP, EC, luister, sluit, handdruk } = require('./lib/handdruk');

const WEB = 'GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n';
const app = (req, res) => res.end('ok');

/* Een omgevingswaarde alleen voor de duur van `werk`. Elke deur leest zijn beleid
   bij het opzetten, dus de server moet binnen `werk` ontstaan. */
async function met(env, werk) {
  const was = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  Object.assign(process.env, env);
  try { return await werk(); }
  finally { for (const [k, v] of Object.entries(was)) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
}

/* De keuring van een deur. `klop(opties)` doet een handdruk met die deur. `post`
   is de mailpoort: daar mogen TLS 1.2 en AES-128 wel, want de rest van de wereld
   moet kunnen afleveren. CBC met SHA-1 mag nergens. */
async function keurDeur(naam, klop, { stand = 'voorkeur', post = false } = {}) {
  const hybride = await klop({ ecdhCurve: 'X25519MLKEM768', minVersion: 'TLSv1.3' });
  assert.equal(hybride.ok, true, naam + ': een client die alleen hybride kent: ' + JSON.stringify(hybride));
  if (NOEMT_GROEP) assert.equal(hybride.groep, 'X25519MLKEM768', naam);
  const wil = await klop({ ecdhCurve: 'X25519:X25519MLKEM768' });
  assert.notEqual(wil.hybride, false, naam + ': een client die klassiek voorop zet maar hybride kan, hoort hybride te krijgen');
  const klassiek = await klop({ ecdhCurve: 'X25519' });
  if (stand === 'eis' && !post) assert.equal(klassiek.ok, false, naam + ': onder eis kwam een klassieke client binnen');
  else assert.equal(klassiek.hybride, false, naam + ': een klassieke client: ' + JSON.stringify(klassiek));
  assert.equal((await klop({ maxVersion: 'TLSv1.2', ciphers: 'ECDHE-ECDSA-AES128-SHA' })).ok, false, naam + ': TLS 1.2 met CBC en SHA-1 kwam binnen');
  const oud = await klop({ maxVersion: 'TLSv1.2' });
  assert.equal(oud.ok, post, naam + ': TLS 1.2: ' + JSON.stringify(oud));
  const smal = await klop({ ciphers: 'TLS_AES_128_GCM_SHA256', minVersion: 'TLSv1.3' });
  assert.equal(smal.ok, post, naam + ': een client die alleen AES-128 kent: ' + JSON.stringify(smal));
}

test('de voordeur: met HTTP/2 en zonder, en onder eis', async () => {
  const { maakServer } = require('../server/lib/tls');
  for (const [naam, env, stand] of [['HTTP/2', {}, 'voorkeur'], ['HTTP/1.1', { RTG_TLS_HTTP2: '0' }, 'voorkeur'],
    ['eis', { RTG_TLS_BELEID: 'eis' }, 'eis']])
    await met(env, async () => {
      const server = maakServer(app, { cert: EC.certPem, key: EC.keyPem });
      const poort = await luister(server);
      try { await keurDeur('voordeur ' + naam, o => handdruk(poort, o, WEB), { stand }); } finally { await sluit(server); }
    });
});

test('de voordeur: RTG_TLS_MIN=1.2 laat een oude client toe, met AEAD en zonder CBC', async () => {
  const { maakServer } = require('../server/lib/tls');
  await met({ RTG_TLS_MIN: '1.2' }, async () => {
    const server = maakServer(app, { cert: EC.certPem, key: EC.keyPem });
    const poort = await luister(server);
    try {
      const oud = await handdruk(poort, { maxVersion: 'TLSv1.2' }, WEB);
      assert.equal(oud.protocol, 'TLSv1.2');
      assert.equal(oud.suite, 'ECDHE-ECDSA-AES256-GCM-SHA384');
      assert.equal((await handdruk(poort, { maxVersion: 'TLSv1.2', ciphers: 'ECDHE-ECDSA-AES128-SHA' }, WEB)).ok, false);
    } finally { await sluit(server); }
  });
});

/* Het bord leest de instelling en niet de verbinding. Dus hier de andere helft:
   een echte voordeur onder dezelfde instelling, en doet die wat het bord zegt? */
test('het techniekbord (TLS-01) zegt over de voordeur wat die ook doet', async () => {
  const { maakServer } = require('../server/lib/tls');
  const { CHECKS } = require('../server/techniek');
  const bord = CHECKS.find(c => c.code === 'TLS-01');
  for (const [env, status, zegt, klassiekMag, oudMag] of [
    [{ RTG_TLS: '1' }, 'ok', /beleid "voorkeur", vloer TLSv1\.3/, true, false],
    [{ RTG_TLS: '1', RTG_TLS_BELEID: 'eis' }, 'ok', /beleid "eis", vloer TLSv1\.3/, false, false],
    [{ RTG_TLS: '1', RTG_TLS_BELEID: 'klassiek' }, 'waarschuwing', /staat UIT/, true, false],
    [{ RTG_TLS: '1', RTG_TLS_MIN: '1.2' }, 'waarschuwing', /TLS 1\.2 weer toe/, true, true]
  ]) await met(env, async () => {
    const uit = await bord.run();
    assert.equal(uit.status, status, JSON.stringify(env) + ' ' + uit.detail);
    assert.match(uit.detail, zegt);
    const server = maakServer(app, { cert: EC.certPem, key: EC.keyPem });
    const poort = await luister(server);
    try {
      const mag = async opties => (await handdruk(poort, opties, WEB)).ok;
      assert.equal(await mag({ ecdhCurve: 'X25519MLKEM768' }), env.RTG_TLS_BELEID !== 'klassiek', 'hybride bij ' + uit.detail);
      assert.equal(await mag({ ecdhCurve: 'X25519' }), klassiekMag, 'klassiek bij ' + uit.detail);
      assert.equal(await mag({ maxVersion: 'TLSv1.2' }), oudMag, 'TLS 1.2 bij ' + uit.detail);
    } finally { await sluit(server); }
  });
  // zonder eigen TLS weet het bord niets van de voordeur, en dat is geen groen bolletje
  await met({ RTG_TLS: '0' }, async () => {
    const uit = await bord.run();
    assert.equal(uit.status, 'waarschuwing');
    assert.match(uit.detail, /voor de app \(tunnel, proxy of CDN\).*npm run rand/);
  });
  await met({ RTG_TLS: '1', RTG_TLS_BELEID: 'streng' }, async () => assert.equal((await bord.run()).status, 'fout'));
});

test('het HTTP/2-pad met een certificaat is dezelfde deur; een pad dat niet klopt breekt', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-tlsdeur-'));
  const cert = path.join(map, 'c.pem'), key = path.join(map, 'k.pem');
  fs.writeFileSync(cert, EC.certPem); fs.writeFileSync(key, EC.keyPem, { mode: 0o600 });
  try {
    await met({ RTG_TLS_CERT: cert, RTG_TLS_KEY: key }, async () => {
      const server = require('../server/lib/http2').maakServer(app);
      const poort = await luister(server);
      try { await keurDeur('http2', o => handdruk(poort, o, WEB)); } finally { await sluit(server); }
    });
    await met({ RTG_TLS_CERT: cert, RTG_TLS_KEY: key + '.weg' }, async () =>
      assert.throws(() => require('../server/lib/http2').maakServer(app), { code: 'ENOENT' }));
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

test('IMAP over TLS', async () => {
  const [poort] = await vrijePoortReeks(1);
  const server = await require('../server/imap-server')({ poort, tlsOpties: { key: EC.keyPem, cert: EC.certPem } }).start();
  try { await keurDeur('imap', o => handdruk(poort, o)); } finally { await sluit(server); }
});

/* STARTTLS zoals een verzendende mailserver het doet: eerst platte tekst, dan de
   overschakeling op DEZELFDE verbinding. */
function naarStarttls(poort) {
  return new Promise((klaar, stuk) => {
    const s = net.connect(poort, '127.0.0.1');
    let fase = 0;
    s.on('error', stuk);
    s.on('data', d => {
      const t = String(d);
      if (fase === 0 && /^220 /.test(t)) { fase = 1; s.write('EHLO afzender.test\r\n'); }
      else if (fase === 1 && /STARTTLS/.test(t)) { fase = 2; s.write('STARTTLS\r\n'); }
      else if (fase === 2 && /^220 /.test(t)) { s.removeAllListeners('data'); s.removeListener('error', stuk); klaar(s); }
    });
  });
}

test('inkomende post met STARTTLS: hybride voorop, oude afzenders met AEAD mogen, ook onder eis', async () => {
  const [poort] = await vrijePoortReeks(1);
  const server = await require('../server/smtp-in-server')({ aanname: {}, naam: 'rtg.test', poort, tlsOpties: { key: EC.keyPem, cert: EC.certPem } }).start();
  const klop = async o => handdruk(0, { ...o, socket: await naarStarttls(poort) }, 'EHLO afzender.test\r\n');
  try {
    await keurDeur('smtp-in', klop, { post: true });
    await met({ RTG_TLS_BELEID: 'eis' }, () => keurDeur('smtp-in onder eis', klop, { stand: 'eis', post: true }));
  } finally { await sluit(server); }
});

test('de deur van het trio op het eigen netwerk (npm run telefoon)', async () => {
  const reeks = await vrijePoortReeks(14);
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-triodeur-'));
  const kind = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'trio.js')], { stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH, HOME: map, RTG_DATA_DIR: map, STUN_UIT: '1', NODE_ENV: 'test', RTG_LOKAAL_TLS: '1',
      PORT: String(reeks[0]), RTG_TRIO_BASIS: String(reeks[0] + 1) } });
  let uit = ''; kind.stdout.on('data', d => { uit += d; }); kind.stderr.on('data', d => { uit += d; });
  const weg = new Promise(klaar => kind.on('exit', klaar));
  try {
    for (let i = 0; i < 200 && !/luistert op https/.test(uit); i++) await new Promise(r => setTimeout(r, 50));
    assert.match(uit, /luistert op https/, uit.slice(-600));
    /* Een kapot verzoek, want dat beantwoordt de poortwachter zelf (400) zonder op
       de drie servers erachter te wachten; het gaat hier om de handdruk. */
    await keurDeur('trio', o => handdruk(reeks[0], o, 'X\r\n\r\n'));
  } finally { kind.kill('SIGTERM'); await weg; fs.rmSync(map, { recursive: true, force: true }); }
});

/* ------------------------------------------------ het certificaat herladen */

function pkiMap() {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-tlsherlaad-'));
  const eigen = maakCA({ dataDir: path.join(map, 'eigen') }), vreemd = maakCA({ dataDir: path.join(map, 'vreemd') });
  const client = (ca, cn) => { const c = ca.geefUitClient({ cn }); return { cert: c.certPem, key: c.keyPem, serial: c.serial }; };
  return { map, eigen, goed: client(eigen, 'zaakdoos-01'), weg: client(eigen, 'zaakdoos-weg'), vreemd: client(vreemd, 'vreemde'),
    server: cn => { const c = eigen.geefUitServer({ names: ['localhost'], cn }); return { cert: c.certPem, key: c.keyPem }; } };
}

for (const h2 of ['1', '0'])
  test('na een herlaad is het beleid hetzelfde: mTLS-anker, intrekkingslijst en groepen (RTG_TLS_HTTP2=' + h2 + ')', async () => {
    const p = pkiMap();
    p.eigen.trekIn(p.weg.serial);
    const eerst = p.server('eerste.test'), later = p.server('tweede.test');
    await met({ RTG_TLS_HTTP2: h2, RTG_TLS_BELEID: 'eis' }, async () => {
      const server = require('../server/lib/tls').maakServer(app, { ...eerst, ca: p.eigen.caCertPem, crl: p.eigen.crlPem() });
      const poort = await luister(server);
      const klop = o => handdruk(poort, o, WEB);
      async function keur(wanneer, cn) {
        const goed = await klop({ cert: p.goed.cert, key: p.goed.key });
        assert.equal(goed.ok, true, wanneer + ': onze eigen client wordt geweigerd: ' + JSON.stringify(goed));
        assert.equal(goed.cn, cn, wanneer);
        assert.equal((await klop({})).ok, false, wanneer + ': een client zonder certificaat kwam binnen');
        assert.equal((await klop({ cert: p.vreemd.cert, key: p.vreemd.key })).ok, false, wanneer + ': een client van een vreemde CA kwam binnen');
        assert.equal((await klop({ cert: p.weg.cert, key: p.weg.key })).ok, false, wanneer + ': een ingetrokken client kwam binnen');
        assert.equal((await klop({ cert: p.goed.cert, key: p.goed.key, ecdhCurve: 'X25519' })).ok, false, wanneer + ': klassiek kwam binnen onder eis');
        assert.equal((await klop({ cert: p.goed.cert, key: p.goed.key, maxVersion: 'TLSv1.2' })).ok, false, wanneer + ': TLS 1.2 kwam binnen');
      }
      try {
        await keur('bij de start', 'eerste.test');
        assert.equal(server.herlaadCert(later.cert, later.key), true);
        await keur('na de herlaad', 'tweede.test');
      } finally { await sluit(server); fs.rmSync(p.map, { recursive: true, force: true }); }
    });
  });

test('een mislukte herlaad is zichtbaar, en de deur houdt het vorige certificaat', async () => {
  const server = require('../server/lib/tls').maakServer(app, { cert: EC.certPem, key: EC.keyPem });
  const poort = await luister(server);
  const cn = async () => (await handdruk(poort, {}, WEB)).cn;
  const ander = x509.selfSigned({ names: ['localhost'], cn: 'nieuw.test' });
  const gezegd = []; const echt = console.error; console.error = (...a) => gezegd.push(a.join(' '));
  try {
    for (const [cert, key] of [['kapot', ander.keyPem], [ander.certPem, 'kapot'], [ander.certPem, EC.keyPem]]) {
      assert.equal(server.herlaadCert(cert, key), false);
      assert.ok(server.herlaadFout, 'de reden staat op de server');
      assert.equal(await cn(), 'localhost', 'de deur serveert nog');
    }
    assert.equal(gezegd.length, 3);
    for (const r of gezegd) assert.match(r, /het nieuwe certificaat is NIET geladen .*de deur houdt het vorige/);
    assert.match(gezegd[2], /KEY_VALUES_MISMATCH/, 'een certificaat bij een andere sleutel');
    assert.equal(server.herlaadCert(ander.certPem, ander.keyPem), true);
    assert.equal(server.herlaadFout, null);
    assert.equal(await cn(), 'nieuw.test');
  } finally { console.error = echt; await sluit(server); }
});
