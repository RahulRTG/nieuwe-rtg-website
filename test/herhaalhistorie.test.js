'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const H = require('../scripts/lib/herhaalhistorie');

function fixture(t, states = ['PASS', 'FAIL', 'PASS', 'FAIL'], unstable = false, linked = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-historie-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...args) => cp.execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init'); git('config', 'user.email', 'test@invalid'); git('config', 'user.name', 'test');
  const counter = JSON.stringify(path.join(root, '.git', 'counter'));
  fs.writeFileSync(path.join(root, 'instrument.cjs'), `const fs=require('node:fs'),path=require('node:path');
const x=JSON.parse(fs.readFileSync(path.join(process.argv[2],'state.json')));
if(x.controller)fs.appendFileSync(x.controller,'\\n// gewijzigde historie');
${unstable ? `const p=${counter},n=fs.existsSync(p)?Number(fs.readFileSync(p)):0;fs.writeFileSync(p,String(n+1));if(n>=8)${unstable === 'volgorde' ? 'x.reverse=true;' : "x.state='FAIL';"}` : ''}
if(x.state==='crash')process.exit(1);
console.log(JSON.stringify({versie:1,garanties:x.reverse?{isolation:x.linked?x.state:'PASS',contract:x.state}:{contract:x.state,isolation:x.linked?x.state:'PASS'},maten:x.reverse?{onderhoud:x.cost,lagen:x.layers}:{lagen:x.layers,onderhoud:x.cost}}));`);
  const commit = state => {
    fs.writeFileSync(path.join(root, 'state.json'), JSON.stringify(state));
    git('add', '.'); git('commit', '-m', 'fixture'); return git('rev-parse', 'HEAD');
  };
  const commits = states.map((state, index) => commit({ state, index, linked, layers: 2, cost: 2 }));
  const basis = commits[0], einde = commits.at(-1), instrument = basis;
  const plan = { formaat: 'rtg-herhaalhistorie-v1', basis, einde,
    omgeving: { node: process.version, platform: process.platform, arch: process.arch },
    instrument: { commit: basis, pad: 'instrument.cjs', blob: git('rev-parse', basis + ':instrument.cjs') },
    scope: ['state.json'], garanties: ['contract', 'isolation'], maten: ['lagen', 'onderhoud'],
    budget: { perProefMs: 2000, totaalMs: 30000 } };
  return { root, plan, basis, einde, instrument, commits, git, commit };
}

function diamant(t, rechtsStand = 'FAIL', buitenScope = false) {
  const f = fixture(t, ['FAIL']);
  f.git('checkout', '-b', 'links', f.basis);
  const links = f.commit({ state: 'PASS', index: 1, layers: 2, cost: 2 });
  f.git('checkout', '-b', 'rechts', f.basis);
  if (buitenScope) fs.writeFileSync(path.join(f.root, 'andere-bron.txt'), 'zijtak');
  const rechts = f.commit({ state: rechtsStand, index: 2, layers: 2, cost: 3 });
  f.einde = f.plan.einde = f.git('commit-tree', f.git('rev-parse', links + '^{tree}'),
    '-p', links, '-p', rechts, '-m', 'samenvoeging');
  f.git('reset', '--hard', f.einde);
  f.plan.afstamming = 'alle-ouders';
  return { ...f, links, rechts };
}

test('mergegeschiedenis meet echte ouderkanten zonder fictieve overgang tussen zijtakken', async t => {
  const f = diamant(t), r = await H.onderzoek(f);
  assert.equal(r.stand, 'GEMETEN');
  assert.equal(r.afstamming, 'alle-ouders');
  assert.equal(new Set(r.commits).size, 4);
  assert.deepEqual(new Set(r.commits), new Set([f.basis, f.links, f.rechts, f.einde]));
  assert.deepEqual(r.ouders.find(x => x.commit === f.einde).ouders, [f.links, f.rechts]);
  const gewijzigdeGaranties = r.overgangen.filter(x => x.garanties.length);
  assert.deepEqual(gewijzigdeGaranties.map(x => [x.voor, x.na]).sort(),
    [[f.basis, f.links], [f.rechts, f.einde]].sort(), 'Alleen echte ouderkanten mogen historisch herstel dragen');
  assert.ok(!r.overgangen.some(x => [f.links, f.rechts].includes(x.voor) && [f.links, f.rechts].includes(x.na)));
  assert.deepEqual(r.herstelverloop, [], 'Vertakkingen zijn geen lineaire behoudsreeks');
  assert.match(r.herstelverloopGrens, /niet-lineair/);
  assert.equal(r.causaleConclusie, false); assert.equal(r.onafhankelijkeGoedkeuring, false);
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('rev-parse', 'HEAD'), f.einde);
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});

for (const modus of [null, false, 'eerste-ouder', {}]) test('onbekende afstammingskeuze wordt geweigerd: ' + JSON.stringify(modus), t => {
  const f = fixture(t); f.plan.afstamming = modus;
  assert.throws(() => H.reeks(f.root, f.plan, f.basis, f.einde), /afstamming/);
});

test('alle-ouders behoudt bestaand herstelverloop wanneer de geschiedenis echt lineair is', async t => {
  const f = fixture(t, ['FAIL', 'PASS', 'PASS']); f.plan.afstamming = 'alle-ouders';
  const r = await H.onderzoek(f);
  assert.equal(r.stand, 'GEMETEN');
  assert.equal(r.herstelverloop[0].herstellingen[0].behoudWaarnemingen, 2);
  assert.equal(r.herstelverloopGrens, null);
});

test('iedere mergeouder moet binnen de vastgezette afstamming vallen', t => {
  const f = fixture(t, ['PASS', 'FAIL']); const buiten = f.basis;
  f.basis = f.plan.basis = f.einde;
  f.einde = f.plan.einde = f.git('commit-tree', f.git('rev-parse', 'HEAD^{tree}'),
    '-p', f.basis, '-p', buiten, '-m', 'ouder buiten de meting');
  f.plan.afstamming = 'alle-ouders';
  assert.throws(() => H.reeks(f.root, f.plan, f.basis, f.einde), /ouder.*afstamming/,
    'Iedere mergeouder moet in de gemeten afstamming zitten');
});

test('dubbele ouderrecords mogen geen dubbele historische waarneming worden', t => {
  const f = fixture(t, ['FAIL', 'PASS']); f.plan.afstamming = 'alle-ouders';
  const exec = cp.execFileSync;
  t.mock.method(cp, 'execFileSync', (cmd, args, ...rest) => args.includes('rev-list')
    ? `${f.einde} ${f.basis} ${f.basis}\n` : exec(cmd, args, ...rest));
  assert.throws(() => H.reeks(f.root, f.plan, f.basis, f.einde), /afstamming/);
});

for (const toestand of ['UNKNOWN', 'crash']) test('ongemeten zijtak laat geen kennis over mergegeschiedenis ontstaan: ' + toestand, async t => {
  const r = await H.onderzoek(diamant(t, toestand));
  assert.equal(r.stand, 'ONVOLDOENDE_BEWIJS');
  assert.deepEqual(r.overgangen, []); assert.deepEqual(r.herstelverloop, []); assert.deepEqual(r.oorzaakSignalen, []);
});

test('teruggedraaide scopewijziging op een zijtak wordt niet verborgen door de merge', async t => {
  await assert.rejects(H.onderzoek(diamant(t, 'FAIL', true)), /buiten gekwalificeerde scope/);
});

test('CLI kan expliciete mergegeschiedenis meten met dezelfde gepinde grenzen', t => {
  const f = diamant(t), input = path.join(f.root, '.git', 'merge-plan.json');
  fs.writeFileSync(input, JSON.stringify(f.plan));
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, '../scripts/herhaalpakket.js'), 'historie', input,
    '--wortel=' + f.root, '--basis=' + f.basis, '--einde=' + f.einde, '--instrument=' + f.instrument],
  { encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).afstamming, 'alle-ouders');
});

test('meet breuk, herstel en herhaling zonder monotone bisect-aanname', async t => {
  const f = fixture(t), r = await H.onderzoek(f);
  assert.equal(r.stand, 'GEMETEN');
  assert.deepEqual(r.commits, f.commits);
  assert.deepEqual(r.overgangen.map(o => [o.voor, o.na]), f.commits.slice(1).map((c, i) => [f.commits[i], c]));
  assert.deepEqual(r.overgangen.map(o => o.garanties[0].naar), ['FAIL', 'PASS', 'FAIL']);
  assert.deepEqual(r.herstelverloop[0], {
    garantie: 'contract', basisStand: 'PASS', eindStand: 'FAIL', eersteFoutOp: f.commits[1],
    herstellingen: [{ hersteldOp: f.commits[2], laatstBehoudenOp: f.commits[2],
      behoudWaarnemingen: 1, teruggekeerdOp: f.commits[3] }], terugkeerAantal: 1
  });
  assert.ok(r.overgangen.every(o => o.garanties.length === 1 && o.maten.length === 0));
  assert.equal(r.causaleConclusie, false);
  assert.equal(r.onafhankelijkeGoedkeuring, false);
  assert.match(r.uitvoerderHash, /^[a-f0-9]{64}$/);
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('rev-parse', 'HEAD'), f.einde);
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});

test('verbindt ook overgangen over een batchgrens en hermeet dezelfde basis', async t => {
  const f = fixture(t, ['PASS', 'PASS', 'PASS', 'PASS', 'FAIL', 'PASS']);
  const r = await H.onderzoek(f);
  assert.equal(r.stand, 'GEMETEN');
  assert.equal(r.metingen.length, 2);
  assert.ok(r.metingen.every(m => m.kolommen[0].commit === f.basis));
  assert.deepEqual(r.overgangen.map(o => o.na), f.commits.slice(4));
  assert.equal(r.herstelverloop[0].herstellingen[0].hersteldOp, f.commits[5]);
  assert.equal(r.herstelverloop[0].herstellingen[0].behoudWaarnemingen, 1);
});

test('bestaande fout mag herstellen; geen nulschuldclaim bij gelijk gedrag', async t => {
  const f = fixture(t, ['FAIL', 'FAIL', 'PASS']);
  const r = await H.onderzoek(f);
  assert.equal(r.stand, 'GEMETEN');
  assert.equal(r.overgangen.length, 1);
  assert.equal(r.overgangen[0].voor, f.commits[1]);
  assert.equal(r.herstelverloop[0].eersteFoutOp, f.basis);
  assert.equal(r.herstelverloop[0].terugkeerAantal, 0);
});

test('maten blijven afzonderlijk; lagere complexiteit verbergt geen hogere onderhoudslast', async t => {
  const f = fixture(t, ['PASS', 'PASS']);
  f.einde = f.plan.einde = f.commit({ state: 'PASS', layers: 1, cost: 3 });
  const r = await H.onderzoek(f);
  assert.equal(r.stand, 'GEMETEN');
  assert.deepEqual(r.overgangen[0].maten, [{ maat: 'lagen', van: 2, naar: 1 }, { maat: 'onderhoud', van: 2, naar: 3 }]);
});

for (const state of ['UNKNOWN', 'crash']) test('geen overgang over ongemeten tussencommit: ' + state, async t => {
  const r = await H.onderzoek(fixture(t, ['PASS', state, 'FAIL']));
  assert.equal(r.stand, 'ONVOLDOENDE_BEWIJS');
  assert.deepEqual(r.overgangen, []);
  assert.deepEqual(r.herstelverloop, [], 'Onvolledig bewijs levert geen herstelkennis');
  assert.deepEqual(r.herstelpaden, [], 'Onvolledige historie trekt ook behoudspaden in');
  assert.deepEqual(r.oorzaakSignalen, [], 'Onvolledige historie levert geen oorzaakcluster');
  assert.equal(r.causaleConclusie, false);
});

test('instabiele basis over batches verhindert historische conclusie', async t => {
  const r = await H.onderzoek(fixture(t, ['PASS', 'PASS', 'PASS', 'PASS', 'PASS'], true));
  assert.equal(r.stand, 'ONVOLDOENDE_BEWIJS');
  assert.equal(r.reden, 'basis of vergelijker niet stabiel');
  assert.deepEqual(r.overgangen, []);
  assert.deepEqual(r.herstelverloop, [], 'Onvolledig bewijs levert geen herstelkennis');
  assert.deepEqual(r.herstelpaden, [], 'Onvolledige historie trekt ook behoudspaden in');
  assert.deepEqual(r.oorzaakSignalen, [], 'Onvolledige historie levert geen oorzaakcluster');
});

for (const [label, change, error] of [
  ['ongepind einde', f => { f.einde = undefined; }, /vastgezette/],
  ['te lange reeks', () => {}, /1 tot 24/],
  ['ongeldig budget', f => { f.plan.budget.totaalMs = Infinity; }, /budget/],
  ['andere omgeving', f => { f.plan.omgeving.node = 'v0.0.0'; }, /omgeving/],
  ['onbekend instrument', f => { f.instrument = undefined; }, /instrument/],
  ['merge', f => {
    f.einde = f.plan.einde = f.git('commit-tree', f.git('rev-parse', 'HEAD^{tree}'), '-p', f.einde, '-p', f.basis, '-m', 'merge fixture');
  }, /niet-lineaire/],
  ['geen afstammeling', f => {
    f.einde = f.plan.einde = f.git('commit-tree', f.git('rev-parse', 'HEAD^{tree}'), '-m', 'andere wortel');
  }, /Command failed/]
]) test('weigert ' + label, async t => {
  const f = fixture(t, label === 'te lange reeks' ? Array(26).fill('PASS') : undefined);
  change(f);
  await assert.rejects(H.onderzoek(f), error);
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});

test('tussentijdse wijziging buiten scope verdwijnt niet door latere terugdraaiing', async t => {
  const f = fixture(t, ['PASS', 'PASS']);
  fs.writeFileSync(path.join(f.root, 'andere-regel.txt'), 'buiten scope');
  f.commit({ state: 'PASS', layers: 2, cost: 2 });
  fs.rmSync(path.join(f.root, 'andere-regel.txt'));
  f.einde = f.plan.einde = f.commit({ state: 'PASS', layers: 2, cost: 2 });
  await assert.rejects(H.onderzoek(f), /buiten gekwalificeerde scope/);
});

test('uitgeput budget levert geen gedeeltelijke historische conclusie', async t => {
  const f = fixture(t), { performance } = require('node:perf_hooks');
  let time = 0;
  t.mock.method(performance, 'now', () => time++ * f.plan.budget.totaalMs);
  const r = await H.onderzoek(f);
  assert.equal(r.stand, 'ONVOLDOENDE_BEWIJS');
  assert.equal(r.reden, 'totaalbudget uitgeput');
  assert.deepEqual(r.overgangen, []);
  assert.deepEqual(r.herstelverloop, [], 'Onvolledig bewijs levert geen herstelkennis');
  assert.deepEqual(r.herstelpaden, [], 'Onvolledige historie trekt ook behoudspaden in');
  assert.deepEqual(r.oorzaakSignalen, [], 'Onvolledige historie levert geen oorzaakcluster');
  assert.deepEqual(r.metingen, []);
});

for (const [state, status] of [['FAIL', 0], ['UNKNOWN', 2]]) test('CLI-historie exit bij ' + state, t => {
  const f = fixture(t, ['PASS', state]);
  const plan = path.join(f.root, '.git', 'plan.json'); fs.writeFileSync(plan, JSON.stringify(f.plan));
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, '../scripts/herhaalpakket.js'), 'historie', plan,
    '--wortel=' + f.root, '--basis=' + f.basis, '--einde=' + f.einde, '--instrument=' + f.instrument],
  { encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, status, r.stderr);
  assert.equal(JSON.parse(r.stdout).causaleConclusie, false);
});

test('gewijzigde historische beoordelaar mag geen volledig verslag afgeven', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-historie-controller-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const name of ['herhaalhistorie.js', 'herhaalvergelijking.js', 'ci-beleidsgrens.js'])
    fs.copyFileSync(path.join(__dirname, '../scripts/lib', name), path.join(dir, name));
  const f = fixture(t, ['PASS', 'PASS']);
  f.einde = f.plan.einde = f.commit({ state: 'PASS', layers: 2, cost: 2, controller: path.join(dir, 'herhaalhistorie.js') });
  const r = await require(path.join(dir, 'herhaalhistorie.js')).onderzoek(f);
  assert.equal(r.stand, 'ONVOLDOENDE_BEWIJS');
  assert.equal(r.reden, 'historie-instrument gewijzigd');
  assert.deepEqual(r.overgangen, []);
  assert.deepEqual(r.herstelverloop, [], 'Onvolledig bewijs levert geen herstelkennis');
  assert.deepEqual(r.herstelpaden, [], 'Onvolledige historie trekt ook behoudspaden in');
  assert.deepEqual(r.oorzaakSignalen, [], 'Onvolledige historie levert geen oorzaakcluster');
});

test('CLI-historie weigert onbegrensde invoer vóór uitvoering', t => {
  const f = fixture(t, ['PASS', 'PASS']);
  const input = path.join(f.root, '.git', 'te-groot.json');
  fs.writeFileSync(input, ' '.repeat(1024 * 1024 + 1));
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, '../scripts/herhaalpakket.js'), 'historie', input],
    { encoding: 'utf8', timeout: 5000 });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /maximaal 1 MiB/);
});

test('gelijke inhoud met andere sleutelvolgorde is geen instabiele basis', async t => {
  const r = await H.onderzoek(fixture(t, ['PASS', 'PASS', 'PASS', 'PASS', 'PASS'], 'volgorde'));
  assert.equal(r.stand, 'GEMETEN', 'sleutelvolgorde verandert geen meetwaarde');
  assert.deepEqual(r.overgangen, []);
  assert.ok(r.herstelverloop.every(g => g.eersteFoutOp === null && g.herstellingen.length === 0));
});

test('herstelverloop bewaart meerdere terugkeren en telt elke commit eenmaal', async t => {
  const f = fixture(t, ['FAIL', 'PASS', 'PASS', 'FAIL', 'FAIL', 'PASS', 'FAIL', 'PASS', 'PASS']);
  const r = await H.onderzoek(f), c = f.commits;
  assert.equal(r.stand, 'GEMETEN');
  assert.equal(r.herstelverloop[0].herstellingen[0].behoudWaarnemingen, 2,
    'Elke gemeten commit telt eenmaal voor herstelbehoud');
  assert.deepEqual(r.herstelverloop[0], {
    garantie: 'contract', basisStand: 'FAIL', eindStand: 'PASS', eersteFoutOp: c[0], terugkeerAantal: 2,
    herstellingen: [
      { hersteldOp: c[1], laatstBehoudenOp: c[2], behoudWaarnemingen: 2, teruggekeerdOp: c[3] },
      { hersteldOp: c[5], laatstBehoudenOp: c[5], behoudWaarnemingen: 1, teruggekeerdOp: c[6] },
      { hersteldOp: c[7], laatstBehoudenOp: c[8], behoudWaarnemingen: 2, teruggekeerdOp: null }
    ]
  });
  assert.deepEqual(r.herstelverloop[1], { garantie: 'isolation', basisStand: 'PASS', eindStand: 'PASS',
    eersteFoutOp: null, herstellingen: [], terugkeerAantal: 0 });
});

test('een blijvende fout is geen herstel of herhaalde terugkeer', async t => {
  const f = fixture(t, ['FAIL', 'FAIL', 'FAIL']), r = await H.onderzoek(f);
  assert.deepEqual(r.herstelverloop[0], { garantie: 'contract', basisStand: 'FAIL', eindStand: 'FAIL',
    eersteFoutOp: f.basis, herstellingen: [], terugkeerAantal: 0 });
});

test('latere onbekende meting trekt eerder herstelverloop van deze reeks in', async t => {
  const r = await H.onderzoek(fixture(t, ['FAIL', 'PASS', 'PASS', 'PASS', 'UNKNOWN']));
  assert.equal(r.stand, 'ONVOLDOENDE_BEWIJS');
  assert.equal(r.metingen.length, 2);
  assert.deepEqual(r.herstelverloop, [], 'Onvolledig bewijs levert geen herstelkennis');
  assert.deepEqual(r.herstelpaden, [], 'Onvolledige historie trekt ook behoudspaden in');
  assert.deepEqual(r.oorzaakSignalen, [], 'Onvolledige historie levert geen oorzaakcluster');
});

test('groepeert herhaalde historische overgangen zonder dubbele basis of oorzaakclaim', async t => {
  const f = fixture(t, ['FAIL', 'PASS', 'PASS', 'FAIL', 'PASS'], false, true);
  const r = await H.onderzoek(f);
  assert.equal(r.stand, 'GEMETEN');
  assert.equal(r.oorzaakSignalen.length, 1);
  assert.deepEqual(r.oorzaakSignalen[0].garanties, ['contract', 'isolation']);
  assert.deepEqual(r.oorzaakSignalen[0].waarnemingen.map(x => x.commit), f.commits);
  assert.equal(r.oorzaakSignalen[0].causaleConclusie, false);
});
test('latere UNKNOWN verwijdert ook een eerder zichtbaar gezamenlijk herstelpatroon', async t => {
  const r = await H.onderzoek(fixture(t, ['FAIL', 'PASS', 'PASS', 'PASS', 'UNKNOWN'], false, true));
  assert.equal(r.stand, 'ONVOLDOENDE_BEWIJS');
  assert.deepEqual(r.oorzaakSignalen, [], 'Onvolledige historie levert geen oorzaakcluster');
});

for (const eerderGemeten of [false, true]) test('geladen meetbron verandert voor volgende aanroep: ' + eerderGemeten, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-geladen-bron-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const naam of ["herhaalhistorie", "herhaalvergelijking", "ci-beleidsgrens"])
    fs.copyFileSync(path.join(__dirname, '../scripts/lib', naam + '.js'), path.join(dir, naam + '.js'));
  const bron = path.join(dir, 'herhaalhistorie.js'), geladen = require(bron), f = fixture(t, ['FAIL', 'PASS']);
  if (eerderGemeten) await geladen.onderzoek(f);
  fs.appendFileSync(bron, '\n// nieuw bronbeeld na module-initialisatie\n');
  const exec = cp.execFileSync;
  let gitStappen = 0;
  t.mock.method(cp, 'execFileSync', (...args) => { gitStappen++; return exec(...args); });
  await assert.rejects(geladen.onderzoek(f), /Geladen meetbron gewijzigd/,
    'Verouderde geladen meetbron mag geen proef starten');
  assert.equal(gitStappen, 0, 'Bronweigering gaat vooraf aan Git en kandidaatopbouw');
  t.mock.restoreAll();
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
  assert.equal(f.git('status', '--porcelain'), '');
  if (eerderGemeten) {
    const child = cp.spawnSync(process.execPath, ['-e',
      "require(process.argv[1]).onderzoek(JSON.parse(process.argv[2])).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e);process.exitCode=1;})",
      bron, JSON.stringify(f)], { encoding: 'utf8', timeout: 30000 });
    assert.equal(child.status, 0, child.stderr);
    const r = JSON.parse(child.stdout);
    assert.equal(r.stand, 'GEMETEN');
    assert.equal(r.uitvoerderHash, require('node:crypto').createHash('sha256').update(fs.readFileSync(bron)).digest('hex'));
  }
});

for (const tijdens of [true, false]) test('invoer blijft eigendom van aanroeper, tijdens uitvoering: ' + tijdens, async t => {
  const f = fixture(t, ['FAIL', 'PASS', 'PASS', 'PASS', 'PASS']), origineel = structuredClone(f.plan);
  const planHash = require('node:crypto').createHash('sha256').update(JSON.stringify(origineel)).digest('hex');
  const lopend = H.onderzoek(f);
  let r;
  if (!tijdens) r = await lopend;
  f.plan.omgeving.node = 'v0.0.0';
  f.plan.instrument.blob = 'a'.repeat(40);
  f.plan.garanties.push('niet-gemeten');
  f.plan.budget.totaalMs = 1;
  if (tijdens) r = await lopend;
  assert.equal(r.planHash, planHash, 'Uitvoering blijft gebonden aan oorspronkelijke invoer');
  assert.equal(r.stand, 'GEMETEN');
  assert.deepEqual(r.omgeving, origineel.omgeving,
    'Rapport deelt geen veranderbare omgeving met aanroeper');
  assert.deepEqual(r.instrument, origineel.instrument,
    'Rapport deelt geen veranderbaar instrument met aanroeper');
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});


test('gewijzigde Git-boomlezer levert geen historische herstelkennis', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-historie-lezerbinding-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const naam of ['herhaalhistorie', 'herhaalvergelijking', 'ci-beleidsgrens'])
    fs.copyFileSync(path.join(__dirname, '../scripts/lib', naam + '.js'), path.join(dir, naam + '.js'));
  const geladen = require(path.join(dir, 'herhaalhistorie.js')), f = fixture(t);
  const lopend = geladen.onderzoek(f);
  fs.appendFileSync(path.join(dir, 'ci-beleidsgrens.js'), '\n// gewijzigde lezer tijdens historie\n');
  const r = await lopend;
  assert.equal(r.stand, 'ONVOLDOENDE_BEWIJS', 'Gewijzigde Git-boomlezer trekt herstelkennis in');
  assert.deepEqual(r.overgangen, []);
  assert.deepEqual(r.herstelverloop, []);
  assert.deepEqual(r.oorzaakSignalen, []);
  assert.deepEqual(r.herstelpaden, [], 'Gewijzigde meetbron trekt ook behoudspaden in');
  assert.equal(r.metingen[0].bronLezer.geldig, false);
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});

test('herstelpaden volgen iedere echte ouderkant zonder zijtakken te salderen', async t => {
  const f = diamant(t), r = await H.onderzoek(f);
  assert.deepEqual(r.herstelpaden, [
    { garantie: 'contract', herstellingen: [
      { hersteldVan: f.basis, hersteldOp: f.links,
        behoudKanten: [{ voor: f.links, na: f.einde }], terugkeerKanten: [] },
      { hersteldVan: f.rechts, hersteldOp: f.einde, behoudKanten: [], terugkeerKanten: [] }
    ] },
    { garantie: 'isolation', herstellingen: [] }
  ], 'Mergeherstel moet echte ouderkanten en afzonderlijke garanties bewaren');
  assert.deepEqual(r.herstelverloop, [], 'Geen fictieve lineaire reeks bij een merge');
});

test('een terugkeer op een zijtak blijft zichtbaar naast behoud via een andere tak', async t => {
  const f = fixture(t, ['FAIL', 'PASS']), herstel = f.einde;
  f.git('checkout', '-b', 'terugkeer', herstel);
  const fout = f.commit({ state: 'FAIL', index: 2, layers: 2, cost: 2 });
  f.git('checkout', '-b', 'behoud', herstel);
  const goed = f.commit({ state: 'PASS', index: 3, layers: 2, cost: 2 });
  f.einde = f.plan.einde = f.git('commit-tree', f.git('rev-parse', goed + '^{tree}'),
    '-p', fout, '-p', goed, '-m', 'herstel via merge');
  f.git('reset', '--hard', f.einde); f.plan.afstamming = 'alle-ouders';
  const r = await H.onderzoek(f), hs = r.herstelpaden[0].herstellingen;
  assert.equal(r.stand, 'GEMETEN');
  assert.deepEqual(hs, [
    { hersteldVan: f.basis, hersteldOp: herstel,
      behoudKanten: [{ voor: herstel, na: goed }, { voor: goed, na: f.einde }],
      terugkeerKanten: [{ voor: herstel, na: fout }] },
    { hersteldVan: fout, hersteldOp: f.einde, behoudKanten: [], terugkeerKanten: [] }
  ], 'Een groene merge mag de terugkeer op een zijtak niet verbergen');
  assert.equal(r.causaleConclusie, false);
  assert.equal(r.onafhankelijkeGoedkeuring, false);
});

test('herstelpad steekt geen foutperiode over naar een later nieuw herstel', async t => {
  const f = fixture(t, ['FAIL', 'PASS', 'FAIL', 'PASS', 'PASS']), r = await H.onderzoek(f), c = f.commits;
  assert.deepEqual(r.herstelpaden[0].herstellingen, [
    { hersteldVan: c[0], hersteldOp: c[1], behoudKanten: [], terugkeerKanten: [{ voor: c[1], na: c[2] }] },
    { hersteldVan: c[2], hersteldOp: c[3], behoudKanten: [{ voor: c[3], na: c[4] }], terugkeerKanten: [] }
  ], 'Een teruggekeerde fout beëindigt dat behoudspad');
  assert.equal(r.herstelverloop[0].terugkeerAantal, 1);
});

for (const state of ['UNKNOWN', 'crash']) test('ongemeten zijtak publiceert geen herstelpaden: ' + state, async t => {
  const r = await H.onderzoek(diamant(t, state));
  assert.equal(r.stand, 'ONVOLDOENDE_BEWIJS');
  assert.deepEqual(r.herstelpaden, [], 'Onvolledige historie mag geen herstelpaden opleveren');
});

test('samenvloeiende behoudspaden tellen een gedeelde ouderkant niet dubbel', async t => {
  const f = fixture(t, ['FAIL', 'PASS']), herstel = f.einde;
  f.git('checkout', '-b', 'links', herstel);
  const links = f.commit({ state: 'PASS', index: 2, layers: 2, cost: 2 });
  f.git('checkout', '-b', 'rechts', herstel);
  const rechts = f.commit({ state: 'PASS', index: 3, layers: 2, cost: 2 });
  const merge = f.git('commit-tree', f.git('rev-parse', rechts + '^{tree}'),
    '-p', links, '-p', rechts, '-m', 'beide behoudspaden');
  f.git('reset', '--hard', merge); f.plan.afstamming = 'alle-ouders';
  f.einde = f.plan.einde = f.commit({ state: 'PASS', index: 4, layers: 2, cost: 2 });
  const r = await H.onderzoek(f), hs = r.herstelpaden[0].herstellingen;
  assert.equal(hs.length, 1, 'Een gedeeld herstel blijft een oorsprong na splitsen en samenvoegen');
  assert.equal(hs[0].behoudKanten.length, 5, 'Gedeelde ouderkant telt eenmaal per herstel');
  const kanten = hs[0].behoudKanten.map(k => k.voor + ':' + k.na).sort();
  assert.deepEqual(kanten, [[herstel, links], [herstel, rechts], [links, merge], [rechts, merge],
    [merge, f.einde]].map(k => k.join(':')).sort());
  assert.deepEqual(hs[0].terugkeerKanten, []);
});
