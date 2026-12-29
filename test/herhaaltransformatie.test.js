/* Exacte reparatierecepten blijven binnen bronvoorwaarden en tijdelijke worktrees.
   Ongeldige bronnen, ontbrekend verwijderbewijs en Git-omleidingen worden geweigerd. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const T = require('../scripts/lib/herhaaltransformatie');
const { boom } = require('../scripts/lib/ci-beleidsgrens');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-transformatie-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...a) => cp.execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init'); git('config', 'user.email', 'test@invalid'); git('config', 'user.name', 'test');
  const commit = () => { git('add', '.'); git('commit', '-m', 'fixture'); return git('rev-parse', 'HEAD'); };
  fs.writeFileSync(path.join(root, 'bron.js'), 'module.exports = x => x + 1;\n');
  fs.writeFileSync(path.join(root, 'contract.json'), '{"verwacht":4}');
  fs.writeFileSync(path.join(root, 'instrument.cjs'), `const path=require('node:path'),fs=require('node:fs');
const root=process.argv[2],f=require(path.join(root,'bron.js'));
const contract=JSON.parse(fs.readFileSync(path.join(root,'contract.json')));
console.log(JSON.stringify({versie:1,garanties:{gedrag:f(2)===contract.verwacht?'PASS':'FAIL'},maten:{lagen:1}}));`);
  const voor = commit();
  fs.writeFileSync(path.join(root, 'bron.js'), 'module.exports = x => x * 2;\n');
  const na = commit(), tree = boom(root, voor);
  const regel = { formaat: 'rtg-herhaaltransformatie-v1', voor, na, paden: ['bron.js'],
    oorzaak: 'Synthetische fixture: optelling waar vermenigvuldiging is afgesproken.',
    uitzonderingen: 'Alle andere bronbeelden; geen semantische generalisatie.', herstel: 'Tijdelijke worktree verwijderen.',
    voorwaarden: ['bron.js', 'contract.json'].map(pad => ({ pad, object: tree.get(pad) })),
    proef: { omgeving: { node: process.version, platform: process.platform, arch: process.arch }, instrument: { commit: voor, pad: 'instrument.cjs', blob: tree.get('instrument.cjs').sha },
      garanties: ['gedrag'], maten: ['lagen'], budget: { perProefMs: 2000, totaalMs: 15000 } } };
  git('checkout', '--detach', voor);
  return { root, regel, basis: voor, instrument: voor, git, commit };
}

test('herhaalt reparatie in isolatie, meet gedrag opnieuw en verandert geen aanroeper', async t => {
  const f = fixture(t), head = f.git('rev-parse', 'HEAD');
  const r = await T.voerUit(f);
  assert.equal(r.stand, 'VOORSTEL');
  assert.equal(r.onafhankelijkeGoedkeuring, false);
  assert.match(r.uitvoerderHash, /^[a-f0-9]{64}$/);
  assert.equal(r.bewijs.kolommen[0].uitslag.garanties.gedrag, 'FAIL');
  assert.equal(r.bewijs.kolommen[1].uitslag.garanties.gedrag, 'PASS');
  assert.equal(f.git('rev-parse', r.kandidaat + ':bron.js'), f.git('rev-parse', f.regel.na + ':bron.js'));
  assert.equal(f.git('rev-parse', 'HEAD'), head);
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});
test('hergebruik op latere commit met gelijke voorwaarden', async t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, 'los.txt'), 'onafhankelijke fixture'); f.basis = f.commit();
  const r = await T.voerUit(f);
  assert.equal(r.stand, 'VOORSTEL');
  assert.equal(f.git('show', r.kandidaat + ':los.txt'), 'onafhankelijke fixture');
});
test('contractwijziging laat de kwalificatie vervallen', async t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, 'contract.json'), '{"verwacht":3}'); f.basis = f.commit();
  await assert.rejects(T.voerUit(f), /Bronvoorwaarde/);
});
test('schijnreparatie krijgt geen toepassing', async t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, 'bron.js'), 'module.exports = x => x + 0;\n'); f.regel.na = f.commit();
  assert.equal((await T.voerUit(f)).stand, 'NIET_TOEPASSEN');
});
for (const [label, change] of [
  ['verouderde invoer', f => { f.basis = f.regel.na; }],
  ['ontbrekende voorwaarden', f => { f.regel.voorwaarden = []; }],
  ['ongepind instrument', f => { f.instrument = undefined; }],
  ['onbekend bronobject', f => { f.regel.voorwaarden[0].object.sha = 'a'.repeat(40); }],
  ['padontsnapping', f => { f.regel.paden = ['../bron.js']; }],
  ['geen transformatie', f => { f.regel.na = f.regel.voor; }]
]) test('weigert ' + label, async t => {
  const f = fixture(t); change(f);
  await assert.rejects(T.voerUit(f));
  assert.equal(f.git('status', '--porcelain'), '');
});
test('lokale checkout-hooks worden niet uitgevoerd', async t => {
  const f = fixture(t), marker = path.join(f.root, 'hook-uitgevoerd');
  fs.writeFileSync(path.join(f.root, '.git/hooks/post-checkout'), '#!/bin/sh\ntouch "' + marker + '"\n', { mode: 0o700 });
  assert.equal((await T.voerUit(f)).stand, 'VOORSTEL');
  assert.equal(fs.existsSync(marker), false);
});

test('verwijdering zonder behoudsbewijs wordt geweigerd ondanks correcte nabeelden', async t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, 'oud.txt'), 'vervangen testfixture');
  f.basis = f.commit(); f.regel.voor = f.basis;
  fs.rmSync(path.join(f.root, 'oud.txt'));
  fs.writeFileSync(path.join(f.root, 'nieuw.txt'), 'nieuwe testfixture');
  fs.writeFileSync(path.join(f.root, 'bron.js'), 'module.exports = x => x * 2;\n');
  f.regel.na = f.commit();
  f.regel.paden.push('oud.txt', 'nieuw.txt');
  f.regel.voorwaarden.push({ pad: 'oud.txt', object: boom(f.root, f.basis).get('oud.txt') },
    { pad: 'nieuw.txt', object: null });
  await assert.rejects(T.voerUit(f), /Retirement/);
  assert.equal(f.git('status', '--porcelain'), '');
});
test('afwezige bronvoorwaarde moet expliciet null zijn', async t => {
  const f = fixture(t);
  f.regel.voorwaarden.push({ pad: 'onbekend.txt' });
  await assert.rejects(T.voerUit(f), /Bronvoorwaarde/);
});

test('geerfde Git-omgeving verandert de repository van de patch niet', t => {
  const f = fixture(t), vreemd = fixture(t);
  // Unieke instrumentcommit: nooit toevallig dezelfde Git-identiteit door
  // identieke fixtures die binnen dezelfde seconde worden aangemaakt.
  fs.writeFileSync(path.join(f.root, 'instrument-identiteit.txt'), 'alleen in de bedoelde repository');
  f.instrument = f.commit(); f.basis = f.instrument; f.regel.proef.instrument.commit = f.instrument;
  fs.writeFileSync(path.join(f.root, 'bron.js'), 'module.exports = x => 2 * x;\n');
  f.regel.na = f.commit();
  const index = path.join(vreemd.root, 'vreemde-index');
  const runner = `const T=require(${JSON.stringify(require.resolve('../scripts/lib/herhaaltransformatie'))});
T.voerUit(JSON.parse(process.argv[1])).then(r=>console.log(JSON.stringify(r)));`;
  const child = cp.spawnSync(process.execPath, ['-e', runner, JSON.stringify(f)], {
    cwd: f.root, encoding: 'utf8', timeout: 30000,
    env: { ...process.env, GIT_DIR: path.join(vreemd.root, '.git'), GIT_WORK_TREE: vreemd.root,
      GIT_INDEX_FILE: index, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'diff.noprefix', GIT_CONFIG_VALUE_0: 'true' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  assert.equal(child.status, 0, 'Transformatie moet de expliciete repository gebruiken: ' + child.stderr);
  const r = JSON.parse(child.stdout);
  assert.equal(r.stand, 'VOORSTEL');
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(vreemd.git('status', '--porcelain'), '');
  assert.equal(fs.existsSync(index), false);
  assert.equal(f.git('rev-parse', r.kandidaat + ':bron.js'), f.git('rev-parse', f.regel.na + ':bron.js'));
});

test('binaire patch behoudt alle bytes bij hergebruik van de Git-wrapper', async t => {
  const f = fixture(t), voor = Buffer.from([0, 255, 13, 10, 32]), na = Buffer.from([0, 254, 10, 9, 32]);
  fs.writeFileSync(path.join(f.root, 'gegevens.bin'), voor);
  f.basis = f.commit(); f.regel.voor = f.basis;
  fs.writeFileSync(path.join(f.root, 'gegevens.bin'), na);
  fs.writeFileSync(path.join(f.root, 'bron.js'), 'module.exports = x => x * 2;\n');
  f.regel.na = f.commit();
  f.regel.paden.push('gegevens.bin');
  f.regel.voorwaarden.push({ pad: 'gegevens.bin', object: boom(f.root, f.basis).get('gegevens.bin') });
  const r = await T.voerUit(f);
  assert.equal(r.stand, 'VOORSTEL');
  assert.deepEqual(cp.execFileSync('git', ['show', r.kandidaat + ':gegevens.bin'], { cwd: f.root }), na);
});

test('toevoeging zonder verwijdering behoudt expliciete afwezigheidsvoorwaarde', async t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, 'nieuw.txt'), 'nieuwe testfixture');
  fs.writeFileSync(path.join(f.root, 'bron.js'), 'module.exports = x => x * 2;\n');
  f.regel.na = f.commit();
  f.regel.paden.push('nieuw.txt');
  f.regel.voorwaarden.push({ pad: 'nieuw.txt', object: null });
  const r = await T.voerUit(f);
  assert.equal(r.stand, 'VOORSTEL');
  assert.equal(r.retirement.stand, 'NIET_VAN_TOEPASSING');
  assert.equal(f.git('show', r.kandidaat + ':nieuw.txt'), 'nieuwe testfixture');
});

for (const fase of ['diff', 'add', '--check', '--index', 'write-tree', 'commit-tree', 'remove']) {
  test('receptbudget stopt na ' + fase + ' en herstelt de worktree', async t => {
    const f = fixture(t), { performance } = require('node:perf_hooks');
    let tijd = 0, geraakt = false;
    t.mock.method(performance, 'now', () => tijd);
    const exec = cp.execFileSync;
    t.mock.method(cp, 'execFileSync', function (cmd, args, options) {
      const uit = exec.call(this, cmd, args, options);
      if (!geraakt && args.includes(fase) && (fase !== '--index' || !args.includes('--check'))) {
        geraakt = true; tijd = f.regel.proef.budget.totaalMs;
      }
      return uit;
    });
    await assert.rejects(T.voerUit(f), /receptbudget uitgeput/, 'Receptvoorbereiding telt mee in het totaalbudget');
    assert.equal(geraakt, true);
    assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
    assert.equal(f.git('rev-parse', 'HEAD'), f.basis);
    assert.equal(f.git('status', '--porcelain'), '');
  });
}
test('vergelijking krijgt uitsluitend resterend receptbudget', async t => {
  const f = fixture(t), { performance } = require('node:perf_hooks');
  let tijd = 0;
  t.mock.method(performance, 'now', () => tijd);
  const exec = cp.execFileSync;
  t.mock.method(cp, 'execFileSync', function (cmd, args, options) {
    const uit = exec.call(this, cmd, args, options);
    if (args.includes('diff')) tijd = 14000;
    return uit;
  });
  const r = await T.voerUit(f);
  assert.equal(r.stand, 'VOORSTEL');
  assert.equal(r.bewijs.budget.totaalMs, 1000, 'Vergelijking mag geen nieuw volledig budget krijgen');
  assert.equal(r.bewijs.budget.perProefMs, 1000);
  assert.equal(r.budget.totaalMs, 15000);
  assert.equal(r.budget.uitgeput, false);
  assert.equal(r.duurMs, 14000);
});
test('ongeldig receptbudget voert geen Git-stap uit', async t => {
  const f = fixture(t);
  f.regel.proef.budget.totaalMs = Infinity;
  let stappen = 0;
  t.mock.method(cp, 'execFileSync', () => { stappen++; throw Error('Onverwachte Git-stap'); });
  await assert.rejects(T.voerUit(f), /budget/);
  assert.equal(stappen, 0);
});

test('overschrijding bij laatste broncontrole blokkeert ook een groen vergelijkingsvoorstel', async t => {
  const f = fixture(t), { performance } = require('node:perf_hooks');
  let tijd = 0, gelezen = 0;
  t.mock.method(performance, 'now', () => tijd);
  const read = fs.readFileSync, bron = require.resolve('../scripts/lib/herhaaltransformatie');
  t.mock.method(fs, 'readFileSync', function (file, options) {
    const uit = read.call(this, file, options);
    if (file === bron && ++gelezen === 2) tijd = f.regel.proef.budget.totaalMs;
    return uit;
  });
  const r = await T.voerUit(f);
  assert.equal(r.bewijs.oordeel.stand, 'VOORSTEL');
  assert.equal(r.stand, 'NIET_TOEPASSEN', 'Het volledige receptbudget beslist na alle broncontroles');
  assert.equal(r.budget.uitgeput, true);
  assert.equal(r.duurMs, f.regel.proef.budget.totaalMs);
});

for (const eerderGemeten of [false, true]) test('geladen meetbron verandert voor volgende aanroep: ' + eerderGemeten, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-geladen-bron-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const naam of ["herhaaltransformatie", "herhaalvergelijking", "ci-beleidsgrens"])
    fs.copyFileSync(path.join(__dirname, '../scripts/lib', naam + '.js'), path.join(dir, naam + '.js'));
  const bron = path.join(dir, 'herhaaltransformatie.js'), geladen = require(bron), f = fixture(t);
  if (eerderGemeten) await geladen.voerUit(f);
  fs.appendFileSync(bron, '\n// nieuw bronbeeld na module-initialisatie\n');
  const exec = cp.execFileSync;
  let gitStappen = 0;
  t.mock.method(cp, 'execFileSync', (...args) => { gitStappen++; return exec(...args); });
  await assert.rejects(geladen.voerUit(f), /Geladen meetbron gewijzigd/,
    'Verouderde geladen meetbron mag geen proef starten');
  assert.equal(gitStappen, 0, 'Bronweigering gaat vooraf aan Git en kandidaatopbouw');
  t.mock.restoreAll();
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
  assert.equal(f.git('status', '--porcelain'), '');
  if (eerderGemeten) {
    const child = cp.spawnSync(process.execPath, ['-e',
      "require(process.argv[1]).voerUit(JSON.parse(process.argv[2])).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e);process.exitCode=1;})",
      bron, JSON.stringify(f)], { encoding: 'utf8', timeout: 30000 });
    assert.equal(child.status, 0, child.stderr);
    const r = JSON.parse(child.stdout);
    assert.equal(r.stand, 'VOORSTEL');
    assert.equal(r.uitvoerderHash, require('node:crypto').createHash('sha256').update(fs.readFileSync(bron)).digest('hex'));
  }
});

for (const tijdens of [true, false]) test('invoer blijft eigendom van aanroeper, tijdens uitvoering: ' + tijdens, async t => {
  const f = fixture(t), origineel = structuredClone(f.regel);
  const planHash = require('node:crypto').createHash('sha256').update(JSON.stringify(origineel)).digest('hex');
  const lopend = T.voerUit(f);
  let r;
  if (!tijdens) r = await lopend;
  f.regel.proef.omgeving.node = 'v0.0.0';
  f.regel.proef.instrument.blob = 'a'.repeat(40);
  f.regel.proef.garanties.push('niet-gemeten');
  f.regel.proef.budget.totaalMs = 1;
  f.regel.oorzaak = 'achteraf vervangen';
  f.regel.voorwaarden[0].object.sha = 'b'.repeat(40);
  if (tijdens) r = await lopend;
  assert.equal(r.regelHash, planHash, 'Uitvoering blijft gebonden aan oorspronkelijke invoer');
  assert.equal(r.stand, 'VOORSTEL');
  assert.deepEqual(r.bewijs.omgeving, origineel.proef.omgeving,
    'Rapport deelt geen veranderbare omgeving met aanroeper');
  assert.deepEqual(r.bewijs.instrument, origineel.proef.instrument,
    'Rapport deelt geen veranderbaar instrument met aanroeper');
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});


for (const vooraf of [false, true]) test('Git-boomlezer gewijzigd voor recept, vooraf geladen: ' + vooraf, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-recept-lezerbinding-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const naam of ['herhaaltransformatie', 'herhaalvergelijking', 'ci-beleidsgrens'])
    fs.copyFileSync(path.join(__dirname, '../scripts/lib', naam + '.js'), path.join(dir, naam + '.js'));
  const bron = path.join(dir, 'ci-beleidsgrens.js'), f = fixture(t);
  if (vooraf) require(bron);
  const geladen = vooraf ? null : require(path.join(dir, 'herhaaltransformatie.js'));
  fs.appendFileSync(bron, '\n// gewijzigde gedeelde lezer\n');
  const uitvoerder = geladen || require(path.join(dir, 'herhaaltransformatie.js'));
  const exec = cp.execFileSync;
  let gitStappen = 0;
  t.mock.method(cp, 'execFileSync', (...args) => { gitStappen++; return exec(...args); });
  await assert.rejects(uitvoerder.voerUit(f), /Geladen meetbron gewijzigd/,
    'Gewijzigde Git-boomlezer mag geen recept starten');
  assert.equal(gitStappen, 0, 'Lezerweigering gaat vooraf aan kandidaatopbouw');
  t.mock.restoreAll();
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});
