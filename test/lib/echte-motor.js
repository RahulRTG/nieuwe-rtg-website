/* DE ECHTE RUST-MOTOR VOOR EEN TOETS, en met opzet geen nagemaakte.

   De geldfouten die deze helper bestaan liet, waren met een nep-motor niet te
   zien: de JS-kant stuurde `pay-oplaad:BW-...` en de echte motor weigert elke
   sleutel die geen SHA-256 is. Een stub die alles aanneemt, keurt precies dat
   goed. Dus: de binary die `cargo build --release --locked` in motor/ maakt,
   een eigen map met een eigen sleutel en genesis, `init-state`, en pas dan
   starten op een vrije poort.

   Ontbreekt de binary, dan GOOIT start() met de bouwopdracht erbij. Overslaan
   zou een geldtoets groen laten staan die niets heeft gemeten (CI bouwt de
   motor voor de toetsscherven; zie .github/workflows/ci.yml). */
'use strict';
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const net = require('net');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..');
const BIN = process.env.RTG_TOETS_MOTOR_BIN || path.join(ROOT, 'motor', 'target', 'release', 'rtg-motor');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
/* Exact bronbereik: Cargo.toml, Cargo.lock en alle reguliere bestanden onder
   motor/src (recursief, relatieve POSIX-paden, lexicografisch gesorteerd).
   SHA256(UTF8('rtg-motor-bron-v1\n' + per bestand: pad + NUL + SHA256(bytes) + LF)).
   Geen build/meetregister: root bindt deze afdruk vóór/na zijn geslaagde build
   en de SHA256 van de resulterende binary in de bestaande meetbijlage. */
function motorBronBestanden() {
  const bestanden = ['motor/Cargo.toml', 'motor/Cargo.lock'];
  function loop(rel) {
    for (const naam of fs.readdirSync(path.join(ROOT, rel))) {
      const p = rel + '/' + naam, stat = fs.lstatSync(path.join(ROOT, p));
      if (stat.isDirectory()) loop(p);
      else if (stat.isFile()) bestanden.push(p);
      else throw Error('Niet-reguliere motorbron: ' + p);
    }
  }
  loop('motor/src');
  return bestanden.sort();
}
function motorBronAfdruk() {
  return sha('rtg-motor-bron-v1\n' + motorBronBestanden().map(p => p + '\0' + sha(fs.readFileSync(path.join(ROOT, p))) + '\n').join(''));
}
function bouwBinding(opties) {
  if (!opties.bronProef) return null;
  const bron = process.env.RTG_TOETS_MOTOR_BRON_SHA256, binary = process.env.RTG_TOETS_MOTOR_BIN_SHA256;
  if (![bron, binary].every(h => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h)))
    throw Error('Bronproef vereist door de build vastgelegde RTG_TOETS_MOTOR_BRON_SHA256 en RTG_TOETS_MOTOR_BIN_SHA256.');
  if (motorBronAfdruk() !== bron || sha(fs.readFileSync(BIN)) !== binary)
    throw Error('Motorbron/binary wijkt af van het vastgelegde buildbewijs. Bouw en meet opnieuw via de integrator.');
  return { bronSha256: bron, binarySha256: binary };
}
function vrijePoort(poort = 0) {
  return new Promise((ok, fout) => {
    const s = net.createServer();
    s.on('error', fout);
    s.listen(poort, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); });
  });
}

async function startEchteMotor(opties = {}) {
  if (!fs.existsSync(BIN)) throw new Error('De Rust-motor ontbreekt op ' + BIN + '. Bouw hem met ' +
    '`cargo build --release --locked --manifest-path motor/Cargo.toml`.');
  const bewijs = bouwBinding(opties);
  if (opties.bronProef && !/^g-[a-f0-9]{32}$/.test(opties.genesisId || ''))
    throw Error('Bronproef vraagt een expliciete eigen genesisId.');
  const genesisId = opties.genesisId || 'g-' + 'cd'.repeat(16);
  const poort = await vrijePoort(opties.poort || 0);
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-toetsmotor-'));
  const sleutel = path.join(map, 'key');
  fs.writeFileSync(sleutel, 'k-0123456789abcdef:' + 'ab'.repeat(32) + '\n', { mode: 0o600 });
  const env = Object.assign({}, process.env, {
    RTG_MOTOR_ADDR: '127.0.0.1:' + poort,
    RTG_MOTOR_DATA: path.join(map, 'state.json'), RTG_MOTOR_GIDS: path.join(map, 'gids.bin'),
    RTG_MOTOR_STATE_KEY_FILE: sleutel, RTG_MOTOR_EXPECT_GENESIS: genesisId,
    RTG_MOTOR_SALDI: '1', RTG_MOTOR_KLUIS: path.join(map, 'kluis.bin')
  });
  if (opties.token !== undefined) env.RTG_MOTOR_TOKEN = opties.token;
  const headers = { 'content-type': 'application/json' };
  if (env.RTG_MOTOR_TOKEN) headers['x-rtg-motor-token'] = env.RTG_MOTOR_TOKEN;
  const url = 'http://127.0.0.1:' + poort;
  let proc = null, exit = null, log = '', gestopt = false;
  const processen = [];
  async function pauzeer() {
    if (!proc) return;
    const oud = proc, klaar = exit;
    if (oud.exitCode === null && oud.signalCode === null) oud.kill('SIGKILL');
    await klaar; // daadwerkelijk EXIT, vóór herstel, poorthergebruik of verwijderen
    if (proc === oud) proc = null;
  }
  async function stop() {
    if (gestopt) return;
    try { await pauzeer(); }
    finally { gestopt = true; fs.rmSync(map, { recursive: true, force: true }); }
  }
  async function vraag(pad, body) {
    const r = await fetch(url + pad, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(2000) });
    return { status: r.status, body: await r.json().catch(() => null) };
  }
  async function hervat() {
    if (gestopt || proc) throw Error('Motor moet gepauzeerd en nog niet opgeruimd zijn.');
    bouwBinding(opties);
    await vrijePoort(poort);
    const kind = spawn(BIN, [], { env, cwd: map, stdio: ['ignore', 'ignore', 'pipe'] });
    proc = kind; let startFout;
    const fase = { pid: kind.pid, verlaten: false }; processen.push(fase);
    exit = new Promise(ok => {
      kind.once('error', e => { startFout = e; fase.verlaten = true; ok(); });
      kind.once('exit', () => { fase.verlaten = true; ok(); });
    });
    kind.stderr.on('data', d => { log += d; });
    let gereed = false;
    for (let i = 0; i < 200 && !gereed; i++) {
      if (startFout || fase.verlaten) break;
      try {
        const r = await vraag('/api/ready', {}), d = r.body && r.body.duurzaam;
        gereed = r.status === 200 && r.body.ok === true && d && d.gereed === true && d.genesisId === genesisId;
      } catch (_) { /* proces luistert nog niet */ }
      if (!gereed) await new Promise(r => setTimeout(r, 25));
    }
    if (!gereed || fase.verlaten) { await pauzeer(); throw Error('Motor niet duurzaam gereed: ' + (startFout || log)); }
    if (opties.bronProef) {
      const r = await vraag('/api/pay/boekbekend', { paar: { genesisId, boekingen: ['e', 'f'].map(k => ({
        economischeSleutel: 'pay-stap:' + k.repeat(64), van: 'extern:proef', naar: 'lid:proef',
        centen: 1, soort: 'terug', ref: 'gereedheidsproef'
      })) } });
      if (r.status !== 404 || r.body?.error !== 'Het volledige motorpaar is niet bevestigd.') {
        await pauzeer(); throw Error('Gebouwde motor heeft niet de nieuwe pure paarleespoort.');
      }
      bouwBinding(opties);
    }
  }
  try {
    const init = spawnSync(BIN, ['init-state'], { env, encoding: 'utf8', cwd: map });
    if (init.status !== 0) throw Error('init-state van de motor mislukte: ' + init.stderr);
    await hervat();
  } catch (e) { await stop(); throw e; }
  // Bestaande API blijft; stop is nu afwachtbaar en ruimt pas na procesexit op.
  const saldi = async () => (await vraag('/api/motor/saldi', {})).body;
  const saldo = async rek => Math.round(Number((await saldi())[rek] || 0));
  return { url, stop, saldi, saldo, boekguard: body => vraag('/api/pay/boekguard', body), log: () => log,
    genesisId, poort, bewijs, vraag, pauzeer, hervat,
    herstart: async () => { await pauzeer(); await hervat(); },
    processen: () => processen.map(p => ({ ...p })),
    financieleSnapshot: () => fs.readFileSync(env.RTG_MOTOR_DATA),
    herstelSnapshot: bytes => {
      if (proc || gestopt || !Buffer.isBuffer(bytes)) throw Error('Snapshotherstel alleen offline met expliciete bytes.');
      fs.writeFileSync(env.RTG_MOTOR_DATA, bytes);
    }
  };
}

module.exports = { startEchteMotor, MOTOR_BIN: BIN, motorBronAfdruk, motorBronBestanden };
