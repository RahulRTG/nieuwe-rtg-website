'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn, spawnSync } = require('node:child_process');

const motor = require.resolve('../scripts/lib/pr-voorbereiding');
function omgeving(t) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-hostvoorbereiding-'));
  const afronden = [];
  t.after(async () => {
    for (const stop of afronden) await stop();
    fs.rmSync(map, { recursive: true, force: true });
  });
  const home = path.join(map, 'gebruiker');
  fs.mkdirSync(home);
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.RTG_VOORBEREIDING_LEASE;
  function repo(naam, bron) {
    const root = path.join(map, naam);
    fs.mkdirSync(root);
    const git = args => execFileSync('git', args, { cwd: root, env, stdio: 'pipe' });
    git(['init', '-q']);
    git(['config', 'user.name', 'RTG test']);
    git(['config', 'user.email', 'test@example.invalid']);
    fs.writeFileSync(path.join(root, '.gitignore'), '.release/\n');
    fs.writeFileSync(path.join(root, 'controle.js'), bron);
    git(['add', '.']);
    git(['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture']);
    return root;
  }
  const code = (root, producent = false) => `const m=require(${JSON.stringify(motor)});
    m.uitvoeren(${JSON.stringify(root)}, {${producent ? "doel:'prestatiebewijs'" : "stappen:[{fase:'bron',id:'controle',script:'controle.js',args:[]}]"},
      timeoutMs:10000, meld:()=>{if(process.send)process.send({begonnen:true});}})
    .then(r=>console.log(JSON.stringify({stand:r.stand,hergebruikt:r.hergebruikt})))
    .catch(e=>{console.error(e.message);process.exitCode=2;})
    .finally(()=>{if(process.connected)process.disconnect();});`;
  const draai = (root, producent = false) => spawnSync(process.execPath, ['-e', code(root, producent)], {
    env: { ...env, ...(producent ? { CI: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch',
      GITHUB_REPOSITORY: 'rtg/fixture', GITHUB_RUN_ID: '19', GITHUB_RUN_ATTEMPT: '1',
      GITHUB_WORKFLOW_REF: 'rtg/fixture/.github/workflows/ronde.yml@refs/heads/proef', GITHUB_WORKFLOW_SHA: 'a'.repeat(40) } : {}) },
    encoding: 'utf8', timeout: 15000 });
  async function houd(root) {
    const kind = spawn(process.execPath, ['-e', code(root)], { env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    let uitvoer = '', fouten = '';
    kind.stdout.on('data', b => { uitvoer += b; });
    kind.stderr.on('data', b => { fouten += b; });
    const einde = new Promise((resolve, reject) => {
      kind.once('error', reject);
      kind.once('close', status => resolve({ status, uitvoer, fouten }));
    });
    const stop = async () => {
      fs.mkdirSync(path.join(root, '.release'), { recursive: true });
      fs.writeFileSync(path.join(root, '.release', 'klaar'), 'klaar');
      return einde;
    };
    afronden.push(stop);
    await new Promise((resolve, reject) => {
      kind.once('message', resolve);
      kind.once('error', reject);
      kind.once('close', () => reject(new Error('voorbereiding startte niet: ' + fouten)));
    });
    return stop;
  }
  return { repo, draai, houd };
}
const wacht = 'const fs=require("node:fs"); const klaar=()=>fs.existsSync(".release/klaar");' +
  'const w=fs.watch(".release",()=>{if(klaar())w.close();});if(klaar())w.close();';
const meet = 'require("node:fs").writeFileSync(".release/uitgevoerd", "ja");';

test('aparte Git-repositories delen standaard één voorbereidingsslot op dezelfde host', async t => {
  const f = omgeving(t), eerste = f.repo('eerste', wacht), tweede = f.repo('tweede', meet);
  const stop = await f.houd(eerste);
  const bezet = f.draai(tweede);
  assert.equal(bezet.status, 2, 'een tweede checkout mag geen zware controles starten');
  assert.match(bezet.stderr, /voorbereiding actief of onderbroken/);
  assert.equal(fs.existsSync(path.join(tweede, '.release', 'uitgevoerd')), false);
  assert.equal(fs.existsSync(path.join(tweede, '.release', 'pr-voorbereiding', 'rapport.json')), false,
    'een bezette host is geen mislukte testronde');
  assert.equal((await stop()).status, 0);
  const vrij = f.draai(tweede);
  assert.equal(vrij.status, 0, vrij.stderr);
  assert.equal(JSON.parse(vrij.stdout).stand, 'VOORBEREID');
});

test('geverifieerd hergebruik blijft mogelijk terwijl een andere checkout meet', async t => {
  const f = omgeving(t), klaar = f.repo('klaar', meet), bezig = f.repo('bezig', wacht);
  assert.equal(f.draai(klaar).status, 0);
  const stop = await f.houd(bezig);
  const hergebruik = f.draai(klaar);
  assert.equal(hergebruik.status, 0, hergebruik.stderr);
  assert.equal(JSON.parse(hergebruik.stdout).hergebruikt, true);
  assert.equal((await stop()).status, 0);
});


test('het gesloten producentdoel krijgt geen tweede hostslot naast gewone voorbereiding', async t => {
  const f = omgeving(t), eerste = f.repo('actief', wacht), tweede = f.repo('producent', meet);
  const stop = await f.houd(eerste);
  const bezet = f.draai(tweede, true);
  assert.equal(bezet.status, 2);
  assert.match(bezet.stderr, /voorbereiding actief of onderbroken/);
  assert.equal(fs.existsSync(path.join(tweede, '.release/pr-voorbereiding/rapport.json')), false);
  assert.equal((await stop()).status, 0);
});

// PR794-protocol: kleine processen, geen app, Docker of kwalificatieronde.
const slots = require('../scripts/lib/voorbereidingsslot');
function protocol(t) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-protocol-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  return { map, slot: path.join(map, 'host.lock') };
}
test('PR794 exacte kindomgeving lekt niets terug en transporteert een gevalideerde lease', async t => {
  const f = protocol(t), oud = process.env.RTG_PROTOCOL_GEHEIM;
  process.env.RTG_PROTOCOL_GEHEIM = 'mag-niet-mee';
  t.after(() => { if (oud === undefined) delete process.env.RTG_PROTOCOL_GEHEIM; else process.env.RTG_PROTOCOL_GEHEIM = oud; });
  await slots.metHost(f.map, async () => {
    const code = `const s=require(${JSON.stringify(require.resolve('../scripts/lib/voorbereidingsslot'))});
      s.metHost(process.cwd(),async()=>console.log(JSON.stringify({ geheim:process.env.RTG_PROTOCOL_GEHEIM,
        lease:!!process.env[s.OMGEVING], eigen:process.env.EIGEN }))).catch(e=>{console.error(e);process.exitCode=1;});`;
    const r = await slots.proces(process.execPath, ['-e', code], { cwd: f.map, env: { EIGEN: 'ja' }, timeout: 5000 });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.error, undefined);
    assert.deepEqual(JSON.parse(r.stdout), { lease: true, eigen: 'ja' });
  }, { hostslot: f.slot });
  assert.equal(fs.existsSync(f.slot), false);
});
test('PR794 replaygroep blijft geregistreerd tot gecontroleerde jobopruiming', async t => {
  const f = protocol(t);
  await slots.metHost(f.map, async () => {
    const r = await slots.proces('/bin/sh', ['-c', 'sleep 30 >/dev/null 2>&1 & echo $!'],
      { env: { PATH: process.env.PATH }, bewaarGroep: true, timeout: 5000 });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.error, undefined);
    assert.equal(fs.existsSync(r.groep.pad), true);
    const pid = Number(r.stdout.trim());
    assert.ok(pid > 1);
    process.kill(pid, 0);
    await slots.ruimGroep(r.groep);
    assert.equal(fs.existsSync(r.groep.pad), false);
    assert.ok(require('../scripts/lib/procinfo').isZombie(pid) !== false, 'geen uitvoerbaar achtergrondkind na jobopruiming');
  }, { hostslot: f.slot });
  assert.equal(fs.existsSync(f.slot), false);
});
test('PR794 onzekere cleanup houdt het hostslot vast', async t => {
  const f = protocol(t);
  await assert.rejects(slots.metHost(f.map, async () => {
    slots.opruiming(async () => { throw new Error('dienst blijft aantoonbaar staan'); });
  }, { hostslot: f.slot }), /Afloop is niet aantoonbaar/);
  assert.match(fs.readFileSync(path.join(f.slot, 'onzeker.log'), 'utf8'), /dienst blijft/);
  assert.equal(fs.existsSync(path.join(f.slot, 'eigenaar.json')), true);
});
test('PR794 valse geerfde lease start geen proces', t => {
  const f = protocol(t);
  const r = spawnSync(process.execPath, ['-e', `const s=require(${JSON.stringify(require.resolve('../scripts/lib/voorbereidingsslot'))});
    s.metHost(process.cwd(),async()=>console.log('gestart')).catch(e=>{console.error(e.message);process.exitCode=3;});`],
  { cwd: f.map, env: { ...process.env, RTG_VOORBEREIDING_LEASE: '{"slot":"/niet-bestaand","id":"vals"}' }, encoding: 'utf8' });
  assert.equal(r.status, 3);
  assert.match(r.stderr, /Ongeldige geërfde/);
  assert.equal(r.stdout, '');
});

test('PR794 SIGTERM en SIGHUP stoppen de stap voor vervolgwerk en geven het slot pas daarna vrij', async t => {
  const f = protocol(t), modulePad = require.resolve('../scripts/lib/voorbereidingsslot');
  for (const [signaal, verwacht] of [['SIGTERM', 143], ['SIGHUP', 129]]) {
    const slot = path.join(f.map, signaal), pidpad = path.join(f.map, signaal + '.pid'), later = pidpad + '.later';
    const code = `const s=require(${JSON.stringify(modulePad)});s.metHost(process.cwd(), async()=>{
      const r=await s.proces(process.execPath,['-e',${JSON.stringify(`require('fs').writeFileSync(${JSON.stringify(pidpad)},String(process.pid));setInterval(()=>{},1000);`)}], {env:{},timeout:10000});
      s.controleer();require('fs').writeFileSync(${JSON.stringify(later)},'onterecht');
    },{hostslot:${JSON.stringify(slot)}}).catch(e=>{process.exitCode=e.exitcode||1;});`;
    const kind = spawn(process.execPath, ['-e', code], { cwd: f.map, stdio: 'ignore' });
    const eind = new Promise((resolve, reject) => { kind.once('error', reject); kind.once('close', resolve); });
    t.after(() => { try { kind.kill('SIGKILL'); } catch (e) {} });
    const grens = Date.now() + 5000;
    while (!fs.existsSync(pidpad) && Date.now() < grens) await new Promise(r => setTimeout(r, 20));
    assert.ok(fs.existsSync(pidpad), 'kind moet gestart zijn voor het signaal');
    const pid = Number(fs.readFileSync(pidpad, 'utf8'));
    kind.kill(signaal);
    assert.equal(await eind, verwacht);
    assert.equal(fs.existsSync(later), false);
    assert.equal(fs.existsSync(slot), false);
    assert.ok(require('../scripts/lib/procinfo').isZombie(pid) !== false);
  }
});
test('PR794 verdwenen uitvoerder laat geen levende groep en geeft zijn hostslot niet vrij', async t => {
  const f = protocol(t), pidpad = path.join(f.map, 'kind.pid');
  const code = `const s=require(${JSON.stringify(require.resolve('../scripts/lib/voorbereidingsslot'))});
    s.metHost(process.cwd(),()=>s.proces(process.execPath,['-e',${JSON.stringify(`require('fs').writeFileSync(${JSON.stringify(pidpad)},String(process.pid));setInterval(()=>{},1000);`)}],{env:{},timeout:10000}),
      {hostslot:${JSON.stringify(f.slot)}}).catch(()=>{});`;
  const kind = spawn(process.execPath, ['-e', code], { cwd: f.map, stdio: 'ignore' });
  const eind = new Promise(resolve => kind.once('close', resolve));
  const grens = Date.now() + 5000;
  while (!fs.existsSync(pidpad) && Date.now() < grens) await new Promise(r => setTimeout(r, 20));
  assert.ok(fs.existsSync(pidpad));
  const pid = Number(fs.readFileSync(pidpad, 'utf8'));
  kind.kill('SIGKILL'); await eind;
  while (require('../scripts/lib/procinfo').isZombie(pid) === false && Date.now() < grens) await new Promise(r => setTimeout(r, 20));
  assert.ok(require('../scripts/lib/procinfo').isZombie(pid) !== false);
  assert.equal(fs.existsSync(path.join(f.slot, 'eigenaar.json')), true, 'afgebroken eigenaar verleent nooit vrijgave');
});
test('PR794 mislukte groepsregistratie stopt ook een al gestart kleinkind en bewaart de lease', async t => {
  const f = protocol(t), pidpad = path.join(f.map, 'kleinkind.pid');
  const schrijf = fs.writeFileSync;
  let geweigerd = false, geregistreerdeFout;
  t.mock.method(fs, 'writeFileSync', (pad, ...args) => {
    if (!geweigerd && path.dirname(String(pad)) === path.join(f.slot, 'groepen')) {
      geweigerd = true;
      const grens = Date.now() + 3000;
      while (!fs.existsSync(pidpad) && Date.now() < grens) spawnSync('sleep', ['0.01']);
      throw new Error('fixture: registratie geweigerd');
    }
    return schrijf(pad, ...args);
  });
  await assert.rejects(slots.metHost(f.map, async () => {
    try {
      await slots.proces(process.execPath, ['-e',
        `process.on('SIGTERM',()=>{});process.stdout.write('x'.repeat(65536));const c=require('child_process').spawn('sleep',['30'],{stdio:'ignore'});require('fs').writeFileSync(${JSON.stringify(pidpad)},String(c.pid));setInterval(()=>{},1000);`],
      { env: { PATH: process.env.PATH }, timeout: 5000, maxBuffer: 8 });
    } catch (e) { geregistreerdeFout = e; throw e; }
  }, { hostslot: f.slot }), /Afloop is niet aantoonbaar/);
  assert.match(geregistreerdeFout.message, /fixture: registratie geweigerd/);
  assert.ok(fs.existsSync(pidpad), 'de fout volgt pas nadat het kleinkind startte');
  assert.ok(require('../scripts/lib/procinfo').isZombie(Number(fs.readFileSync(pidpad))) !== false);
  assert.match(fs.readFileSync(path.join(f.slot, 'onzeker.log'), 'utf8'), /niet worden geregistreerd/);
});
test('PR794 onverwachte watcheruitval stopt de opdracht en bewaart onzekerheid', async t => {
  const f = protocol(t), pidpad = path.join(f.map, 'kind.pid');
  await assert.rejects(slots.metHost(f.map, async () => {
    const resultaat = slots.proces(process.execPath, ['-e',
      `require('fs').writeFileSync(${JSON.stringify(pidpad)},String(process.pid));setInterval(()=>{},1000);`], { env: {}, timeout: 5000 });
    const grens = Date.now() + 3000;
    while (!fs.existsSync(pidpad) && Date.now() < grens) await new Promise(r => setTimeout(r, 10));
    assert.ok(fs.existsSync(pidpad));
    const groepen = fs.readdirSync(path.join(f.slot, 'groepen')).map(n => JSON.parse(fs.readFileSync(path.join(f.slot, 'groepen', n))));
    const groep = groepen.find(g => g.wachter);
    assert.ok(groep?.wachter.start);
    process.kill(groep.wachter.pid, 'SIGKILL');
    const uit = await resultaat;
    assert.equal(uit.error?.code, 'ETIMEDOUT');
    slots.controleer();
  }, { hostslot: f.slot }), /Afloop is niet aantoonbaar/);
  assert.ok(require('../scripts/lib/procinfo').isZombie(Number(fs.readFileSync(pidpad))) !== false);
  assert.match(fs.readFileSync(path.join(f.slot, 'onzeker.log'), 'utf8'), /wachter stopte onverwacht/);
});

test('PR794 buffergrens stopt de geregistreerde groep gecontroleerd', async t => {
  const f = protocol(t);
  await slots.metHost(f.map, async () => {
    const r = await slots.proces(process.execPath, ['-e', "process.stdout.write('x'.repeat(65536));setInterval(()=>{},1000);"],
      { env: {}, maxBuffer: 8, timeout: 5000 });
    assert.match(r.error.message, /buffergrens/);
    assert.equal(fs.existsSync(r.groep.pad), false);
    assert.ok(require('../scripts/lib/procinfo').isZombie(r.groep.pid) !== false);
  }, { hostslot: f.slot });
  assert.equal(fs.existsSync(f.slot), false);
});
test('PR794 onzekere cleanup van een geneste ingang blokkeert vervolgprocessen', async t => {
  const f = protocol(t), later = path.join(f.map, 'later');
  await assert.rejects(slots.metHost(f.map, async () => {
    const code = `const s=require(${JSON.stringify(require.resolve('../scripts/lib/voorbereidingsslot'))});
      s.metHost(process.cwd(),async()=>{s.opruiming(()=>{throw new Error('fixture: geneste dienst niet weg');});})
        .catch(e=>{console.error(e);process.exitCode=1;});`;
    const r = await slots.proces(process.execPath, ['-e', code], { env: {}, timeout: 5000 });
    assert.equal(r.status, 0, 'de gedeelde onzekerheid is ook na exit nul bindend');
    await assert.rejects(slots.proces(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(later)},'fout');`]), /geen vervolgwerk/);
  }, { hostslot: f.slot }), /Afloop is niet aantoonbaar/);
  assert.equal(fs.existsSync(later), false);
  assert.match(fs.readFileSync(path.join(f.slot, 'onzeker.log'), 'utf8'), /geneste dienst niet weg/);
});
test('PR794 Docker-client met status nul plus timeout of signaal blijft onzeker', async t => {
  const f = protocol(t), diensten = require('../scripts/lib/diensten'), OB = require('../scripts/lib/onderbreekbaar');
  for (const [i, probleem] of [{ fout: Object.assign(new Error('tijdslimiet'), { code: 'ETIMEDOUT' }) },
    { fout: new Error('spawnfout') }, { signal: 'SIGTERM' }].entries()) {
    const stub = t.mock.method(OB, 'draai', async () => ({ status: 0, stdout: '', stderr: '', ...probleem }));
    try {
      await assert.rejects(slots.metHost(f.map, async () => {
        const r = await diensten.start([{ naam: 'fixture', image: 'fixture:1', poorten: [] }], { ronde: 'fixture' });
        assert.equal(r.ok, false);
        assert.match(r.fout, /docker pull .* mislukte/);
      }, { hostslot: path.join(f.map, 'docker-' + i) }), /Afloop is niet aantoonbaar/);
    } finally { stub.mock.restore(); }
  }
});

test('PR794 dubbele schrijffout slaat cleanup van groep of watcher nooit over', async t => {
  const f = protocol(t), schrijf = fs.writeFileSync, voegToe = fs.appendFileSync;
  for (const registratie of [1, 2]) {
    const slot = path.join(f.map, 'slot-' + registratie), pidpad = path.join(f.map, 'kleinkind-' + registratie);
    const pids = new Set();
    let aantal = 0, meldingen = 0;
    const schrijven = t.mock.method(fs, 'writeFileSync', (pad, ...args) => {
      if (path.dirname(String(pad)) === path.join(slot, 'groepen')) {
        pids.add(JSON.parse(String(args[0])).pid);
        if (++aantal === registratie) {
          const grens = Date.now() + 3000;
          while (!fs.existsSync(pidpad) && Date.now() < grens) spawnSync('sleep', ['0.01']);
          throw Object.assign(new Error('fixture: groepsregistratie kan niet schrijven'), { code: 'ENOSPC' });
        }
      }
      return schrijf(pad, ...args);
    });
    const melden = t.mock.method(fs, 'appendFileSync', (pad, ...args) => {
      if (String(pad) === path.join(slot, 'onzeker.log')) {
        meldingen++;
        throw Object.assign(new Error('fixture: onzekerheid kan ook niet schrijven'), { code: 'ENOSPC' });
      }
      return voegToe(pad, ...args);
    });
    try {
      await assert.rejects(slots.metHost(f.map, () => slots.proces(process.execPath, ['-e',
        `const c=require('child_process').spawn('sleep',['30'],{stdio:'ignore'});require('fs').writeFileSync(${JSON.stringify(pidpad)},String(c.pid));setInterval(()=>{},1000);`],
      { env: { PATH: process.env.PATH }, timeout: 5000 }), { hostslot: slot }), /Afloop is niet aantoonbaar/);
      assert.equal(aantal, registratie, 'de beoogde registratie werd geweigerd');
      assert.equal(meldingen, 1, 'ook de onzekerheidsmelding kreeg een schrijffout');
      assert.ok(fs.existsSync(pidpad), 'het kleinkind startte vóór beide schrijffouten');
      pids.add(Number(fs.readFileSync(pidpad)));
      for (const pid of pids) assert.ok(require('../scripts/lib/procinfo').isZombie(pid) !== false, 'eigen proces ' + pid + ' is gestopt');
      assert.equal(fs.existsSync(path.join(slot, 'eigenaar.json')), true, 'onzekerheid in geheugen houdt de lease vast');
      assert.deepEqual(fs.readdirSync(path.join(slot, 'groepen')), []);
    } finally { schrijven.mock.restore(); melden.mock.restore(); }
  }
});

// Gecontroleerde interleaving: ps ziet de leider, maar de aparte identiteits-
// lezing vindt hem niet meer. Geen echte PID of signaal in deze modelproef.
function afloopModel(lijsten, starttijden, start = 1) {
  const gelezen = [], signalen = [], verwijderd = [], module = { exports: {} };
  require('node:vm').runInNewContext(fs.readFileSync(require.resolve('../scripts/lib/voorbereidingsproces'), 'utf8'), {
    module, setTimeout, clearTimeout, process: { kill: (...a) => signalen.push(a) },
    require: naam => {
      if (naam === 'node:fs') return { unlinkSync: p => verwijderd.push(p) };
      if (naam === './procinfo') return { procesStart: () => starttijden.shift() ?? null };
      if (naam === 'node:child_process') return { execFileSync: opdracht => {
        assert.equal(opdracht, 'ps');
        gelezen.push(opdracht);
        assert.ok(lijsten.length, 'Onbegrensde herlezing van procesgroepen');
        const waarde = lijsten.shift();
        if (waarde instanceof Error) throw waarde;
        return waarde;
      } };
      return require(naam);
    }
  });
  return { gelezen, signalen, verwijderd,
    draai: () => module.exports.ruimGroep({ pid: 41, start, pad: '/fixture/groep.json' }) };
}

test('procesafloop bevestigt een inmiddels volledig verdwenen groep zonder signaal', async () => {
  for (const vers of ['', '41 41 Z\n']) {
    const m = afloopModel(['41 41 S\n', vers, ''], [null]);
    await assert.doesNotReject(m.draai(), 'Verdwenen groep vereist een verse afwezigheidscontrole');
    assert.ok(m.gelezen.length <= 3, 'Afwezigheid vereist geen onbegrensde herlezing');
    assert.deepEqual(m.signalen, []);
    assert.deepEqual(m.verwijderd, ['/fixture/groep.json']);
  }
});
for (const [naam, lijsten, tijden, start, lezingen, fout] of [
  ['andere identiteit', ['41 41 S\n', ''], [2], 1, 1, /Procesidentiteit/],
  ['identiteit blijft onbekend', ['41 41 S\n', '41 41 S\n'], [null, null], 1, 2, /Procesidentiteit/],
  ['kind blijft leven', ['41 41 S\n', '42 41 S\n'], [null], 1, 2, /Procesidentiteit/],
  ['nieuwe leideridentiteit', ['41 41 S\n', '41 41 S\n'], [null, 2], 1, 2, /Procesidentiteit/],
  ['onleesbare verse lijst', ['41 41 S\n', 'onleesbaar'], [null], 1, 2, /niet betrouwbaar/],
  ['mislukte verse lijst', ['41 41 S\n', new Error('ps defect')], [null], 1, 2, /ps defect/],
  ['geen beginidentiteit', ['41 41 S\n', ''], [], null, 1, /Procesidentiteit/]
]) test('procesafloop blijft gesloten bij ' + naam, async () => {
  const m = afloopModel([...lijsten], [...tijden], start);
  await assert.rejects(m.draai(), fout);
  assert.ok(m.gelezen.length <= lezingen, 'Identiteitsonzekerheid mag niet onbeperkt herlezen');
  assert.deepEqual(m.signalen, [], 'Onzekere identiteit mag nooit een signaal krijgen');
  assert.deepEqual(m.verwijderd, [], 'Onzeker procesbewijs moet blijven staan');
});
