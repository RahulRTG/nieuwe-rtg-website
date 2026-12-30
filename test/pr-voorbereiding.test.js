'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawn } = require('node:child_process');
const motor = require('../scripts/lib/pr-voorbereiding');

function omgeving(t, bronnen) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-voorbereiding-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = args => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git(['init', '-q']);
  git(['config', 'user.name', 'RTG test']);
  git(['config', 'user.email', 'test@example.invalid']);
  fs.writeFileSync(path.join(root, '.gitignore'), '.release/\n');
  fs.writeFileSync(path.join(root, 'bron.txt'), 'oorspronkelijke bron\n');
  const stappen = Object.entries(bronnen).map(([id, bron]) => {
    fs.writeFileSync(path.join(root, id + '.js'), bron);
    return { fase: 'bron', id, script: id + '.js', args: [] };
  });
  const commit = () => {
    git(['add', '.']);
    git(['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture']);
  };
  commit();
  return { root, stappen, commit, map: path.join(root, '.release', 'pr-voorbereiding'),
    hostslot: path.join(root, '.release', 'hostslot') };
}

function draai(f, opties = {}) {
  return motor.uitvoeren(f.root, { hostslot: f.hostslot, ...opties });
}

test('releasevoorbereiding bindt uitsluitend de bestaande SUITE-bewijsuitzondering op bytes', async t => {
  const f = omgeving(t, { een: 'console.log("goed")' });
  const suite = path.join(f.root, 'SUITE.json');
  fs.writeFileSync(suite, '{"ronde":1}'); f.commit();
  fs.writeFileSync(suite, '{"ronde":2}');
  assert.throws(() => motor.kandidaat(f.root), /niet schoon/);
  const bron = motor.kandidaat(f.root, { release: true });
  const uit = await draai(f, { stappen: f.stappen, release: true });
  assert.equal(uit.stand, 'VOORBEREID');
  assert.deepEqual(uit.kandidaat, bron);
  assert.equal((await draai(f, { stappen: f.stappen, release: true })).hergebruikt, true);
  fs.writeFileSync(suite, '{"ronde":3}');
  assert.throws(() => motor.zelfde(f.root, bron), /veranderde/);
  assert.equal((await draai(f, { stappen: f.stappen, release: true })).hergebruikt, false);
  fs.writeFileSync(path.join(f.root, 'bron.txt'), 'andere bron');
  assert.throws(() => motor.kandidaat(f.root, { release: true }), /wijzigingen buiten/);
});

test('releasevoorbereiding weigert verdwenen of symbolische bewijsuitvoer', t => {
  const f = omgeving(t, { een: '' }), suite = path.join(f.root, 'SUITE.json');
  fs.writeFileSync(suite, '{}'); f.commit(); fs.unlinkSync(suite);
  assert.throws(() => motor.kandidaat(f.root, { release: true }), /SUITE/);
  fs.symlinkSync('bron.txt', suite);
  assert.throws(() => motor.kandidaat(f.root, { release: true }), /SUITE/);
});

test('dezelfde schone kandidaat hergebruikt alleen complete, ongewijzigde voorbereiding', async t => {
  const f = omgeving(t, { een: 'console.log("controle uitgevoerd")', twee: 'console.log("tweede controle")' });
  const uit = await draai(f, { stappen: f.stappen });
  assert.equal(uit.stand, 'VOORBEREID');
  assert.equal(uit.hergebruikt, false);
  assert.equal(motor.controleer(JSON.parse(fs.readFileSync(uit.rapportPad)), motor.kandidaat(f.root), f.stappen, f.map).stand, 'VOORBEREID');
  const weer = await draai(f, { stappen: f.stappen });
  assert.equal(weer.hergebruikt, true);
  assert.equal(weer.ronde, uit.ronde);
  fs.appendFileSync(path.join(f.map, uit.ronde, 'een.log'), 'veranderd');
  await assert.rejects(draai(f, { stappen: f.stappen }), /Uitvoer ontbreekt of is gewijzigd/);
});

test('een gewijzigde of ongevolgde bron kan nooit een oude voorbereiding hergebruiken', async t => {
  const f = omgeving(t, { een: 'console.log("goed")' });
  const uit = await draai(f, { stappen: f.stappen });
  fs.writeFileSync(path.join(f.root, 'nieuw.js'), 'module.exports = 1;');
  await assert.rejects(draai(f, { stappen: f.stappen }), /niet schoon/);
  f.commit();
  assert.throws(() => motor.controleer(JSON.parse(fs.readFileSync(uit.rapportPad)), motor.kandidaat(f.root), f.stappen, f.map), /andere kandidaat/);
  const nieuw = await draai(f, { stappen: f.stappen });
  assert.equal(nieuw.hergebruikt, false);
  assert.notEqual(nieuw.kandidaat.commit, uit.kandidaat.commit);
});

test('één ronde verzamelt onafhankelijke fouten en start dezelfde mislukte kandidaat niet vanzelf opnieuw', async t => {
  const f = omgeving(t, { een: 'process.exitCode = 1;', twee: 'process.exitCode = 2;' });
  const uit = await draai(f, { stappen: f.stappen });
  assert.equal(uit.stand, 'GEZAKT');
  assert.deepEqual(uit.stappen.map(s => s.exitcode), [1, 2]);
  await assert.rejects(draai(f, { stappen: f.stappen }), /al onderzocht/);
  const herhaald = await draai(f, { stappen: f.stappen, opnieuw: true });
  assert.equal(herhaald.stand, 'GEZAKT');
  assert.notEqual(herhaald.ronde, uit.ronde);
});

test('bronwijziging door een controle maakt de ronde ongeldig en stopt volgende controles', async t => {
  const f = omgeving(t, {
    een: 'require("node:fs").writeFileSync("bron.txt", "gewijzigd");',
    twee: 'throw new Error("mag niet meer starten");'
  });
  const uit = await draai(f, { stappen: f.stappen });
  assert.equal(uit.stand, 'ONGELDIG');
  assert.equal(uit.stappen.length, 1);
  assert.match(uit.fout, /niet schoon/);
});

test('bronfouten worden samen gemeld zonder een uitvoerende proef te starten', async t => {
  const f = omgeving(t, { een: 'process.exitCode = 1;', twee: 'process.exitCode = 2;',
    uitvoering: 'require("node:fs").writeFileSync(".release/gestart", "ja");' });
  f.stappen[2].fase = 'uitvoering';
  const uit = await draai(f, { stappen: f.stappen });
  assert.equal(uit.stand, 'GEZAKT');
  assert.equal(uit.geblokkeerdVanaf, 'uitvoering');
  assert.deepEqual(uit.stappen.map(s => s.exitcode), [1, 2]);
  assert.equal(fs.existsSync(path.join(f.root, '.release/gestart')), false);
});

test('een groene bronpoort laat de uitvoerende proef eenmaal door en hergebruikt compleet bewijs', async t => {
  const f = omgeving(t, { bron: 'console.log("bron gecontroleerd");',
    uitvoering: 'require("node:fs").appendFileSync(".release/gestart", "eenmaal");' });
  f.stappen[1].fase = 'uitvoering';
  const uit = await draai(f, { stappen: f.stappen });
  assert.equal(uit.stand, 'VOORBEREID');
  assert.equal((await draai(f, { stappen: f.stappen })).hergebruikt, true);
  assert.equal(fs.readFileSync(path.join(f.root, '.release/gestart'), 'utf8'), 'eenmaal');
});

test('een onbekende fase of broncontrole na uitvoering wordt voor de start geweigerd', async t => {
  const f = omgeving(t, { een: 'throw new Error("mag niet starten");', twee: '' });
  for (const stappen of [
    [{ ...f.stappen[0], fase: 'onbekend' }],
    [{ ...f.stappen[0], fase: undefined }],
    [{ ...f.stappen[0], fase: 'uitvoering' }, f.stappen[1]]
  ]) await assert.rejects(draai(f, { stappen }), /ongeldig voorbereidingsplan/);
  assert.equal(fs.existsSync(path.join(f.map, 'rapport.json')), false);
});

test('een lege, onvolledige, onderbroken of gemanipuleerde ronde is nooit groen', async t => {
  const f = omgeving(t, { een: 'console.log("goed")' });
  await assert.rejects(draai(f, { stappen: [] }), /Leeg of ongeldig/);
  const uit = await draai(f, { stappen: f.stappen });
  const rapport = JSON.parse(fs.readFileSync(uit.rapportPad));
  const controleer = r => motor.controleer(r, motor.kandidaat(f.root), f.stappen, f.map);
  assert.throws(() => controleer({ ...rapport, stand: 'BEZIG' }), /Geen voltooide/);
  assert.throws(() => controleer({ ...rapport, stappen: [] }), /rapport is gewijzigd/);
  const { rapportHash, ...leeg } = { ...rapport, stappen: [] };
  assert.throws(() => controleer({ ...leeg, rapportHash: motor.hash(leeg) }), /mist verplichte controles/);
  fs.unlinkSync(path.join(f.map, uit.ronde, 'een.log'));
  assert.throws(() => controleer(rapport), /ENOENT/);
});

test('een andere controleset en runtime-omgeving mogen geen oud groen gebruiken', async t => {
  const f = omgeving(t, { een: 'console.log("goed")' });
  const uit = await draai(f, { stappen: f.stappen });
  const rapport = JSON.parse(fs.readFileSync(uit.rapportPad));
  assert.throws(() => motor.controleer(rapport, { ...motor.kandidaat(f.root), node: 'andere-node' }, f.stappen, f.map), /andere kandidaat/);
  assert.throws(() => motor.controleer(rapport, { ...motor.kandidaat(f.root), meetdag: '2000-01-01' }, f.stappen, f.map), /andere kandidaat/);
  assert.throws(() => motor.controleer(rapport, { ...motor.kandidaat(f.root), basis: 'a'.repeat(40) }, f.stappen, f.map), /andere kandidaat/);
  assert.throws(() => motor.controleer(rapport, motor.kandidaat(f.root), [...f.stappen, { fase: 'bron', id: 'extra', script: 'extra.js', args: [] }], f.map), /andere kandidaat/);
});

for (const eerste of [0, 1]) test('PATH-wijziging hermeet de echte onderliggende opdracht: eerste exit ' + eerste, async t => {
  const f = omgeving(t, { een: 'require("node:child_process").execFileSync("cure-proef", {stdio:"inherit"});' });
  const oud = process.env.PATH;
  t.after(() => { if (oud === undefined) delete process.env.PATH; else process.env.PATH = oud; });
  fs.mkdirSync(path.join(f.root, '.release'), { recursive: true });
  const paden = [0, 1].map(code => {
    const map = path.join(f.root, '.release', 'bin-' + code); fs.mkdirSync(map);
    fs.writeFileSync(path.join(map, 'cure-proef'), '#!/bin/sh\nexit ' + code + '\n', { mode: 0o700 });
    return map + path.delimiter + oud;
  });
  process.env.PATH = paden[eerste];
  const a = await draai(f, { stappen: f.stappen });
  assert.equal(a.stand, eerste === 0 ? 'VOORBEREID' : 'GEZAKT');
  process.env.PATH = paden[1 - eerste];
  const b = await draai(f, { stappen: f.stappen });
  assert.equal(b.hergebruikt, false, 'Gewijzigd PATH moet opnieuw meten');
  assert.equal(b.stand, eerste === 0 ? 'GEZAKT' : 'VOORBEREID');
  assert.notEqual(a.kandidaat.omgeving, b.kandidaat.omgeving);
  assert.equal(JSON.stringify(b.kandidaat).includes(paden[1 - eerste]), false, 'Padwaarden blijven buiten het rapport');
});

test('PATH-wijziging tijdens voorbereiding trekt de uitslag in en stopt de volgende controle', async t => {
  const f = omgeving(t, { een: '', twee: 'throw new Error("mag niet starten")' });
  const oud = process.env.PATH;
  t.after(() => { if (oud === undefined) delete process.env.PATH; else process.env.PATH = oud; });
  const uit = await draai(f, { stappen: f.stappen, meld: () => { process.env.PATH = f.root + path.delimiter + oud; } });
  assert.equal(uit.stand, 'ONGELDIG');
  assert.equal(uit.stappen.length, 1);
  assert.match(uit.fout, /veranderde/);
});

test('tijdoverschrijding en een niet-startbare controle blokkeren, zonder de volgende fout te verbergen', async t => {
  const f = omgeving(t, { hang: 'setInterval(() => {}, 1000);', tweede: 'process.exitCode = 3;' });
  const uit = await draai(f, { stappen: f.stappen, timeoutMs: 200 });
  assert.equal(uit.stand, 'GEZAKT');
  assert.match(uit.stappen[0].fout, /tijdsgrens/);
  assert.equal(uit.stappen[1].exitcode, 3);
  const afwezig = await draai(f, {
    stappen: [{ fase: 'bron', id: 'ontbreekt', script: 'bestaat-niet.js', args: [] }]
  });
  assert.equal(afwezig.stand, 'GEZAKT');
});

test('een tweede proces krijgt geen parallelle voorbereiding op dezelfde repository', async t => {
  const f = omgeving(t, { wacht: 'const fs=require("node:fs"); const klaar=()=>fs.existsSync(".release/klaar");' +
    'if(!klaar()){const w=fs.watch(".release",()=>{if(klaar())w.close();});}' });
  const code = 'const m=require(' + JSON.stringify(require.resolve('../scripts/lib/pr-voorbereiding')) + ');' +
    'm.uitvoeren(' + JSON.stringify(f.root) + ',{stappen:' + JSON.stringify(f.stappen) +
    ',hostslot:' + JSON.stringify(f.hostslot) + ',meld:()=>console.log("begonnen"),timeoutMs:10000}).then(r=>console.log(r.stand)).catch(e=>{console.error(e);process.exitCode=1;});';
  const kind = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'pipe'] });
  let uitvoer = '';
  const einde = new Promise((resolve, reject) => {
    kind.once('error', reject);
    kind.once('close', resolve);
  });
  await new Promise((resolve, reject) => {
    kind.stdout.on('data', b => { uitvoer += b; if (uitvoer.includes('begonnen')) resolve(); });
    kind.once('error', reject);
    kind.once('close', () => reject(new Error('controle startte niet')));
  });
  try { await assert.rejects(draai(f, { stappen: f.stappen }), /al een voorbereiding actief/); }
  finally { fs.writeFileSync(path.join(f.root, '.release', 'klaar'), 'klaar'); }
  assert.equal(await einde, 0);
  assert.match(uitvoer, /VOORBEREID/);
});

test('een achtergebleven slot wordt nooit op leeftijd gestolen', async t => {
  const f = omgeving(t, { een: 'console.log("goed")' });
  const slot = path.join(f.root, '.git', 'rtg-pr-voorbereiding.lock');
  fs.mkdirSync(slot);
  await assert.rejects(draai(f, { stappen: f.stappen }), /onderbroken/);
  assert.ok(fs.existsSync(slot));
});

test('een achtergebleven hostslot blokkeert zonder meetrapport en zonder het reposlot vast te houden', async t => {
  const f = omgeving(t, { een: 'throw new Error("mag niet starten");' });
  fs.mkdirSync(f.hostslot, { recursive: true });
  const eigenaar = JSON.stringify({ id: 'vorige-ronde', pid: 999999999, gestart: '2000-01-01' });
  fs.writeFileSync(path.join(f.hostslot, 'eigenaar.json'), eigenaar);
  await assert.rejects(draai(f, { stappen: f.stappen }), /actief of onderbroken/);
  assert.equal(fs.readFileSync(path.join(f.hostslot, 'eigenaar.json'), 'utf8'), eigenaar);
  assert.equal(fs.existsSync(path.join(f.map, 'rapport.json')), false);
  assert.equal(fs.existsSync(path.join(f.root, '.git', 'rtg-pr-voorbereiding.lock')), false);
});

test('een mislukte hostslotaanmaak start geen controles en geeft het reposlot vrij', async t => {
  const f = omgeving(t, { een: 'throw new Error("mag niet starten");' });
  fs.mkdirSync(path.dirname(f.hostslot), { recursive: true });
  fs.writeFileSync(f.hostslot, 'dit is geen slotmap');
  await assert.rejects(draai(f, { stappen: f.stappen }), /actief of onderbroken/);
  assert.equal(fs.existsSync(path.join(f.map, 'rapport.json')), false);
  assert.equal(fs.existsSync(path.join(f.root, '.git', 'rtg-pr-voorbereiding.lock')), false);
});

test('vrijgeven verwijdert nooit een slot dat inmiddels een andere eigenaar heeft', async t => {
  const f = omgeving(t, { een: 'console.log("goed")' });
  const slot = require('../scripts/lib/voorbereidingsslot');
  const vrij = slot.neem(f.hostslot, f.root);
  const pad = path.join(f.hostslot, 'eigenaar.json');
  const volgende = JSON.stringify({ id: 'andere-eigenaar', pid: process.pid });
  fs.writeFileSync(pad, volgende);
  assert.throws(vrij, /Eigenaar.*veranderde/, 'slot van een andere eigenaar mag niet worden vrijgegeven');
  assert.equal(fs.readFileSync(pad, 'utf8'), volgende);
});

test('een afgebroken ronde is geen geslaagde lege selectie', async t => {
  const f = omgeving(t, { een: 'throw new Error("mag niet starten");' });
  const controller = new AbortController();
  controller.abort();
  const uit = await draai(f, { stappen: f.stappen, signaal: controller.signal });
  assert.equal(uit.stand, 'ONDERBROKEN');
  assert.equal(uit.stappen.length, 0);
  assert.equal(fs.existsSync(f.hostslot), false);
  assert.throws(() => motor.controleer(JSON.parse(fs.readFileSync(uit.rapportPad)),
    motor.kandidaat(f.root), f.stappen, f.map), /Geen voltooide/);
});

test('de ontwikkeluitzondering mag de echte voorpoort niet passeren', () => {
  assert.throws(() => execFileSync(process.execPath,
    [path.join(__dirname, '../scripts/pr-ready.js'), '--dirty-ok', '--voorbereiding'], { stdio: 'pipe' }),
  e => /alleen samen met --dry-run/.test(String(e.stderr)));
});

test('de credentialinventaris blokkeert onbekende deuren zonder zelf control-testbewijs te claimen', () => {
  const { spawnSync } = require('node:child_process');
  const r = spawnSync(process.execPath,
    [path.join(__dirname, '../scripts/codecredentials.js'), '--inventaris'],
    { encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024 });
  const uit = JSON.parse(r.stdout);
  assert.notEqual(uit.status, 'READY', 'alleen de volledige bewijsroute mag READY afgeven');
  assert.notEqual(uit.bewijs.uitgevoerd, true);
  assert.match(uit.bereik, /uitsluitend broninventaris/);
  assert.equal(r.status, uit.fouten.length || uit.blockers.length ? 1 : 0);
  assert.ok(motor.STAPPEN.some(s => s.script === 'scripts/codecredentials.js' && s.args.includes('--inventaris')));
});

test('bronbewijs wordt eenmaal gemeten en hergebruikt in volledige en geneste voorbereiding', async t => {
  const f = omgeving(t, { bron: 'require("node:fs").appendFileSync(".release/bron", "x");',
    uitvoering: 'require("node:fs").appendFileSync(".release/uitvoering", "x");' });
  f.stappen[1].fase = 'uitvoering';
  const slots = require('../scripts/lib/voorbereidingsslot');
  const buiten = motor.kandidaat(f.root);
  await slots.metHost(f.root, async () => {
    assert.deepEqual(motor.kandidaat(f.root), buiten, 'transport van de lease verandert het bewijs niet');
    await motor.bronpoort(f.root, { stappen: f.stappen });
    assert.equal((await draai(f, { stappen: f.stappen })).stand, 'VOORBEREID');
    assert.equal((await motor.bronpoort(f.root, { stappen: f.stappen })).hergebruikt, true);
  }, { hostslot: f.hostslot });
  assert.equal(fs.readFileSync(path.join(f.root, '.release/bron'), 'utf8'), 'x');
  assert.equal(fs.readFileSync(path.join(f.root, '.release/uitvoering'), 'utf8'), 'x');
});

test('rode bronpoort laat de volgende opdracht niet beginnen', async t => {
  const f = omgeving(t, { bron: 'process.exitCode=1;' });
  await assert.rejects(motor.bronpoort(f.root, { stappen: f.stappen, hostslot: f.hostslot }), /Bronpoort is niet geslaagd/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.map, 'rapport.json'))).stand, 'GEZAKT');
});


test('SecurityOS is in de bronfase uitsluitend een zuivere inventariscontrole', () => {
  const stappen = motor.STAPPEN.filter(s => s.script === 'scripts/securityos.js');
  assert.equal(stappen.length, 1);
  assert.equal(stappen[0].fase, 'bron');
  assert.deepEqual(stappen[0].args, ['--controle']);
});


const producentOmgevingen = new WeakSet();
function producentFixture(t, kapot = '') {
  const f = omgeving(t, {}), R = require('../scripts/lib/voorbereidingsrapport');
  const namen = { CI: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_JOB: 'bron',
    GITHUB_REPOSITORY: 'rtg/fixture', GITHUB_RUN_ID: '19', GITHUB_RUN_ATTEMPT: '1',
    GITHUB_WORKFLOW_REF: 'rtg/fixture/.github/workflows/ronde.yml@refs/heads/proef', GITHUB_WORKFLOW_SHA: 'a'.repeat(40) };
  if (!producentOmgevingen.has(t)) {
    producentOmgevingen.add(t);
    for (const [k, v] of Object.entries(namen)) {
      const oud = process.env[k]; process.env[k] = v;
      t.after(() => { if (oud === undefined) delete process.env[k]; else process.env[k] = oud; });
    }
  }
  const norm = JSON.parse(fs.readFileSync(path.join(__dirname, '../NORM.json'), 'utf8'));
  // Deze producentproef bezit expliciet de drie nog niet afgeloste schulden.
  // De levende prestatienorm kan inmiddels lager zijn.
  Object.assign(norm.prestatie, kapot === 'afgelost' ? { p99Ms: 144, eventLoopP99Ms: 61 } : { p99Ms: 233, eventLoopP99Ms: 97.9 });
  fs.writeFileSync(path.join(f.root, 'NORM.json'), JSON.stringify(norm));
  for (const stap of motor.PRODUCENT_STAPPEN) {
    const p = path.join(f.root, stap.script); fs.mkdirSync(path.dirname(p), { recursive: true });
    let bron = 'console.log(' + JSON.stringify(stap.id) + ');';
    if (stap.id === 'normverval') bron = `const fs=require('node:fs');
      const R=require(${JSON.stringify(require.resolve('../scripts/lib/voorbereidingsrapport'))});
      const bytes=fs.readFileSync('NORM.json'), norm=JSON.parse(bytes);
      const fouten=norm.notities.filter(n=>n?.soort==='schuld'&&['p99Ms','eventLoopP99Ms'].includes(n.sleutel)&&norm.prestatie[n.sleutel]>n.van)
        .map(n=>({code:'VERLOPEN_SCHULD',schuld:{notitie:n,richting:'omlaag',nu:norm.prestatie[n.sleutel]}}));
      ${kapot === 'schuld' ? "fouten.push({code:'BRONFOUT',bericht:'onbekend'});" : ''}
      fs.writeFileSync(process.argv.at(-1),JSON.stringify({formaat:'rtg-normverval-v1',normHash:R.hash(bytes),
        meetdag:new Date().toISOString().slice(0,10),basis:'a'.repeat(40),fouten})); process.exitCode=fouten.length?1:0;`;
    if (stap.id === kapot) bron += 'process.exitCode=2;';
    fs.writeFileSync(p, bron);
  }
  f.commit(); return { ...f, R };
}

test('uitsluitend het complete vaste bronplan kan producentgereed worden; gewone consumenten blijven gesloten', async t => {
  const f = producentFixture(t);
  const uit = await draai(f, { doel: 'prestatiebewijs' });
  assert.equal(uit.stand, 'PRODUCENT_GEREED', JSON.stringify(uit.stappen.filter(s => s.stand !== 'GESLAAGD')));
  assert.equal(uit.stappen.length, motor.STAPPEN.filter(s => s.fase === 'bron').length);
  assert.equal(uit.stappen.find(s => s.id === 'normverval').exitcode, 1);
  assert.equal(uit.openAfhankelijkheden.length, 3);
  assert.equal(motor.alGecontroleerd(uit, 'scripts/check.js', []), false);
  assert.equal(fs.existsSync(path.join(f.map, 'bron-rapport.json')), false);
  assert.throws(() => motor.controleer(uit, uit.kandidaat, motor.PRODUCENT_STAPPEN, f.map));
  const opgeslagen = JSON.parse(fs.readFileSync(uit.rapportPad));
  assert.equal(f.R.controleerProducent(opgeslagen, uit.kandidaat, motor.PRODUCENT_STAPPEN, f.map,
    fs.readFileSync(path.join(f.root, 'NORM.json'))).stand, 'PRODUCENT_GEREED');
  await assert.rejects(motor.bronpoort(f.root, { doel: 'prestatiebewijs' }), /geen producentdoel/);
  await assert.rejects(draai(f, { doel: 'prestatiebewijs' }), /al onderzocht/);
  await assert.rejects(draai(f, { doel: 'prestatiebewijs', stappen: motor.PRODUCENT_STAPPEN.slice(1) }), /volledige vaste/);
  await assert.rejects(draai(f, { doel: 'vrije-proef' }), /Onbekend/);
});

test('andere rode broncontrole of onbekende schuld houdt de producent dicht en bewaart de overige uitkomsten', async t => {
  for (const kapot of ['huisregels', 'schuld']) {
    const f = producentFixture(t, kapot);
    const uit = await draai(f, { doel: 'prestatiebewijs' });
    assert.equal(uit.stand, 'GEZAKT', kapot);
    assert.equal(uit.stappen.length, motor.PRODUCENT_STAPPEN.length);
    assert.equal(fs.existsSync(path.join(f.map, 'bron-rapport.json')), false);
  }
});

test('PR794 producentfixture met afgeloste prestatiegrenzen fabriceert geen normschuld', async t => {
  const f = producentFixture(t, 'afgelost');
  const uit = await draai(f, { doel: 'prestatiebewijs' });
  assert.equal(uit.stand, 'PRODUCENT_GEREED', JSON.stringify(uit.stappen));
  assert.equal(uit.stappen.find(s => s.id === 'normverval').exitcode, 0);
  assert.deepEqual(uit.openAfhankelijkheden, []);
});

// Het rondebudget gebruikt dezelfde uitvoerder en procesopruiming als de CLI.
const ingang = require('../scripts/pr-ready');
test('totaalbudget stopt een volgende hangende controle en ruimt het uitvoeringsslot op', async t => {
  const f = omgeving(t, { een: 'console.log("klaar");', twee:
    'require("node:fs").writeFileSync(".release/begonnen", "ja"); setInterval(() => {}, 1000);',
    drie: 'require("node:fs").writeFileSync(".release/onterecht", "fout");' });
  let ontvangst;
  const uit = await ingang.voorbereiden(f.root, { stappen: f.stappen, hostslot: f.hostslot,
    totaalMs: 4000, timeoutMs: 15000, meldBudget: r => { ontvangst = r; } });
  assert.equal(uit.stand, 'BUDGET_UITGEPUT', 'Rondebudget moet de volledige voorbereiding stoppen');
  assert.equal(uit.stappen.length, 2, 'Rondebudget mag geen volgende controle starten');
  assert.equal(uit.stappen[0].stand, 'GESLAAGD');
  assert.equal(fs.existsSync(path.join(f.root, '.release/begonnen')), true);
  assert.equal(fs.existsSync(path.join(f.root, '.release/onterecht')), false);
  assert.equal(fs.existsSync(f.hostslot), false, 'Procesgroep en slot moeten opgeruimd zijn');
  assert.equal(ontvangst.uitgeput, true);
  assert.ok(ontvangst.verbruiktMs >= ontvangst.totaalMs);
  const opgeslagen = JSON.parse(fs.readFileSync(uit.rapportPad));
  assert.equal(opgeslagen.stand, 'ONDERBROKEN');
  assert.equal(ontvangst.rapportHash, opgeslagen.rapportHash);
  assert.throws(() => motor.controleer(opgeslagen, motor.kandidaat(f.root), f.stappen, f.map), /Geen voltooide/);
});

test('een ruim rondebudget meet monotone tijd en maakt bewijshergebruik expliciet', async t => {
  const f = omgeving(t, { een: 'console.log("goed");' });
  const opties = { stappen: f.stappen, hostslot: f.hostslot, totaalMs: 60000 };
  const a = await ingang.voorbereiden(f.root, opties);
  assert.equal(a.stand, 'VOORBEREID');
  assert.equal(a.budget.uitgeput, false);
  assert.equal(a.budget.hergebruikt, false);
  assert.ok(a.budget.verbruiktMs > 0 && a.budget.verbruiktMs < a.budget.totaalMs);
  const b = await ingang.voorbereiden(f.root, { ...opties, totaalMs: 50000 });
  assert.equal(b.budget.hergebruikt, true);
  assert.equal(b.ronde, a.ronde);
  assert.equal(b.budget.totaalMs, 50000);
  assert.equal(b.budget.rapportHash, a.rapportHash);
});

test('nulbudget begint geen voorbereiding en ongeldige API-budgetten worden geweigerd', async () => {
  let ontvangst;
  await assert.rejects(ingang.voorbereiden('/geen-bestaande-repo', { totaalMs: 0,
    meldBudget: r => { ontvangst = r; } }), /Totaalbudget uitgeput/);
  assert.equal(ontvangst.uitgeput, true);
  assert.equal(ontvangst.rapportHash, null);
  for (const totaalMs of [-1, 0.1, '100', null, NaN, Infinity, 2147483648])
    await assert.rejects(ingang.voorbereiden('/geen-bestaande-repo', { totaalMs }), /Ongeldig totaalbudget/);
});

test('CLI-budget is expliciet, uniek en alleen voor een echte voorbereiding', () => {
  assert.equal(ingang.leesTotaalBudget([]), undefined);
  assert.equal(ingang.leesTotaalBudget(['--voorbereiding', '--budget-ms=0']), 0);
  assert.equal(ingang.leesTotaalBudget(['--voorbereiding', '--budget-ms=2147483647']), 2147483647);
  for (const arg of ['--budget-ms', '--budget-ms=', '--budget-ms=-1', '--budget-ms=1.5',
    '--budget-ms=1e3', '--budget-ms=NaN', '--budget-ms= 5', '--budget-ms=2147483648'])
    assert.throws(() => ingang.leesTotaalBudget(['--voorbereiding', arg]), /Ongeldig totaalbudget/);
  for (const args of [['--budget-ms=1'], ['--voorbereiding', '--dry-run', '--budget-ms=1'],
    ['--voorbereiding', '--budget-ms=1', '--budget-ms=2']])
    assert.throws(() => ingang.leesTotaalBudget(args), /Ongeldig totaalbudget/);
  assert.throws(() => execFileSync(process.execPath, [path.join(__dirname, '../scripts/pr-ready.js'),
    '--voorbereiding', '--dirty-ok', '--budget-ms=ongeldig'], { stdio: 'pipe' }),
  e => /Ongeldig totaalbudget/.test(String(e.stderr)));
});

test('rondebudget bewaart externe annulering en maakt onbegrensde uitvoering niet gemeten', async t => {
  const f = omgeving(t, { een: 'throw new Error("niet starten");' }), controller = new AbortController();
  controller.abort();
  const uit = await ingang.voorbereiden(f.root, { stappen: f.stappen, hostslot: f.hostslot,
    totaalMs: 60000, signaal: controller.signal });
  assert.equal(uit.stand, 'ONDERBROKEN');
  assert.equal(uit.stappen.length, 0);
  assert.equal(uit.budget.uitgeput, false);
  assert.equal(fs.existsSync(f.hostslot), false);
  const g = omgeving(t, { een: '' });
  const zonder = await ingang.voorbereiden(g.root, { stappen: g.stappen, hostslot: g.hostslot });
  assert.equal(zonder.stand, 'VOORBEREID');
  assert.equal(Object.hasOwn(zonder, 'budget'), false);
  const onderbroken = await ingang.voorbereiden(g.root, { stappen: g.stappen, hostslot: g.hostslot,
    totaalMs: 60000, signaal: controller.signal });
  assert.equal(onderbroken.stand, 'ONDERBROKEN', 'Annulering mag geen groen cachebewijs opleveren');
  assert.equal(onderbroken.budget.hergebruikt, true);
  assert.equal(onderbroken.budget.rapportStand, 'VOORBEREID');
  assert.equal(onderbroken.rapportHash, zonder.rapportHash);
});

test('rondebudget verbergt geen uitvoerfout en stopt ook dan de timer', async () => {
  let ontvangst;
  await assert.rejects(ingang.voorbereiden('/geen-bestaande-repo', { totaalMs: 60000,
    meldBudget: r => { ontvangst = r; } }));
  assert.equal(ontvangst.uitgeput, false);
  assert.equal(ontvangst.rapportHash, null);
  assert.equal(ontvangst.rapportStand, null);
  assert.equal(ontvangst.hergebruikt, null);
});
