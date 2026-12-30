'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const H = require('../scripts/lib/herhaalvergelijking');

// Een onafhankelijk van de kandidaten vastgezet synthetisch meetinstrument.
// Geen verklaring van onafhankelijk eigenaarschap: dit zijn instrumenttests.
const HARNESS = `const fs=require('node:fs'),path=require('node:path');
const root=process.argv[2], x=JSON.parse(fs.readFileSync(path.join(root,'case.json')));
if(x.mode==='timeout')setInterval(()=>{},1000);
else {
 if(x.mode==='control')fs.appendFileSync(x.controller,'\\n// gewijzigde controle');
 if(x.mode==='edit')fs.writeFileSync(path.join(root,'case.json'),'{}');
 if(x.mode==='meter')fs.writeFileSync(__filename,'throw Error("vervangen")');
 if(x.mode==='secret' && process.env.CURE_TEST_SECRET)throw Error('omgeving gelekt');
 let n=0;if(x.counter){n=fs.existsSync(x.counter)?Number(fs.readFileSync(x.counter)):0;fs.writeFileSync(x.counter,String(n+1));}
 if(n===1 && x.repeat==='crash')process.exit(1);
 if(n===1 && x.repeat==='guarantee')x.value=1;
 if(n===1 && x.repeat==='metric')x.cost++;
 if(n===1 && x.repeat==='unknown')x.mode='unknown';
 const r={versie:1,garanties:{correct:x.value===2?'PASS':'FAIL',isolation:x.mode==='unknown'?'UNKNOWN':'PASS'},maten:{complexiteit:x.size,onderhoud:x.cost}};
 if(x.mode==='coupled')r.garanties.isolation=r.garanties.correct;
 if(n===1 && x.repeat==='order'){r.garanties={isolation:r.garanties.isolation,correct:r.garanties.correct};r.maten={onderhoud:x.cost,complexiteit:x.size};}
 console.log(x.mode==='json'?'{}':JSON.stringify(r));
 if(x.mode==='crash')process.exitCode=1;
}`;
function fixture(t, changes = [{ value: 2, size: 1, cost: 1 }], base = { value: 1, size: 2, cost: 2 }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergelijk-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...a) => cp.execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init'); git('config', 'user.email', 'test@invalid'); git('config', 'user.name', 'test');
  fs.writeFileSync(path.join(root, 'instrument.cjs'), HARNESS);
  const commit = x => { fs.writeFileSync(path.join(root, 'case.json'), JSON.stringify(x)); git('add', '.'); git('commit', '-m', 'fixture'); return git('rev-parse', 'HEAD'); };
  const counter=path.join(root,'.git','repeat-counter');
  for(const x of [base,...changes])if(x.repeat)x.counter=counter;
  const basis = commit(base), kandidaten = changes.map((x, i) => { git('checkout', '--detach', basis); return { id: 'k' + i, commit: commit(x) }; });
  const plan = { omgeving: { node: process.version, platform: process.platform, arch: process.arch }, formaat: 'rtg-herhaalvergelijking-v1', basis,
    instrument: { commit: basis, pad: 'instrument.cjs', blob: git('rev-parse', basis + ':instrument.cjs') },
    scope: ['case.json'], garanties: ['correct', 'isolation'], maten: ['complexiteit', 'onderhoud'],
    kandidaten, budget: { perProefMs: 2000, totaalMs: 15000 } };
  return { root, plan, basis, instrument: basis, git, commit };
}

test('echte worktrees vergelijken basis en twee oplossingen zonder bronwijziging', async t => {
  const f = fixture(t, [{ value: 2, size: 1, cost: 1 }, { value: 2, size: 2, cost: 2 }]);
  const r = await H.vergelijk(f);
  assert.deepEqual(r.oordeel, { stand: 'VOORSTEL', voorstel: 'k0' });
  assert.equal(r.onafhankelijkeGoedkeuring, false);
  assert.equal(r.behoud, 'ONVOLDOENDE_BEWIJS', 'een defecte basis is geen eerder bewezen verbetering');
  assert.match(r.uitvoerderHash, /^[a-f0-9]{64}$/);
  assert.equal(r.kolommen.length, 3);
  assert.ok(r.kolommen.every(k => k.stand === 'GEMETEN' && k.proces.code === 0));
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});
for (const [label, candidates, base, expected] of [
  ['geen aantoonbare winst', [{ value: 2, size: 2, cost: 2, note: 'zelfde' }], { value: 2, size: 2, cost: 2 }, 'NIET_WIJZIGEN'],
  ['geen saldering', [{ value: 2, size: 1, cost: 3 }], { value: 2, size: 2, cost: 2 }, 'NIET_WIJZIGEN'],
  ['garantieverlies', [{ value: 1, size: 0, cost: 0 }], { value: 2, size: 2, cost: 2 }, 'NIET_WIJZIGEN'],
  ['gelijkwaardige alternatieven', [{ value: 2, size: 1, cost: 1 }, { value: 2, size: 1, cost: 1, note: 'ander' }], undefined, 'REVIEW_NODIG']
]) test(label, async t => {
  const r = await H.vergelijk(fixture(t, candidates, base));
  assert.equal(r.oordeel.stand, expected);
  assert.equal(r.oordeel.voorstel, null);
});
for (const mode of ['crash', 'timeout', 'json', 'unknown', 'edit', 'meter']) test('onthoudt zich bij ' + mode, async t => {
  const f = fixture(t, [{ value: 2, size: 1, cost: 1, mode }]);
  if (mode === 'timeout') f.plan.budget.perProefMs = 150;
  const r = await H.vergelijk(f);
  assert.equal(r.oordeel.stand, 'ONVOLDOENDE_BEWIJS');
  assert.equal(r.oordeel.voorstel, null);
  assert.equal(r.behoud, 'ONVOLDOENDE_BEWIJS');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});
test('productieomgeving wordt niet doorgegeven aan de proef', async t => {
  const f = fixture(t, [{ value: 2, size: 1, cost: 1, mode: 'secret' }]);
  const old = process.env.CURE_TEST_SECRET;
  process.env.CURE_TEST_SECRET = 'synthetisch';
  try { assert.equal((await H.vergelijk(f)).oordeel.stand, 'VOORSTEL'); }
  finally { if (old === undefined) delete process.env.CURE_TEST_SECRET; else process.env.CURE_TEST_SECRET = old; }
});
for (const [label, change] of [
  ['andere runtime', f => { f.plan.omgeving.node = 'v0.0.0'; }],
  ['ongepinde basis', f => { f.basis = undefined; }],
  ['ongepind instrument', f => { f.instrument = undefined; }],
  ['verouderde meter', f => { f.plan.instrument.blob = 'a'.repeat(40); }],
  ['ontbrekende scope', f => { f.plan.scope = ['ander.js']; }],
  ['dubbele garanties', f => { f.plan.garanties.push('correct'); }],
  ['onbegrensd budget', f => { f.plan.budget.totaalMs = Infinity; }],
  ['onbekende commit', f => { f.plan.kandidaten[0].commit = 'a'.repeat(40); }],
  ['padontsnapping', f => { f.plan.instrument.pad = '../instrument.cjs'; }]
]) test('weigert ' + label + ' voor uitvoering', async t => {
  const f = fixture(t); change(f);
  await assert.rejects(H.vergelijk(f));
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});
test('verlopen totaalbudget levert geen gedeeltelijke keuze op', async t => {
  const f = fixture(t, [{ value: 2, size: 1, cost: 1 }]);
  f.plan.budget = { perProefMs: 10, totaalMs: 10 };
  const r = await H.vergelijk(f);
  assert.equal(r.oordeel.stand, 'ONVOLDOENDE_BEWIJS');
  assert.equal(r.behoud, 'ONVOLDOENDE_BEWIJS');
});
test('onbekende en ontbrekende meetwaarden worden geen nul', () => {
  const p = { garanties: ['correct'], maten: ['complexiteit'] };
  for (const x of [{}, { versie: 1, garanties: { correct: 'PASS' }, maten: {} },
    { versie: 1, garanties: { correct: 'PASS' }, maten: { complexiteit: null } }])
    assert.throws(() => H.leesUitslag(JSON.stringify(x), p));
});

test('bron-eigen Git-padgaranties blijven onder de gewone testsuite bewaakt', () => {
  const root = path.join(__dirname, '..');
  const uit = cp.execFileSync(process.execPath, [path.join(__dirname, 'fixtures/cure-git-paden.cjs'), root],
    { cwd: root, encoding: 'utf8', timeout: 10000 });
  const r = JSON.parse(uit);
  assert.deepEqual(Object.keys(r.garanties).sort(),
    ['ascii', 'unicode', 'tab', 'newline', 'quote', 'eindspatie', 'retirement', 'hernoeming'].sort());
  assert.ok(Object.values(r.garanties).every(v => v === 'PASS'));
  assert.equal(r.maten['onherkende-paden'], 0);
});

test('vergelijkings-CLI begrenst plan en recept vóór JSON-verwerking', t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-planbudget-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const input = path.join(map, 'te-groot.json');
  fs.writeFileSync(input, ' '.repeat(1024 * 1024 + 1));
  for (const opdracht of ['vergelijk', 'transformatie']) {
    const r = cp.spawnSync(process.execPath, [path.join(__dirname, '../scripts/herhaalpakket.js'), opdracht, input],
      { encoding: 'utf8', timeout: 5000 });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /maximaal 1 MiB/);
  }
});

test('gewijzigde vergelijkingscode kan geen voorstel afgeven', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-controlebinding-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const naam of ['herhaalvergelijking.js', 'ci-beleidsgrens.js'])
    fs.copyFileSync(path.join(__dirname, '../scripts/lib', naam), path.join(dir, naam));
  const f = fixture(t, [{ value: 2, size: 1, cost: 1, mode: 'control', controller: path.join(dir, 'herhaalvergelijking.js') }],
    { value: 2, size: 2, cost: 2 });
  const r = await require(path.join(dir, 'herhaalvergelijking.js')).vergelijk(f);
  assert.equal(r.oordeel.stand, 'ONVOLDOENDE_BEWIJS');
  assert.equal(r.oordeel.voorstel, null);
  assert.equal(r.behoud, 'ONVOLDOENDE_BEWIJS');
});

for (const [label, candidate, expected] of [
  ['gelijk gedrag', { value: 2, size: 2, cost: 2, note: 'later' }, 'BEHOUDEN'],
  ['verdere vereenvoudiging', { value: 2, size: 1, cost: 1 }, 'BEHOUDEN'],
  ['terugkerende fout', { value: 1, size: 1, cost: 1 }, 'REGRESSIE'],
  ['hogere onderhoudslast', { value: 2, size: 1, cost: 3 }, 'REGRESSIE'],
  ['onbekende garantie', { value: 2, size: 1, cost: 1, mode: 'unknown' }, 'ONVOLDOENDE_BEWIJS']
]) test('herkwalificatie: ' + label, async t => {
  const f = fixture(t, [candidate], { value: 2, size: 2, cost: 2 });
  const r = await H.vergelijk(f);
  assert.equal(r.behoud, expected);
  assert.equal(r.onafhankelijkeGoedkeuring, false);
  assert.equal(r.kolommen[0].commit, f.basis);
  assert.equal(r.kolommen[1].commit, f.plan.kandidaten[0].commit);
});

for (const [value, mode, stand, status] of [[2, 'gewoon', 'BEHOUDEN', 0],
  [1, 'gewoon', 'REGRESSIE', 2], [2, 'unknown', 'ONVOLDOENDE_BEWIJS', 2]]) {
  test('CLI-herkwalificatie bewaakt exitcode bij ' + stand, t => {
    const f = fixture(t, [{ value, size: 2, cost: 2, mode }], { value: 2, size: 2, cost: 2 });
    const plan = path.join(f.root, '.git', 'proef.json');
    fs.writeFileSync(plan, JSON.stringify(f.plan));
    const r = cp.spawnSync(process.execPath, [path.join(__dirname, '../scripts/herhaalpakket.js'),
      'vergelijk', plan, '--behoud', '--wortel=' + f.root, '--basis=' + f.basis, '--instrument=' + f.instrument],
    { encoding: 'utf8', timeout: 20000 });
    assert.equal(r.status, status, r.stderr);
    assert.equal(JSON.parse(r.stdout).behoud, stand);
  });
}

for (const overschrijding of [0, 1]) test('laatste opruiming telt mee in totaalbudget: ' + overschrijding, async t => {
  const f = fixture(t, [{ value: 2, size: 1, cost: 1 }], { value: 2, size: 2, cost: 2 });
  const { performance } = require('node:perf_hooks');
  let tijd = 0, opgeruimd = 0;
  t.mock.method(performance, 'now', () => tijd);
  const exec = cp.execFileSync;
  t.mock.method(cp, 'execFileSync', function (cmd, args, options) {
    const result = exec.call(this, cmd, args, options);
    if (args.includes('worktree') && args.includes('remove') && ++opgeruimd === 4)
      tijd = f.plan.budget.totaalMs + overschrijding;
    return result;
  });
  const r = await H.vergelijk(f);
  assert.ok(r.kolommen.every(k => k.stand === 'GEMETEN'));
  assert.equal(r.oordeel.stand, 'ONVOLDOENDE_BEWIJS', 'budget na laatste opruiming moet beslissen');
  assert.equal(r.behoud, 'ONVOLDOENDE_BEWIJS');
  assert.equal(r.budget.uitgeput, true);
  assert.deepEqual(r.oorzaakSignalen, [], 'Ongeldige meting levert geen oorzaakcluster');
  assert.equal(r.duurMs, f.plan.budget.totaalMs + overschrijding);
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});

test('verbruik is monotoon en afzonderlijk van kwaliteit', async t => {
  const f = fixture(t);
  let klok = 0;
  t.mock.method(Date, 'now', () => --klok * 100000);
  const r = await H.vergelijk(f);
  assert.equal(r.oordeel.stand, 'VOORSTEL');
  assert.equal(r.budget.uitgeput, false);
  assert.equal(r.budget.totaalMs, f.plan.budget.totaalMs);
  assert.equal(r.budget.perProefMs, f.plan.budget.perProefMs);
  assert.equal(r.budget.proevenMs, r.waarnemingen.reduce((s, k) => s + (k.proces?.duurMs || 0), 0));
  assert.ok(r.budget.proevenMs > 0);
  assert.ok(r.duurMs >= r.budget.proevenMs);
  assert.ok(r.kolommen.every(k => k.proces.duurMs >= 0));
});

test('tijdelijke instrumentmap opruimen valt binnen de gemeten budgetgrens', async t => {
  const f = fixture(t);
  const { performance } = require('node:perf_hooks');
  let tijd = 0;
  t.mock.method(performance, 'now', () => tijd);
  const remove = fs.rmSync;
  t.mock.method(fs, 'rmSync', function (target, options) {
    const result = remove.call(this, target, options);
    if (path.basename(target).startsWith('rtg-herhaalvergelijking-')) tijd = f.plan.budget.totaalMs;
    return result;
  });
  const r = await H.vergelijk(f);
  assert.equal(r.oordeel.stand, 'ONVOLDOENDE_BEWIJS', 'budget na instrumentopruiming moet beslissen');
  assert.equal(r.budget.uitgeput, true);
  assert.deepEqual(r.oorzaakSignalen, [], 'Ongeldige meting levert geen oorzaakcluster');
});

// Meetstabiliteit: een tweede uitvoering is geen retry die rood mag wegpoetsen.
for (const repeat of ['guarantee', 'metric', 'unknown', 'crash']) {
  for (const target of ['basis', 'kandidaat']) test('onthoudt zich bij tweede ' + target + '-meting: ' + repeat, async t => {
    const base = { value: 2, size: 2, cost: 2 };
    const candidate = { value: 2, size: 1, cost: 1 };
    (target === 'basis' ? base : candidate).repeat = repeat;
    const f = fixture(t, [candidate], base), r = await H.vergelijk(f);
    assert.equal(r.oordeel.stand, 'ONVOLDOENDE_BEWIJS', 'Tegenstrijdige herhalingen leveren geen voorstel');
    assert.equal(r.oordeel.voorstel, null);
    assert.equal(r.behoud, 'ONVOLDOENDE_BEWIJS');
    assert.equal(r.waarnemingen.length, 4);
    assert.deepEqual(r.oorzaakSignalen, [], 'Ongeldige meting levert geen oorzaakcluster');
    assert.equal(r.kolommen.length, 2);
    assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
  });
}
test('herhaalt elke commit in een verse worktree en proces, met behoud van ruwe uitslagen', async t => {
  const f = fixture(t, [{ value: 2, size: 1, cost: 1, repeat: 'order' }]);
  const r = await H.vergelijk(f);
  assert.equal(r.oordeel.stand, 'VOORSTEL', 'Veldvolgorde is geen gedragsverschil');
  assert.deepEqual(r.waarnemingen.map(k => k.commit), [f.basis, f.basis, f.plan.kandidaten[0].commit, f.plan.kandidaten[0].commit]);
  assert.ok(r.waarnemingen.every(k => k.stand === 'GEMETEN' && k.proces.code === 0));
  assert.notEqual(r.waarnemingen[2].proces.stdoutHash, r.waarnemingen[3].proces.stdoutHash);
  assert.equal(r.onafhankelijkeGoedkeuring, false);
});
test('onvoldoende budget voor herhaling kan een eerste groene uitslag niet kwalificeren', async t => {
  const f = fixture(t), { performance } = require('node:perf_hooks');
  let tijd = 0;
  t.mock.method(performance, 'now', () => tijd);
  const exec = cp.execFileSync;
  t.mock.method(cp, 'execFileSync', function (cmd, args, options) {
    const result = exec.call(this, cmd, args, options);
    if (args.includes('worktree') && args.includes('remove')) tijd = f.plan.budget.totaalMs;
    return result;
  });
  const r = await H.vergelijk(f);
  assert.equal(r.waarnemingen[0].stand, 'GEMETEN');
  assert.equal(r.oordeel.stand, 'ONVOLDOENDE_BEWIJS');
  assert.equal(r.behoud, 'ONVOLDOENDE_BEWIJS');
  assert.equal(r.budget.uitgeput, true);
  assert.deepEqual(r.oorzaakSignalen, [], 'Ongeldige meting levert geen oorzaakcluster');
});

const kolommenVan = rijen => rijen.map((garanties, i) => ({
  commit: String(i).padStart(40, '0'), stand: 'GEMETEN', uitslag: { garanties, maten: {} }
}));
test('groepeert uitsluitend gelijke niet-constante meetpatronen als oorzaaksignaal', () => {
  const k = kolommenVan([{ a: 'FAIL', b: 'FAIL', c: 'PASS' }, { c: 'PASS', b: 'PASS', a: 'PASS' }]);
  assert.deepEqual(H.oorzaakSignalen(k), [{ garanties: ['a', 'b'],
    waarnemingen: k.map((x, i) => ({ commit: x.commit, stand: i ? 'PASS' : 'FAIL' })),
    verband: 'GELIJK_MEETPATROON', causaleConclusie: false }]);
});
test('onderscheidende kandidaat ontkracht een gedeeld meetpatroon', () => {
  const k = kolommenVan([{ a: 'FAIL', b: 'FAIL' }, { a: 'PASS', b: 'FAIL' }, { a: 'PASS', b: 'PASS' }]);
  assert.deepEqual(H.oorzaakSignalen(k), [], 'Een afwijkende tussenproef verbreekt de groep');
});
for (const stand of ['PASS', 'FAIL']) test('constante ' + stand + ' is geen oorzaakcluster', () => {
  assert.deepEqual(H.oorzaakSignalen(kolommenVan([{ a: stand, b: stand }, { a: stand, b: stand }])), []);
});
test('tegengestelde patronen en losse garanties worden niet samengevoegd', () => {
  assert.deepEqual(H.oorzaakSignalen(kolommenVan([{ a: 'FAIL', b: 'PASS' }, { a: 'PASS', b: 'FAIL' }])), []);
});
test('onbekende garantie of ontbrekende uitvoering verhindert groepsvorming', () => {
  for (const stand of ['UNKNOWN', 'PASS']) {
    const k = kolommenVan([{ a: 'FAIL', b: 'FAIL', c: 'PASS' }, { a: 'PASS', b: 'PASS', c: stand }]);
    if (stand === 'PASS') k[1].stand = 'ONBEPAALD';
    assert.deepEqual(H.oorzaakSignalen(k), []);
  }
  assert.deepEqual(H.oorzaakSignalen([]), []);
  assert.deepEqual(H.oorzaakSignalen(kolommenVan([{ a: 'FAIL', b: 'FAIL' }])), []);
});
for (const onderscheid of [false, true]) test('oorzaaksignaal uit echte geïsoleerde kandidaten: ' + onderscheid, async t => {
  const kandidaten = [{ value: 2, size: 1, cost: 1, mode: 'coupled' }];
  if (onderscheid) kandidaten.splice(0, 0, { value: 1, size: 2, cost: 2 });
  const f = fixture(t, kandidaten, { value: 1, size: 2, cost: 2, mode: 'coupled' });
  const r = await H.vergelijk(f);
  assert.equal(r.oorzaakSignalen.length, onderscheid ? 0 : 1);
  if (!onderscheid) {
    assert.deepEqual(r.oorzaakSignalen[0].garanties, ['correct', 'isolation']);
    assert.deepEqual(r.oorzaakSignalen[0].waarnemingen.map(x => x.commit), r.kolommen.map(k => k.commit));
    assert.equal(r.oorzaakSignalen[0].causaleConclusie, false);
  }
  assert.equal(r.onafhankelijkeGoedkeuring, false);
});

for (const eerderGemeten of [false, true]) test('geladen meetbron verandert voor volgende aanroep: ' + eerderGemeten, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-geladen-bron-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const naam of ["herhaalvergelijking", "ci-beleidsgrens"])
    fs.copyFileSync(path.join(__dirname, '../scripts/lib', naam + '.js'), path.join(dir, naam + '.js'));
  const bron = path.join(dir, 'herhaalvergelijking.js'), geladen = require(bron), f = fixture(t);
  if (eerderGemeten) await geladen.vergelijk(f);
  fs.appendFileSync(bron, '\n// nieuw bronbeeld na module-initialisatie\n');
  const exec = cp.execFileSync;
  let gitStappen = 0;
  t.mock.method(cp, 'execFileSync', (...args) => { gitStappen++; return exec(...args); });
  await assert.rejects(geladen.vergelijk(f), /Geladen meetbron gewijzigd/,
    'Verouderde geladen meetbron mag geen proef starten');
  assert.equal(gitStappen, 0, 'Bronweigering gaat vooraf aan Git en kandidaatopbouw');
  t.mock.restoreAll();
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
  assert.equal(f.git('status', '--porcelain'), '');
  if (eerderGemeten) {
    const child = cp.spawnSync(process.execPath, ['-e',
      "require(process.argv[1]).vergelijk(JSON.parse(process.argv[2])).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e);process.exitCode=1;})",
      bron, JSON.stringify(f)], { encoding: 'utf8', timeout: 30000 });
    assert.equal(child.status, 0, child.stderr);
    const r = JSON.parse(child.stdout);
    assert.equal(r.oordeel.stand, 'VOORSTEL');
    assert.equal(r.uitvoerderHash, require('node:crypto').createHash('sha256').update(fs.readFileSync(bron)).digest('hex'));
  }
});

for (const tijdens of [true, false]) test('invoer blijft eigendom van aanroeper, tijdens uitvoering: ' + tijdens, async t => {
  const f = fixture(t), origineel = structuredClone(f.plan);
  const planHash = require('node:crypto').createHash('sha256').update(JSON.stringify(origineel)).digest('hex');
  const lopend = H.vergelijk(f);
  let r;
  if (!tijdens) r = await lopend;
  f.plan.omgeving.node = 'v0.0.0';
  f.plan.instrument.blob = 'a'.repeat(40);
  f.plan.garanties.push('niet-gemeten');
  f.plan.budget.totaalMs = 1;
  f.plan.kandidaten[0].commit = 'b'.repeat(40);
  if (tijdens) r = await lopend;
  assert.equal(r.planHash, planHash, 'Uitvoering blijft gebonden aan oorspronkelijke invoer');
  assert.equal(r.oordeel.stand, 'VOORSTEL');
  assert.deepEqual(r.omgeving, origineel.omgeving,
    'Rapport deelt geen veranderbare omgeving met aanroeper');
  assert.deepEqual(r.instrument, origineel.instrument,
    'Rapport deelt geen veranderbaar instrument met aanroeper');
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});

function oorzaakFixture(t, mode = 'ingreep') {
  const f = fixture(t), git = f.git;
  fs.writeFileSync(path.join(f.root, 'instrument.cjs'), `const fs=require('node:fs'),path=require('node:path');
const root=process.argv[2],a=JSON.parse(fs.readFileSync(path.join(root,'ingreep.json'))),b=JSON.parse(fs.readFileSync(path.join(root,'context.json')));
const pass=${mode === 'context' ? 'b.aan' : mode === 'interactie' ? 'a.aan&&!b.aan' : 'a.aan'};
console.log(JSON.stringify({versie:1,garanties:{correct:${mode === 'unknown' ? "b.aan?'UNKNOWN':" : ''}pass?'PASS':'FAIL',isolation:'PASS'},maten:{complexiteit:2-Number(a.aan)+Number(b.aan),onderhoud:2}}));`);
  let volgnummer = 0;
  const maak = (basis, a, b) => {
    if (basis) git('checkout', '--detach', basis);
    fs.writeFileSync(path.join(f.root, 'ingreep.json'), JSON.stringify({ aan: a }));
    fs.writeFileSync(path.join(f.root, 'context.json'), JSON.stringify({ aan: b }));
    git('add', '.'); git('commit', '--allow-empty', '-m', 'contrastfixture-' + volgnummer++); return git('rev-parse', 'HEAD');
  };
  f.basis = f.instrument = maak(null, false, false);
  f.plan.basis = f.basis;
  f.plan.instrument = { commit: f.basis, pad: 'instrument.cjs', blob: git('rev-parse', f.basis + ':instrument.cjs') };
  f.plan.scope = ['ingreep.json', 'context.json', 'extra.json'];
  f.plan.kandidaten = [{ id: 'ingreep', commit: maak(f.basis, true, false) },
    { id: 'context', commit: maak(f.basis, false, true) },
    { id: 'combinatie', commit: maak(f.basis, true, true) }];
  f.plan.oorzaakproef = { hypothese: 'De ingreep herstelt correctheid in beide gemeten contexten.',
    ingreep: 'ingreep', context: 'context', combinatie: 'combinatie', garanties: ['correct'] };
  f.maak = maak;
  return f;
}

for (const [mode, stand] of [['ingreep', 'ONDERSTEUND_BINNEN_PROEF'], ['context', 'WEERLEGD'],
  ['interactie', 'WEERLEGD'], ['unknown', 'ONVOLDOENDE_BEWIJS']]) test('gecontroleerde oorzaakproef: ' + mode, async t => {
  const f = oorzaakFixture(t, mode), r = await H.vergelijk(f);
  assert.equal(r.oorzaakproef?.stand, stand, 'Vier gecontroleerde varianten dragen uitsluitend hun gemeten contrast');
  assert.equal(r.oorzaakproef.causaleConclusie, false);
  assert.deepEqual(r.oorzaakproef.ingreepPaden, ['ingreep.json']);
  assert.deepEqual(r.oorzaakproef.contextPaden, ['context.json']);
  assert.deepEqual(r.oorzaakproef.waarnemingen.map(x => x.commit), [f.basis, ...f.plan.kandidaten.map(k => k.commit)]);
  assert.equal(r.waarnemingen.length, 8, 'Iedere variant wordt tweemaal gemeten');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
  assert.equal(f.git('status', '--porcelain'), '');
});

for (const [naam, wijzig] of [
  ['onbekende rol', f => { f.plan.oorzaakproef.ingreep = 'ontbreekt'; }],
  ['dubbele rol', f => { f.plan.oorzaakproef.context = 'ingreep'; }],
  ['onbekende garantie', f => { f.plan.oorzaakproef.garanties = ['onbekend']; }],
  ['lege garanties', f => { f.plan.oorzaakproef.garanties = []; }],
  ['ontbrekende lijstpositie', f => { f.plan.oorzaakproef.garanties = new Array(1); }],
  ['ontbrekende hypothese', f => { delete f.plan.oorzaakproef.hypothese; }],
  ['lege ingreep', f => { f.plan.kandidaten[0].commit = f.maak(f.basis, false, false); }],
  ['lege context', f => { f.plan.kandidaten[1].commit = f.maak(f.basis, false, false); }],
  ['overlappende ingrepen', f => { f.plan.kandidaten[1].commit = f.maak(f.basis, true, true); }],
  ['combinatie mist ingreep', f => { f.plan.kandidaten[2].commit = f.maak(f.basis, false, true); }],
  ['verborgen derde wijziging', f => {
    f.git('checkout', '--detach', f.plan.kandidaten[2].commit);
    fs.writeFileSync(path.join(f.root, 'extra.json'), '{}');
    f.git('add', '.'); f.git('commit', '-m', 'ongemeten derde ingreep');
    f.plan.kandidaten[2].commit = f.git('rev-parse', 'HEAD');
  }]
]) test('oorzaakopzet weigert ' + naam, async t => {
  const f = oorzaakFixture(t); wijzig(f);
  await assert.rejects(H.vergelijk(f), /Oorzaakproef/,
    'Oorzaakproef weigert ongecontroleerde varianten voor proefuitvoering');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});

test('oorzaakproef gebruikt expliciete rollen, niet de kandidaatvolgorde', async t => {
  const f = oorzaakFixture(t), commits = [f.basis, ...f.plan.kandidaten.map(k => k.commit)];
  f.plan.kandidaten.reverse();
  const r = await H.vergelijk(f);
  assert.equal(r.oorzaakproef.stand, 'ONDERSTEUND_BINNEN_PROEF');
  assert.deepEqual(r.oorzaakproef.waarnemingen.map(x => x.commit), commits);
});
test('oorzaakproef controleert ook afwezige objecten in de combinatie', async t => {
  const f = oorzaakFixture(t);
  f.plan.scope.push('case.json');
  for (const index of [0, 2]) {
    f.git('checkout', '--detach', f.plan.kandidaten[index].commit);
    f.git('rm', 'case.json'); f.git('commit', '-m', 'verwijder ongebruikte fixture');
    f.plan.kandidaten[index].commit = f.git('rev-parse', 'HEAD');
  }
  const r = await H.vergelijk(f);
  assert.equal(r.oorzaakproef.stand, 'ONDERSTEUND_BINNEN_PROEF');
  assert.deepEqual(r.oorzaakproef.ingreepPaden, ['case.json', 'ingreep.json']);
});
test('oorzaakproef trekt ondersteuning in bij budgetoverschrijding na meting', async t => {
  const f = oorzaakFixture(t), { performance } = require('node:perf_hooks');
  let tijd = 0;
  t.mock.method(performance, 'now', () => tijd);
  const remove = fs.rmSync;
  t.mock.method(fs, 'rmSync', function (target, options) {
    const result = remove.call(this, target, options);
    if (path.basename(target).startsWith('rtg-herhaalvergelijking-')) tijd = f.plan.budget.totaalMs;
    return result;
  });
  const r = await H.vergelijk(f);
  assert.equal(r.oorzaakproef.stand, 'ONVOLDOENDE_BEWIJS', 'Ongeldige meting levert geen ondersteunde hypothese');
  assert.equal(r.budget.uitgeput, true);
});


for (const vooraf of [false, true]) test('Git-boomlezer gewijzigd voor vergelijking, vooraf geladen: ' + vooraf, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lezerbinding-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const naam of ['herhaalvergelijking', 'ci-beleidsgrens'])
    fs.copyFileSync(path.join(__dirname, '../scripts/lib', naam + '.js'), path.join(dir, naam + '.js'));
  const bron = path.join(dir, 'ci-beleidsgrens.js'), f = fixture(t);
  if (vooraf) require(bron);
  const geladen = vooraf ? null : require(path.join(dir, 'herhaalvergelijking.js'));
  fs.appendFileSync(bron, '\n// gewijzigde gedeelde lezer\n');
  const uitvoerder = geladen || require(path.join(dir, 'herhaalvergelijking.js'));
  await assert.rejects(uitvoerder.vergelijk(f), /Geladen meetbron gewijzigd/,
    'Gewijzigde Git-boomlezer mag geen proef starten');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
  const child = cp.spawnSync(process.execPath, ['-e',
    "require(process.argv[1]).vergelijk(JSON.parse(process.argv[2])).then(r=>console.log(JSON.stringify(r)))",
    path.join(dir, 'herhaalvergelijking.js'), JSON.stringify(f)], { encoding: 'utf8', timeout: 30000 });
  assert.equal(child.status, 0, child.stderr);
  const r = JSON.parse(child.stdout);
  assert.equal(r.oordeel.stand, 'VOORSTEL');
  assert.deepEqual(r.bronLezer, { hash: require('node:crypto').createHash('sha256').update(fs.readFileSync(bron)).digest('hex'), geldig: true });
});
for (const verwijderd of [false, true]) test('Git-boomlezer verandert tijdens vergelijking, verwijderd: ' + verwijderd, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lezerbinding-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const naam of ['herhaalvergelijking', 'ci-beleidsgrens'])
    fs.copyFileSync(path.join(__dirname, '../scripts/lib', naam + '.js'), path.join(dir, naam + '.js'));
  const bron = path.join(dir, 'ci-beleidsgrens.js');
  const geladen = require(path.join(dir, 'herhaalvergelijking.js')), f = fixture(t);
  const verwacht = require('node:crypto').createHash('sha256').update(fs.readFileSync(bron)).digest('hex');
  const lopend = geladen.vergelijk(f);
  if (verwijderd) fs.unlinkSync(bron); else fs.appendFileSync(bron, '\n// gewijzigde lezer tijdens proef\n');
  const r = await lopend;
  assert.equal(r.oordeel.stand, 'ONVOLDOENDE_BEWIJS', 'Gewijzigde Git-boomlezer trekt bewijs in');
  assert.equal(r.oordeel.voorstel, null);
  assert.equal(r.behoud, 'ONVOLDOENDE_BEWIJS');
  assert.deepEqual(r.oorzaakSignalen, []);
  assert.deepEqual(r.bronLezer, { hash: verwacht, geldig: false });
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});
