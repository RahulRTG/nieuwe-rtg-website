/* ============================================================================
   DE JOB HERSPEELD (scripts/lib/jobreplay.js, eigenaarsbesluit D4).

   Een herspeelde job telt in de bewijsladder als lokaal. Dat mag alleen als hij
   hier dezelfde handeling is, op een punt na dat bij elk mechanisme staat (de
   kandidaat is hier HEAD, en dus de workflowrevisie). Deze toetsen bewaken de
   drie manieren waarop dat stil mis kan gaan:
     - een waarde die de replay invult terwijl hij hem niet heeft (een geheim,
       een andere run, een naam van de runner): de tabellen zijn gesloten, en
       elk atoom in de echte werkstromen staat in een van de twee;
     - een stap die niet liep en toch `success` heet: de uitkomst komt uit een
       echte exitcode, en wat niet liep is `skipped` of `cancelled`;
     - een lek naar deze repo: de replay draait op een wegwerpwerkboom van HEAD,
       zonder niet-vastgelegd werk, en laat geen werkboom, tak of bestand achter.
   ========================================================================== */

// @rtg-registercontrole: het expliciete expressiecorpus moet bij de workflows blijven passen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const W = require('../scripts/lib/werkstroom');
const JR = require('../scripts/lib/jobreplay');
const lokaal = require('../scripts/ci-lokaal');

const CHECKOUT = 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1';
const SETUP_NODE = 'actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce';
const UPLOAD = 'actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9';

/* Een job zoals ronde.yml#appbewijs hem schrijft: de kandidaat op jobniveau en
   een checkout van die kandidaat met de volle geschiedenis. */
function jobTekst(stappen, o) {
  const x = o || {};
  return ['on:', '  ' + (x.aanleiding || 'workflow_dispatch') + ':', 'jobs:', '  ' + (x.voor || ''),
    '  j:', '    runs-on: ' + (x.runsOn || 'ubuntu-latest'), ...(x.job || []),
    '    env:', '      CANDIDATE_SHA: ${{ inputs.candidate }}', ...(x.env || []),
    '    steps:', '      - uses: ' + (x.checkout || CHECKOUT), '        with:', '          ref: ' + (x.ref || '${{ inputs.candidate }}'),
    x.diepte === null ? '' : '          fetch-depth: ' + (x.diepte === undefined ? '0' : x.diepte), '          persist-credentials: false',
    ...stappen].filter(r => r.trim() !== '').join('\n');
}
const ws = tekst => ({ bestand: 'f.yml', doc: W.ontleed(tekst) });
const model = (tekst, opties) => JR.herspeelbaar(ws(tekst), 'j', W.poortenVan('f.yml', tekst).filter(g => g.job === 'j'), opties);

const zonderGit = () => Object.fromEntries(Object.entries(process.env).filter(([n]) => !/^GIT_/i.test(n)));
function wegwerpRepo() {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-replaywortel-'));
  const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8', env: zonderGit() }).trim();
  git('init', '-q'); git('config', 'user.email', 'proef@rtg.invalid'); git('config', 'user.name', 'proef');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'vastgelegd\n');
  fs.writeFileSync(path.join(repo, '.nvmrc'), process.versions.node + '\n');
  fs.writeFileSync(path.join(repo, '.gitignore'), '.release/\n');
  fs.mkdirSync(path.join(repo, 'sub'));
  fs.writeFileSync(path.join(repo, 'sub', 'b.txt'), 'b\n');
  git('add', '.'); git('commit', '-q', '-m', 'basis');
  const toestand = () => [git('status', '--porcelain', '--ignored', '--untracked-files=all'), git('worktree', 'list', '--porcelain'),
    git('for-each-ref', '--format=%(refname)')].join('\n--\n');
  return { repo, git, toestand, weg: () => fs.rmSync(repo, { recursive: true, force: true }) };
}
const geenRunner = () => ({ er: true });
/* De map van een replay blijft na afloop staan (logs en artefacten); deze
   toetsen ruimen hun mappen op, ook als een bewering zakt. */
const mappen = [];
test.after(() => { for (const m of mappen) fs.rmSync(m, { recursive: true, force: true }); });
async function speel(tekst, repo, extra, opties) {
  const m = model(tekst, opties);
  assert.equal(m.ja, true, 'de fixture hoort herspeelbaar te zijn: ' + m.waarom);
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-replay-'));
  mappen.push(map);
  return { m, map, uit: await JR.speel(m, Object.assign({ wortel: repo, map, voorziening: geenRunner, hostslot: path.join(map, 'host.lock'),
    bronpoort: async root => ({ kandidaat: require('../scripts/lib/pr-voorbereiding').kandidaat(root) }) }, extra || {})) };
}
const lees = (map, index, rel) => fs.readFileSync(path.join(map, 'artefacten', String(index), rel), 'utf8');

/* ---------------------------------------------------------------- tabellen */

/* VOLLEDIG. Elk atoom dat de echte werkstromen uitvoeren (env op elk niveau,
   run, with, shell, werkmap) staat in HERLEIDING of in NOOIT. Een nieuw soort
   waarde zakt hier met bestand en regel: hij hoort bij een mens en niet stil
   in een van de twee tabellen. */
test('elk atoom in de echte werkstromen valt in HERLEIDING of NOOIT', () => {
  const onbekend = [];
  let geteld = 0;
  for (const stroom of W.werkstromen()) {
    const jobs = stroom.doc.jobs || {};
    for (const [jobId, job] of Object.entries(jobs)) {
      const plekken = [[stroom.doc.env, false, stroom.doc.__regel], [job && job.env, false, job && job.__regel]];
      for (const stap of (job && Array.isArray(job.steps) ? job.steps : [])) {
        if (!stap || typeof stap !== 'object') continue;
        plekken.push([stap.env, false, stap.__regel], [stap.run, true, stap.__regel], [stap.with, false, stap.__regel],
          [stap.shell, false, stap.__regel], [stap['working-directory'], false, stap.__regel]);
      }
      for (const [waarde, isRun, regel] of plekken) {
        const teksten = waarde && typeof waarde === 'object' ? Object.values(waarde) : [waarde];
        for (const t of teksten) for (const a of JR.atomenIn(t, isRun)) {
          geteld++;
          if (!JR.indeling(a)) onbekend.push(stroom.bestand + ':' + regel + ' (' + jobId + ') ' + a.tekst);
        }
      }
    }
  }
  assert.ok(geteld > 100, 'de werkstromen zijn gelezen (' + geteld + ' atomen)');
  assert.deepEqual(onbekend, [], 'onbekende atomen');
});

/* GESLOTEN. Wat de eigenaar verbood, valt nooit in HERLEIDING, ook niet in een
   andere schrijfwijze; en wat in HERLEIDING staat, kan vul() invullen, en niets
   anders. */
test('HERLEIDING en NOOIT zijn gescheiden, en vul() vult alleen HERLEIDING in', () => {
  const herleid = ['github.sha', 'inputs.candidate', 'github.workspace', 'toJSON(steps)', 'steps.taken.outcome'];
  const verboden = {
    geheim: ['secrets.RTG_TOKEN', 'github.token', 'GitHub.Token', "github['token']", "inputs.x || secrets.Y"],
    ketenwaarde: ['vars.STAGING_URL', 'inputs.ci_run', 'inputs.previous_release', 'inputs.previous_tag', 'github.run_id', 'github.run_attempt',
      'github.run_number', 'inputs.candidate || github.sha', 'steps.a.outputs.x', 'steps.a.conclusion', 'matrix.deel', 'env.X',
      'github.event_name', 'github.event.pull_request.base.sha', 'github.event.before',
      "github.event.pull_request.base.sha || github.event.before || ''", 'github.repository', 'Github.sha', 'inputs.scope'],
    runnerwaarde: ['runner.os', 'runner.temp'],
    artefact: ['needs.preflight.outputs.split', 'needs.a.result']
  };
  for (const e of herleid) {
    const d = JR.indeling({ expressie: e });
    assert.equal(d && d.tabel, 'herleiding', e);
    assert.doesNotThrow(() => JR.vul('${{ ' + e + ' }}', { sha: 'a'.repeat(40), werkruimte: '/w', steps: {} }), e);
  }
  assert.equal(JR.HERLEIDING.length, herleid.length, 'elke regel van HERLEIDING heeft hier een voorbeeld');
  for (const [soort, lijst] of Object.entries(verboden)) for (const e of lijst) {
    const d = JR.indeling({ expressie: e });
    assert.equal(d && d.tabel, 'nooit', e);
    assert.equal(d.regel.soortReden, soort, e);
    assert.throws(() => JR.vul('${{ ' + e + ' }}', { sha: 'a'.repeat(40), werkruimte: '/w', steps: {} }), /niet herleid/, e);
  }
  for (const n of ['$GITHUB_STEP_SUMMARY', '${GITHUB_OUTPUT}', 'process.env.GITHUB_SHA', 'process.env.RUNNER_TEMP', '$CI', 'env.CI'])
    assert.equal(JR.atomenIn('x ' + n + ' y', true).filter(a => a.runner).length, 1, n);
  assert.deepEqual(JR.atomenIn('echo $CANDIDATE_SHA $MY_GITHUB_X ${CIRCLE}', true), [], 'een eigen naam is geen naam van de runner');
});

/* ------------------------------------------------------------- de expressie */

/* DE EVALUATOR (stap 16) neemt alleen ||, &&, format() en letterlijke waarden
   aan, en rekent zoals GitHub: || en && geven een van hun operanden terug en
   niet true of false, && bindt sterker, en in een ${{ }} wordt null '' en een
   boolean 'true' of 'false'. Alles daarbuiten is null, en dan rekent niemand. */
test('de evaluator: alleen ||, &&, format() en letterlijke waarden, met de regels van GitHub', () => {
  const waarden = { a: 'a', leeg: '', nul: null, nee: false, ja: true, z: 'z', w: '/w' };
  const uit = (e, extra) => {
    const b = JR.ontleed(e);
    assert.ok(b, 'aangenomen: ' + e);
    const w = Object.assign({}, waarden, extra);
    return JR.reken(b, p => { assert.ok(Object.prototype.hasOwnProperty.call(w, p), 'pad ' + p); return w[p]; });
  };
  const gevallen = [
    ['leeg || a', 'a'], ['a || z', 'a'], ['nul || nee', false], ["leeg || ''", ''], ['nee && z', false], ['ja && z', 'z'],
    ['leeg && z', ''], ['a || nee && z', 'a'], ['leeg || ja && z', 'z'], ['nul && a || z', 'z'], ["'it''s'", "it's"],
    ["null || 'x'", 'x'], ['true && false', false], ["format('{1}-{0}', a, z)", 'z-a'], ["format('{{{0}}}', a)", '{a}'],
    ["format('{0}|{1}|{2}', ja, nul, nee)", 'true||false'], ["nee && format('{0}/p', w) || ''", ''], ["ja && format('{0}/p', w) || ''", '/w/p']];
  for (const [e, verwacht] of gevallen) assert.deepEqual(uit(e), verwacht, e);
  assert.deepEqual(JR.paden(JR.ontleed("x.y && format('{0}', github.workspace) || inputs.k")), ['x.y', 'github.workspace', 'inputs.k']);
  assert.deepEqual([null, true, false, '', 'x'].map(JR.alsTekst), ['', 'true', 'false', '', 'x']);
  assert.throws(() => JR.alsTekst(undefined));
  const buiten = ["a == 'b'", 'a != b', '!a', '(a || b)', 'a || (b)', 'a[0]', "github['token']", 'toJSON(steps)', "contains(a, 'b')",
    "FORMAT('{0}', a)", "Format('{0}', a)", 'format(a, b)', "format('{1}', a)", "format('{', a)", "format('}', a)", "format('{0}' a)",
    "format('{0}', a", '1', 'a || 1', 'a ||', '|| a', 'a b', '', '   ', "'open", 'a > b', 'a < b', 'a.*.b', 'a.b.', '.a', 'a && && b'];
  for (const e of buiten) assert.equal(JR.ontleed(e), null, e);
});

/* HET CORPUS (T9): elke expressie in .github/workflows. Wat de evaluator
   aanneemt, past in zijn grammatica, en wat hij weigert niet: een onafhankelijke
   lezing hieronder (buiten letterlijke teksten geen ==, !=, !, <, >, [, *, getal
   of haakje, behalve dat van format) moet het daarover met hem eens zijn. En de
   samengestelde expressies die hij aanneemt, staan hier met naam: een nieuwe
   hoort een mens te bereiken en niet stil mee te rekenen. */
const WERKSTROMEN = path.join(__dirname, '..', '.github', 'workflows');
const echteExpressies = () => {
  const alle = new Map();
  for (const f of fs.readdirSync(WERKSTROMEN).filter(n => /\.ya?ml$/.test(n)).sort())
    for (const m of fs.readFileSync(path.join(WERKSTROMEN, f), 'utf8').matchAll(/\$\{\{([\s\S]*?)\}\}/g))
      if (!alle.has(m[1].trim())) alle.set(m[1].trim(), f);
  return alle;
};
test('het corpus: de evaluator op elke expressie in de echte werkstromen', () => {
  const alle = echteExpressies();
  assert.ok(alle.size > 80, 'de werkstromen zijn gelezen (' + alle.size + ' expressies)');
  const ander = e => /==|!=|[!<>[\]*]|(?<![\w.-])\d|(?<!\bformat)\(/.test(e.replace(/'(?:[^']|'')*'/g, "''"));
  const samengesteld = [];
  for (const [e, f] of alle) {
    const b = JR.ontleed(e);
    assert.equal(b === null, ander(e), f + ': ' + e);
    if (b && !b.pad) samengesteld.push(f + ': ' + e);
  }
  assert.deepEqual(samengesteld, [
    'ci.yml: github.event.pull_request.number || github.ref',
    "ci.yml: github.event.pull_request.base.sha || github.event.before || ''",
    "live-monitor.yml: steps.meet.outputs.tls_status || 'onbekend'",
    "live-monitor.yml: steps.meet.outputs.sonde_status || 'onbekend'",
    "ronde.yml: inputs.scope || 'full'",
    'ronde.yml: inputs.candidate || github.sha',
    "ronde.yml: inputs.profile && format('{0}/artifacts/performance-debt/profiles', github.workspace) || ''"]);
  /* De twee van ronde.yml#performance-debt, zoals GitHub ze rekent: met de
     standaardwaarden (candidate '', profile false) en met een ingevulde start. */
  const kandidaat = JR.ontleed('inputs.candidate || github.sha');
  const profiel = JR.ontleed("inputs.profile && format('{0}/artifacts/performance-debt/profiles', github.workspace) || ''");
  const sha = 'a'.repeat(40), x = 'b'.repeat(40);
  const met = w => p => { assert.ok(Object.prototype.hasOwnProperty.call(w, p), p); return w[p]; };
  /* De grammatica kan de CURE-basis berekenen wanneer beide bronwaarden
     bekend zijn. Dat geeft de jobreplay geen recht ontbrekende waarden in te
     vullen: HERLEIDING/NOOIT hierboven blijven die context weigeren. */
  const cure = JR.ontleed("github.event.pull_request.base.sha || github.event.before || ''");
  for (const [pr, voor, verwacht] of [[sha, x, sha], [sha, '', sha], ['', x, x], ['', '', '']]) {
    assert.equal(JR.reken(cure, met({ 'github.event.pull_request.base.sha': pr, 'github.event.before': voor })), verwacht);
  }
  assert.throws(() => JR.reken(cure, met({ 'github.event.pull_request.base.sha': '' })), /github.event.before/);
  const basis = { 'github.sha': sha, 'github.workspace': '/home/runner/work/r/r' };
  assert.equal(JR.reken(kandidaat, met(Object.assign({ 'inputs.candidate': '' }, basis))), sha);
  assert.equal(JR.reken(kandidaat, met(Object.assign({ 'inputs.candidate': x }, basis))), x);
  assert.equal(JR.alsTekst(JR.reken(profiel, met(Object.assign({ 'inputs.profile': false }, basis)))), '');
  assert.equal(JR.reken(profiel, met(Object.assign({ 'inputs.profile': true }, basis))), '/home/runner/work/r/r/artifacts/performance-debt/profiles');
});

/* ------------------------------------------------------------- herspeelbaar */

/* WAT NIET MAG, LAAT DE JOB STAAN ZOALS HIJ WAS. Elke variant hieronder wijkt
   op een punt af van een herspeelbare job; dat punt, en niets anders, weigert
   hem, met de soort van de reden. En in het plan is elke rij dan precies wat
   hij zonder replay was. */
const STAP = ['      - run: node scripts/check.js'];
const VARIANTEN = {
  'een geheim': [{ env: ['      TOKEN: ${{ secrets.RTG_TOKEN }}'] }, 'geheim'],
  'het token': [{ env: ['      TOKEN: ${{ github.token }}'] }, 'geheim'],
  'een variabele': [{ env: ['      URL: ${{ vars.STAGING_URL }}'] }, 'ketenwaarde'],
  'een andere run': [{ env: ['      RUN: ${{ inputs.ci_run }}'] }, 'ketenwaarde'],
  'een vorige release': [{ env: ['      VORIG: ${{ inputs.previous_release }}'] }, 'ketenwaarde'],
  'een run-id': [{ env: ['      RUN: ${{ github.run_id }}'] }, 'ketenwaarde'],
  'een naam van de runner in de YAML': [{ env: ['      RUNNER_SHA: ${{ github.sha }}'] }, 'runnerwaarde'],
  'CI in de YAML': [{ env: ["      CI: 'true'"] }, 'runnerwaarde'],
  'de samenvatting van de runner': [{ stap: ['      - run: echo klaar >> "$GITHUB_STEP_SUMMARY"'] }, 'runnerwaarde'],
  'een run-blok dat de runner leest': [{ stap: ["      - run: node -e 'console.log(process.env.GITHUB_SHA)'"] }, 'runnerwaarde'],
  'een script dat zelf de runner leest': [{ stap: ['      - run: node scripts/ci-pg-bewijs.js'] }, 'runnerwaarde'],
  'een andere shell': [{ stap: ['      - shell: python', '        run: print(1)'] }, 'replay'],
  'een werkmap buiten de werkruimte': [{ stap: ['      - working-directory: ..', '        run: ls'] }, 'werkmap'],
  'de uitvoer van een andere job': [{ voor: 'a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo a', job: ['    needs: [a]'],
    env: ['      X: ${{ needs.a.outputs.x }}'] }, 'artefact'],
  'needs naar een job die er niet is': [{ job: ['    needs: [weg]'] }, 'replay'],
  'een artefact': [{ stap: ['      - uses: actions/download-artifact@fa0a91b85d4f404e444e00e005971372dc801d16'] }, 'actie'],
  'een matrix': [{ job: ['    strategy:', '      matrix:', '        deel: [1, 2]'] }, 'replay'],
  'macOS': [{ runsOn: 'macos-15' }, 'platform'],
  'een diepte die geen getal is': [{ diepte: 'alles' }, 'checkout'],
  'een tak in plaats van HEAD': [{ ref: 'main' }, 'checkout'],
  'een andere commit dan HEAD': [{ ref: "'0123456789abcdef0123456789abcdef01234567'" }, 'checkout'],
  'een checkout zonder pin': [{ checkout: 'actions/checkout@v4' }, 'actie'],
  'een andere action': [{ stap: ['      - uses: docker/login-action@74a5d142397b4f367a81961eba4e8cd7edddf772'] }, 'actie'],
  'inrichting': [{ stap: ['      - run: sudo apt-get install -y jq'] }, 'inrichting'],
  'een voorwaarde met een expressie': [{ stap: ["      - if: github.event_name == 'push'", '        run: echo x'] }, 'replay'],
  'een uitkomst van een latere stap': [{ stap: ['      - run: echo ${{ steps.later.outcome }}', '      - id: later', '        run: echo y'] }, 'replay']
};
test('een verboden atoom of vorm laat de job staan, met de soort van de reden', () => {
  assert.equal(model(jobTekst(STAP)).ja, true, 'de basis is herspeelbaar');
  for (const [naam, [x, soort]] of Object.entries(VARIANTEN)) {
    const m = model(jobTekst(STAP.concat(x.stap || []), x));
    assert.equal(m.ja, false, naam);
    assert.equal(m.soortReden, soort, naam + ': ' + m.waarom);
  }
});

function fixtureMap(tekst) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-replaystroom-'));
  fs.writeFileSync(path.join(map, 'f.yml'), tekst + '\n');
  return map;
}
const ALLES = { alle: true, gedekt: new Set(), register: false, voorziening: () => ({ er: true }) };
const kern = r => ({ regel: r.gat.regel, stand: r.stand, waarom: r.waarom, soortReden: r.oordeel && r.oordeel.soortReden, reeks: r.reeks });
test('in het plan is een rij van een geweigerde job precies wat hij zonder replay was', () => {
  for (const [naam, [x]] of Object.entries(VARIANTEN)) {
    const map = fixtureMap(jobTekst(STAP.concat(x.stap || []), x));
    try {
      const met = lokaal.plan(Object.assign({ map }, ALLES)).filter(r => r.gat.job === 'j').map(kern);
      const zonder = lokaal.plan(Object.assign({ map, replay: false }, ALLES)).filter(r => r.gat.job === 'j').map(kern);
      assert.ok(met.length, naam);
      assert.deepEqual(met, zonder, naam);
      assert.ok(met.every(r => r.reeks === undefined && r.stand !== 'draait'), naam);
    } finally { fs.rmSync(map, { recursive: true, force: true }); }
  }
});

test('een herspeelbare job draait in het plan als reeks, en alleen met --alle', () => {
  const tekst = jobTekst(STAP.concat(['      - run: node scripts/check.js --tweede']), { aanleiding: 'pull_request' });
  const map = fixtureMap(tekst);
  try {
    const zonder = lokaal.plan(Object.assign({ map }, ALLES, { replay: false })).filter(r => r.gat.job === 'j');
    assert.deepEqual(zonder.map(r => [r.stand, r.oordeel.soortReden]), [['niet-lokaal', 'checkout'], ['niet-lokaal', 'checkout']]);
    const gewoon = lokaal.plan(Object.assign({ map }, ALLES, { alle: false })).filter(r => r.gat.job === 'j');
    assert.deepEqual(gewoon.map(r => [r.stand, r.reeks]), [['niet-lokaal', undefined], ['niet-lokaal', undefined]], 'de gewone ronde herspeelt niets');
    const rijen = lokaal.plan(Object.assign({ map }, ALLES)).filter(r => r.gat.job === 'j');
    assert.deepEqual(rijen.map(r => [r.stand, r.reeks]), [['draait', 'f.yml#j'], ['draait', 'f.yml#j']]);
    assert.deepEqual(rijen[0].replay, { reeks: 'f.yml#j', kandidaat: ['inputs.candidate'], standaard: [] },
      'de kandidaat staat bij de rij, en geen invoer met zijn standaardwaarde');
    assert.equal(Object.keys(rijen[0]).includes('replayModel'), false, 'het model reist niet mee in de uitvoer');
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* NEEDS EN DE VOORWAARDE VAN DE JOB ZEGGEN WANNEER, NIET WAT. Een job die op
   de voorpoort wacht en alleen bij een bepaalde uitvoer ervan draait, is
   herspeelbaar zolang geen stap die uitvoer leest; de replay speelt het geval
   dat hij draait. */
test('needs en de voorwaarde van de job zijn een voorwaarde en geen invoer', () => {
  const voor = 'a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo a';
  const als = ["    if: needs.a.outputs.mode == 'full' || needs.a.result == 'success'"];
  for (const wacht of ['    needs: a', '    needs: [a]']) {
    const tekst = jobTekst(STAP, { voor, job: [wacht].concat(als), aanleiding: 'pull_request' });
    const m = model(tekst);
    assert.equal(m.ja, true, wacht + ': ' + m.waarom);
    const map = fixtureMap(tekst);
    try {
      const rijen = lokaal.plan(Object.assign({ map }, ALLES)).filter(r => r.gat.job === 'j');
      assert.deepEqual(rijen.map(r => [r.stand, r.reeks]), [['draait', 'f.yml#j']], wacht);
    } finally { fs.rmSync(map, { recursive: true, force: true }); }
  }
  assert.equal(model(jobTekst(STAP, { voor, job: ['    needs: [a, j]'] })).ja, false, 'een job wacht niet op zichzelf');
});

/* EEN JOB DRAAIT IN ZIJN GEHEEL OF NIET. Ontbreekt een voorziening van de job
   (hier cargo, voor de Rust-stap), dan draait geen rij in de replay;
   een rij die ook los kan, draait dan los zoals zonder replay. */
test('een ontbrekende voorziening van de job haalt een rij die los kan niet uit de ronde', () => {
  const tekst = ['on:', '  pull_request:', 'jobs:', '  j:', '    runs-on: ubuntu-24.04', '    steps:', '      - uses: ' + CHECKOUT,
    '        with:', '          ref: ${{ github.sha }}', '          fetch-depth: 0', '          persist-credentials: false',
    '      - run: cargo build --release --locked', '      - run: node scripts/check.js',
    '      - env:', '          KOP: ${{ github.sha }}', '        run: node scripts/check.js --kop'].join('\n');
  const map = fixtureMap(tekst);
  try {
    assert.deepEqual(model(tekst).voorzieningen, [W.rustVan('')]);
    const met = lokaal.plan(Object.assign({ map }, ALLES)).filter(r => r.gat.job === 'j');
    assert.deepEqual(met.map(r => [r.stand, r.reeks, r.replay.kandidaat]), [['draait', 'f.yml#j', ['github.sha']], ['draait', 'f.yml#j', ['github.sha']]]);
    const zonder = lokaal.plan(Object.assign({ map }, ALLES, { voorziening: n => n === W.rustVan('') ? { er: false, hoe: 'geen cargo' } : { er: true } }))
      .filter(r => r.gat.job === 'j');
    assert.deepEqual(zonder.map(r => [r.stand, r.reeks]), [['draait', undefined], ['voorziening', 'f.yml#j']]);
    assert.match(zonder[1].waarom, /de herspeelde job f\.yml#j: geen cargo/);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* EEN INVOER MET ZIJN STANDAARDWAARDE (stap 16), en alleen waar de start met
   de hand de enige manier is waarop de job draait. De job hieronder is
   ronde.yml#performance-debt in het klein: de kandidaat via ||, de profielmap
   via && en format(), en een checkout van env.K. Elke variant wijkt op een
   punt af, en dat punt weigert hem. */
function invoerTekst(o) {
  const x = o || {};
  return ['on:', ...(x.ook || []), '  workflow_dispatch:', '    inputs:',
    '      profile:', '        type: boolean', '        default: false',
    '      naam:', '        type: string', "        default: 'x'",
    '      aantal:', '        type: number', '        default: 3',
    '      leeg:', '        type: string',
    '      ci_run:', '        type: string', "        default: ''",
    'jobs:', '  j:', '    runs-on: ubuntu-latest', ...(x.als ? ['    if: ' + x.als] : []), '    env:',
    '      K: ${{ inputs.candidate || github.sha }}',
    "      P: ${{ inputs.profile && format('{0}/p', github.workspace) || '' }}", ...(x.env || []),
    '    steps:', '      - uses: ' + CHECKOUT, ...(x.checkoutEnv || []), '        with:', '          ref: ' + (x.ref || '${{ env.K }}'),
    '          persist-credentials: false', ...(x.stappen || ['      - run: node scripts/check.js'])].join('\n');
}
/* De toetsen van het mechanisme spelen de standaardwaarde (opties.standaard);
   de lokale keten doet dat niet zonder besluit van de eigenaar (verderop). */
const MET_STANDAARD = Object.freeze({ standaard: true });
const invoerModel = o => model(invoerTekst(o), MET_STANDAARD);
test('een invoer speelt zijn standaardwaarde alleen bij een start met de hand', () => {
  const basis = invoerModel();
  assert.equal(basis.ja, true, basis.waarom);
  assert.deepEqual(basis.invoer, { profile: false, naam: 'x' }, 'geen getal, geen invoer zonder standaard, ci_run blijft NOOIT');
  for (const s of basis.stappen) {
    assert.deepEqual(s.kandidaat, ['github.sha', 'inputs.candidate'], 'regel ' + s.regel);
    assert.deepEqual(s.standaard, ['inputs.profile=false'], 'regel ' + s.regel);
  }
  assert.equal(basis.stappen[0].diepte, 1);
  const dispatch = "github.event_name == 'workflow_dispatch'";
  assert.equal(invoerModel({ ook: ['  schedule:', "    - cron: '17 3 * * 0'"], als: dispatch + " && inputs.naam == 'y'" }).ja, true,
    'een andere aanleiding mag, als de voorwaarde van de job de start met de hand eist');
  assert.deepEqual(invoerModel({ ook: ['  schedule:', "    - cron: '17 3 * * 0'"], als: dispatch + " && inputs.naam == 'y'" }).invoer, { profile: false },
    'een invoer die de voorwaarde noemt, krijgt geen standaardwaarde');
  const zonderStandaard = 'ketenwaarde';
  const nee = {
    'ook schedule, zonder voorwaarde': [{ ook: ['  schedule:', "    - cron: '17 3 * * 0'"] }, zonderStandaard],
    'ook schedule, voorwaarde met ||': [{ ook: ['  schedule:', "    - cron: '17 3 * * 0'"], als: dispatch + " || github.event_name == 'schedule'" }, zonderStandaard],
    'de voorwaarde noemt profile': [{ als: dispatch + ' && inputs.profile' }, zonderStandaard],
    'de voorwaarde noemt profile via github.event.inputs': [{ als: dispatch + " && github.event.inputs.profile == 'true'" }, zonderStandaard],
    /* In een aangeroepen werkstroom is event_name die van de aanroeper, en de
       invoer ook: de voorwaarde bewijst daar niets. */
    'ook workflow_call, ook met de voorwaarde': [{ ook: ['  workflow_call:'], als: dispatch }, zonderStandaard],
    'een getal': [{ env: ['      A: ${{ inputs.aantal }}'] }, zonderStandaard],
    'geen standaardwaarde': [{ env: ['      A: ${{ inputs.leeg }}'] }, zonderStandaard],
    'een andere run, ook met standaard': [{ env: ["      A: ${{ inputs.ci_run || 'x' }}"] }, zonderStandaard],
    'een geheim naast een invoer': [{ env: ['      A: ${{ inputs.profile || secrets.X }}'] }, 'geheim'],
    'een andere schrijfwijze': [{ env: ['      A: ${{ Inputs.profile }}'] }, zonderStandaard],
    'een vergelijking': [{ env: ['      A: ${{ inputs.profile == true }}'] }, zonderStandaard],
    'een onbekende invoer': [{ env: ['      A: ${{ inputs.weg || github.sha }}'] }, zonderStandaard]
  };
  for (const [naam, [x, soort]] of Object.entries(nee)) {
    const m = invoerModel(x);
    assert.equal(m.ja, false, naam);
    assert.equal(m.soortReden, soort, naam + ': ' + m.waarom);
  }
});

/* env.X LEEST DE ENV VAN DE WERKSTROOM OF DE JOB, en alleen in een stap die X
   niet zelf zet; een ref moet uitgerekend HEAD opleveren. */
test('env.X in een stap is de env van de job, en een ref moet uitgerekend HEAD zijn', () => {
  const ja = {
    'format van de commit': { ref: "${{ format('{0}', github.sha) }}" },
    'env.K in een run-blok': { stappen: ['      - run: echo "${{ env.K }}"'] },
    'env.K in de env van een stap': { stappen: ['      - env:', '          KOP: ${{ env.K }}', '        run: echo "$KOP"'] }
  };
  for (const [naam, x] of Object.entries(ja)) { const m = invoerModel(x); assert.equal(m.ja, true, naam + ': ' + m.waarom); }
  const nee = {
    'de stap zet K zelf': [{ checkoutEnv: ['        env:', '          K: main'] }, 'ketenwaarde'],
    'een naam die niemand zet': [{ ref: '${{ env.WEG }}' }, 'ketenwaarde'],
    'env in de env van de job': [{ env: ['      L: ${{ env.K }}'] }, 'ketenwaarde'],
    'een ref die een tak oplevert': [{ ref: '${{ inputs.naam || github.sha }}' }, 'checkout'],
    'een ref met een staart': [{ ref: '${{ env.K }}-x' }, 'checkout'],
    'twee expressies': [{ ref: '${{ env.K }}${{ github.sha }}' }, 'checkout']
  };
  for (const [naam, [x, soort]] of Object.entries(nee)) {
    const m = invoerModel(x);
    assert.equal(m.ja, false, naam);
    assert.equal(m.soortReden, soort, naam + ': ' + m.waarom);
  }
});

/* ------------------------------------------------------------------ spelen */

test('het script is het run-blok uit de YAML, met alleen de herleide atomen ingevuld', async () => {
  const { repo, git, weg } = wegwerpRepo();
  const tekst = jobTekst(['      - name: tekst', '        run: |',
    '          echo "${{ inputs.candidate }}" > k.txt',
    "          echo '${{ github.sha }}' \"$HOME\" ${{github.workspace}} >> k.txt",
    '          # een commentaar met $CANDIDATE_SHA en ${{ inputs.candidate }}',
    '      - uses: ' + UPLOAD, '        with:', '          name: k-${{ github.run_id }}', '          path: k.txt']);
  try {
    const { map, uit } = await speel(tekst, repo);
    const sha = git('rev-parse', 'HEAD');
    const werkruimte = path.join(map, 'werkruimte');
    const yaml = W.ontleed(tekst).jobs.j.steps[1].run;
    const verwacht = yaml.replace(/\$\{\{\s*inputs\.candidate\s*\}\}/g, sha).replace(/\$\{\{\s*github\.sha\s*\}\}/g, sha)
      .replace(/\$\{\{\s*github\.workspace\s*\}\}/g, werkruimte);
    assert.equal(fs.readFileSync(path.join(map, 'stappen', '1.sh'), 'utf8'), verwacht);
    assert.match(verwacht, /"\$HOME"/, 'een shellvariabele blijft staan');
    assert.match(verwacht, /\$CANDIDATE_SHA/);
    assert.deepEqual(uit.stappen.map(s => s.outcome), ['success', 'success', 'success']);
    assert.equal(lees(map, 2, 'k.txt'), sha + '\n' + sha + ' ' + process.env.HOME + ' ' + werkruimte + '\n');
    assert.equal(uit.sha, sha);
  } finally { weg(); }
});

/* DE EVALUATOR IN DE REPLAY. Het run-blok en de env krijgen de uitkomst: de
   kandidaat is HEAD, de profielmap is leeg (profile staat op false), en een
   checkout van env.K is een checkout van HEAD. */
test('de replay rekent de expressies uit: HEAD, de standaardwaarde en de env van de job', async () => {
  const { repo, git, weg } = wegwerpRepo();
  const tekst = invoerTekst({ stappen: ['      - run: |',
    '          printf "%s|%s|%s\\n" "$K" "$P" "${P+gezet}" > v.txt',
    "          echo '${{ inputs.profile }} ${{ env.K }} ${{ inputs.naam || 'y' }} ${{ inputs.profile && 'ja' || 'nee' }}' >> v.txt",
    '          git rev-parse HEAD >> v.txt',
    '      - uses: ' + UPLOAD, '        with:', '          name: v', '          path: v.txt'] });
  try {
    const { map, uit } = await speel(tekst, repo, undefined, MET_STANDAARD);
    const sha = git('rev-parse', 'HEAD');
    assert.deepEqual(uit.stappen.map(s => s.outcome), ['success', 'success', 'success']);
    assert.equal(lees(map, 2, 'v.txt'), sha + '||gezet\nfalse ' + sha + ' x nee\n' + sha + '\n');
  } finally { weg(); }
});

/* DE UITKOMST KOMT UIT EEN EXITCODE. Een stap die niet liep, is `skipped` en
   nooit `success`; een continue-on-error is `failure` met conclusie `success`;
   en toJSON(steps) bevat alleen wat al aan de beurt was. */
test('steps.*.outcome en toJSON(steps) komen uit echte exitcodes', async () => {
  const { repo, weg } = wegwerpRepo();
  const tekst = jobTekst([
    '      - id: goed', '        run: exit 0',
    '      - id: zacht', '        continue-on-error: true', '        run: exit 3',
    '      - id: daarna', '        run: "true"',
    '      - id: hard', '        run: exit 1',
    '      - id: overgeslagen', '        run: echo mag niet > geraakt.txt',
    '      - id: bijfalen', '        if: failure()', '        run: "true"',
    '      - id: geannuleerd', '        if: cancelled()', '        run: "true"',
    '      - id: altijd', '        if: always()', '        env:', '          STEP_OUTCOMES: ${{ toJSON(steps) }}',
    '        run: |', '          printf %s "$STEP_OUTCOMES" > steps.json', '          echo "${{ steps.overgeslagen.outcome }}" > een.txt',
    '      - if: always()', '        uses: ' + UPLOAD, '        with:', '          name: s', '          path: |', '            steps.json', '            een.txt', '            geraakt.txt']);
  try {
    const { map, uit } = await speel(tekst, repo);
    const per = Object.fromEntries(uit.stappen.filter(s => s.id).map(s => [s.id, [s.outcome, s.conclusion]]));
    assert.deepEqual(per, { goed: ['success', 'success'], zacht: ['failure', 'success'], daarna: ['success', 'success'],
      hard: ['failure', 'failure'], overgeslagen: ['skipped', 'skipped'], bijfalen: ['success', 'success'],
      geannuleerd: ['skipped', 'skipped'], altijd: ['success', 'success'] });
    const steps = JSON.parse(lees(map, 9, 'steps.json'));
    assert.deepEqual(Object.keys(steps), ['goed', 'zacht', 'daarna', 'hard', 'overgeslagen', 'bijfalen', 'geannuleerd'], 'de stap zelf staat er nog niet in');
    assert.equal(steps.overgeslagen.outcome, 'skipped', 'niet gedraaid is nooit success');
    assert.equal(steps.zacht.outcome, 'failure');
    assert.equal(steps.zacht.conclusion, 'success');
    assert.equal(steps.versheid, undefined, 'een id dat er niet is, ontbreekt; appbewijs-ci-bewijs maakt daar `missing` van');
    assert.equal(lees(map, 9, 'een.txt'), 'skipped\n');
    assert.equal(fs.existsSync(path.join(map, 'artefacten', '9', 'geraakt.txt')), false, 'de overgeslagen stap liep niet');
    assert.equal(uit.conclusie, 'failure');
  } finally { weg(); }
});

/* DE WERKBOOM IS HEAD, EN NIETS ANDERS. Niet-vastgelegd werk en een genegeerde
   .release uit deze werkboom doen niet mee; na afloop staan de repo, zijn
   werkbomen en zijn refs er precies zo bij als ervoor. */
test('de replay weigert vuile bron en isoleert de schone kandidaat zonder lek naar de repo', async () => {
  const { repo, git, toestand, weg } = wegwerpRepo();
  fs.writeFileSync(path.join(repo, 'a.txt'), 'niet vastgelegd\n');
  fs.writeFileSync(path.join(repo, 'los.txt'), 'ongetrackt\n');
  fs.mkdirSync(path.join(repo, '.release'));
  fs.writeFileSync(path.join(repo, '.release', 'oud.json'), '{"van":"gisteren"}\n');
  const tekst = jobTekst(['      - run: |', '          cat a.txt > uit.txt', '          ls -A >> uit.txt',
    '          git rev-parse HEAD >> uit.txt', '          mkdir -p .release && echo nieuw > .release/vers.json && echo x > nieuw.txt',
    '      - uses: ' + UPLOAD, '        with:', '          name: u', '          path: uit.txt']);
  try {
    await assert.rejects(speel(tekst, repo), /Kandidaat is niet schoon/);
    assert.equal(fs.readFileSync(path.join(repo, 'a.txt'), 'utf8'), 'niet vastgelegd\n');
    git('checkout', '--', 'a.txt'); fs.rmSync(path.join(repo, 'los.txt'));
    const voor = toestand();
    const { map, uit } = await speel(tekst, repo);
    assert.deepEqual(uit.stappen.map(s => s.outcome), ['success', 'success', 'success']);
    const regels = lees(map, 2, 'uit.txt').trim().split('\n');
    assert.equal(regels[0], 'vastgelegd', 'de vastgelegde inhoud, niet het werk in de boom');
    assert.equal(regels.includes('los.txt'), false, 'een ongetrackt bestand doet niet mee');
    assert.equal(regels.includes('.release'), false, 'een oude .release doet niet mee');
    assert.equal(regels[regels.length - 1], git('rev-parse', 'HEAD'));
    assert.equal(toestand(), voor, 'status, werkbomen en refs van de repo zijn onveranderd');
    assert.equal(fs.existsSync(path.join(repo, 'nieuw.txt')), false);
    assert.deepEqual(fs.readdirSync(path.join(repo, '.release')), ['oud.json']);
    assert.equal(fs.existsSync(path.join(map, 'werkruimte')), false, 'de wegwerpwerkboom is weg');
  } finally { weg(); }
});

/* ONDIEP ZOALS IN DE KETEN. Zonder fetch-depth haalt actions/checkout een
   commit op, zonder tags, en met een getal zoveel. Een werkboom van deze repo
   geeft de hele geschiedenis: een script dat die leest, slaagt dan hier en zakt
   in de keten. Alleen fetch-depth 0 is hier een werkboom, met alles erbij. */
test('een checkout zonder fetch-depth 0 is ondiep, zoals in de keten', async () => {
  const { repo, git, toestand, weg } = wegwerpRepo();
  fs.writeFileSync(path.join(repo, 'a.txt'), 'tweede\n'); git('commit', '-qam', 'tweede'); git('tag', 'v1');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'derde\n'); git('commit', '-qam', 'derde');
  const stappen = ['      - run: |', '          git rev-list --count HEAD > g.txt', '          git rev-parse --is-shallow-repository >> g.txt',
    '          git tag -l | wc -l | tr -d " " >> g.txt', '          git remote | wc -l | tr -d " " >> g.txt',
    '          if test -d .git; then echo map; else echo bestand; fi >> g.txt', '          git rev-parse HEAD >> g.txt', '          cat a.txt >> g.txt',
    '      - uses: ' + UPLOAD, '        with:', '          name: g', '          path: g.txt'];
  try {
    const voor = toestand();
    const sha = git('rev-parse', 'HEAD');
    for (const [diepte, verwacht] of [[null, ['1', 'true', '0', '0', 'map']], ['1', ['1', 'true', '0', '0', 'map']],
      ['2', ['2', 'true', '0', '0', 'map']], ['0', ['3', 'false', '1', '0', 'bestand']]]) {
      const { m, map, uit } = await speel(jobTekst(stappen, { diepte }), repo);
      assert.equal(m.stappen[0].diepte, diepte === null ? 1 : Number(diepte), 'diepte ' + diepte);
      assert.deepEqual(uit.stappen.map(s => s.outcome), ['success', 'success', 'success'], 'diepte ' + diepte);
      const regels = lees(map, 2, 'g.txt').trim().split('\n');
      assert.deepEqual(regels, verwacht.concat([sha, 'derde']), 'diepte ' + diepte);
      assert.equal(fs.existsSync(path.join(map, 'werkruimte')), false, 'de werkruimte is weg (diepte ' + diepte + ')');
    }
    assert.equal(toestand(), voor, 'status, werkbomen en refs van de repo zijn onveranderd');
  } finally { weg(); }
});

test('een kind krijgt nooit CI, GITHUB_* of RUNNER_*, ook niet uit de shell', async () => {
  const { repo, git, weg } = wegwerpRepo();
  const shell = { CI: 'true', GITHUB_ACTIONS: 'true', GITHUB_SHA: 'f'.repeat(40), GITHUB_STEP_SUMMARY: '/tmp/x', RUNNER_TEMP: '/tmp', RUNNER_SHA: 'f'.repeat(40) };
  const was = Object.fromEntries(Object.keys(shell).map(n => [n, process.env[n]]));
  Object.assign(process.env, shell);
  const tekst = jobTekst(['      - env:', '          EIGEN: ja', '        run: env > env.txt',
    '      - uses: ' + UPLOAD, '        with:', '          name: e', '          path: env.txt']);
  try {
    const { map } = await speel(tekst, repo);
    const env = Object.fromEntries(lees(map, 2, 'env.txt').trim().split('\n').map(r => [r.split('=')[0], r.slice(r.indexOf('=') + 1)]));
    for (const n of Object.keys(env)) assert.doesNotMatch(n, /^(?:CI|GITHUB_.*|RUNNER_.*)$/, n);
    assert.equal(env.CANDIDATE_SHA, git('rev-parse', 'HEAD'), 'de kandidaat is HEAD');
    assert.equal(env.EIGEN, 'ja');
  } finally {
    for (const [n, v] of Object.entries(was)) if (v === undefined) delete process.env[n]; else process.env[n] = v;
    weg();
  }
});

test('de shell en de werkmap van de job gelden, en een tijdslimiet annuleert de rest', async () => {
  const { repo, weg } = wegwerpRepo();
  const tekst = jobTekst(['      - id: standaard', '        run: false | true',
    '      - id: bash', '        shell: bash', '        run: false | true',
    '      - id: werkmap', '        if: always()', '        working-directory: sub', '        run: test -f b.txt && pwd > ../pwd.txt',
    '      - id: node', '        if: always()', '        uses: ' + SETUP_NODE, '        with:', "          node-version-file: '.nvmrc'",
    '      - id: slaap', '        if: always()', '        run: sleep 30',
    '      - id: daarna', '        if: always()', '        run: "true"'], { job: ['    timeout-minutes: 0.05'] });
  try {
    const { map, uit } = await speel(tekst, repo);
    const per = Object.fromEntries(uit.stappen.filter(s => s.id).map(s => [s.id, s.outcome]));
    assert.deepEqual(per, { standaard: 'success', bash: 'failure', werkmap: 'success', node: 'success', slaap: 'cancelled', daarna: 'cancelled' });
    assert.ok(uit.stappen.find(s => s.id === 'slaap').ms < 20000, 'de limiet van de job breekt de stap af');
    assert.equal(uit.conclusie, 'cancelled');
  } finally { weg(); }
});

/* WAT EEN STAP ACHTERLAAT. In de keten loopt een achtergrondproces van een
   stap door tot het eind van de job, en dan ruimt de runner het op; een stap
   die zijn tijdslimiet haalt, gaat met alles wat hij startte. spawnSync doodde
   alleen de shell: een server die de stap startte, bleef als wees op zijn poort
   staan, en een volgende proef op die poort beproefde die wees in plaats van
   HEAD. */
/* Levend is: er en geen zombie. Een gedood proces dat pid 1 nog niet
   opruimde, telt kill -0 als levend, en dat is het niet. */
const leeft = pid => {
  let st = '';
  try { st = execFileSync('ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8' }).trim(); } catch (e) { return false; }
  return st !== '' && !st.startsWith('Z');
};
const pidUit = pad => { try { return Number(fs.readFileSync(pad, 'utf8').trim()) || 0; } catch (e) { return 0; } };

test('een stap neemt bij zijn tijdslimiet zijn hele procesgroep mee, en na de job leeft er niets meer van', async () => {
  const { repo, weg } = wegwerpRepo();
  const pids = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-replaypids-'));
  const achter = path.join(pids, 'achter.pid'), wees = path.join(pids, 'wees.pid');
  const tekst = jobTekst(['      - id: achter', '        run: sleep 120 > /dev/null 2>&1 & echo $! > ' + achter,
    '      - id: leeft', '        run: ps -o stat= -p "$(cat ' + achter + ')" | grep -qv "^ *Z"',
    '      - id: wees', '        timeout-minutes: 0.05', '        run: |', '          sleep 120 > /dev/null 2>&1 &', '          echo $! > ' + wees, '          sleep 60',
    '      - id: weg', '        if: always()', '        run: |', '          sleep 1', '          s=$(ps -o stat= -p "$(cat ' + wees + ')" || true)', '          case "$s" in ""|Z*) ;; *) exit 1;; esac']);
  try {
    const { uit } = await speel(tekst, repo);
    const per = Object.fromEntries(uit.stappen.filter(s => s.id).map(s => [s.id, s.outcome]));
    assert.deepEqual(per, { achter: 'success', leeft: 'success', wees: 'failure', weg: 'success' },
      'een achtergrondproces leeft tot het eind van de job; bij de tijdslimiet gaat de hele groep van de stap mee');
    assert.match(uit.stappen.find(s => s.id === 'wees').melding, /tijdslimiet van de stap/);
    assert.ok(pidUit(achter) && !leeft(pidUit(achter)), 'na de job leeft het achtergrondproces niet meer, zoals na de runner');
    assert.ok(pidUit(wees) && !leeft(pidUit(wees)));
  } finally {
    for (const p of [pidUit(achter), pidUit(wees)]) if (p && leeft(p)) process.kill(p, 'SIGKILL');
    fs.rmSync(pids, { recursive: true, force: true });
    weg();
  }
});

/* De compatibiliteitsingang erft de lease van zijn fixtureouder. Na SIGKILL
   stopt zijn wachter alleen de bekende groep; de eigen fixturelease blijft
   voor inspectie staan en raakt het echte hostslot nooit. */
test('procesgroep.js doodt de groep van de stap als zijn ouder verdwijnt', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-procesgroep-'));
  const stapPid = path.join(map, 'stap.pid'), pgPid = path.join(map, 'pg.pid');
  const pg = path.join(__dirname, '..', 'scripts', 'lib', 'procesgroep.js');
  const tussen = require('node:child_process').spawn(process.execPath, ['-e',
    'const s=require(' + JSON.stringify(require.resolve('../scripts/lib/voorbereidingsslot')) + ');s.metHost(' + JSON.stringify(map) + ',async()=>{' +
    'const c = require("child_process").spawn(process.execPath, ' + JSON.stringify([pg, '60000', path.join(map, 'groepen'), path.join(map, 'uitslag'), map,
      'bash', '-c', 'echo $$ > ' + stapPid + '; exec sleep 120']) + ', { stdio: ["pipe", "ignore", "ignore"] });' +
    'c.stdin.end(' + JSON.stringify(JSON.stringify({ PATH: process.env.PATH })) + ');' +
    'require("fs").writeFileSync(' + JSON.stringify(pgPid) + ', String(c.pid)); await new Promise(()=>{});' +
    '},{hostslot:' + JSON.stringify(path.join(map, 'host.lock')) + '}).catch(()=>{process.exitCode=1;});setInterval(()=>{},1000);'], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 100 && !(pidUit(stapPid) && pidUit(pgPid)); i++) execFileSync('sleep', ['0.05']);
    const stap = pidUit(stapPid);
    assert.ok(stap && leeft(stap), 'de stap draait');
    process.kill(tussen.pid, 'SIGKILL');
    for (let i = 0; i < 40 && leeft(stap); i++) execFileSync('sleep', ['0.05']);
    assert.equal(leeft(stap), false, 'zonder ouder leeft de groep van de stap niet meer');
  } finally {
    for (const p of [pidUit(stapPid), pidUit(pgPid), tussen.pid]) if (p && leeft(p)) try { process.kill(p, 'SIGKILL'); } catch (e) { /* al weg */ }
    fs.rmSync(map, { recursive: true, force: true });
  }
});

/* EEN ONDERBROKEN REPLAY. Bij Ctrl-C of SIGTERM loopt de finally van speel()
   niet: de werkboom blijft in de repo geregistreerd, met een volle checkout
   eronder, en wat de job op de achtergrond startte, draait door. De volgende
   replay ruimt dat op, maar alleen van een replay waarvan de eigenaar niet meer
   leeft, en alleen processen in een groep van die replay met hun werkmap in
   diens map. */
test('de volgende replay weigert een onderbroken replay zonder werkboom of onbekende groep te verwijderen', async () => {
  const { repo, git, weg } = wegwerpRepo();
  const oud = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-replay-'));
  mappen.push(oud);
  const dood = require('node:child_process').spawnSync('true').pid;
  const levend = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-replay-'));
  mappen.push(levend);
  let achter = null;
  try {
    git('worktree', 'add', '-q', '--detach', path.join(oud, 'werkruimte'), 'HEAD');
    git('worktree', 'add', '-q', '--detach', path.join(levend, 'werkruimte'), 'HEAD');
    fs.writeFileSync(path.join(oud, 'eigenaar.json'), JSON.stringify({ replay: true, pid: dood }));
    fs.writeFileSync(path.join(levend, 'eigenaar.json'), JSON.stringify({ replay: true, pid: process.pid }));
    achter = require('node:child_process').spawn('sleep', ['120'], { cwd: path.join(oud, 'werkruimte'), detached: true, stdio: 'ignore' });
    achter.unref();
    fs.writeFileSync(path.join(oud, 'groepen'), achter.pid + '\n');
    await assert.rejects(speel(jobTekst(['      - run: "true"']), repo), /eerdere replaywerkboom vereist inspectie/);
    const bomen = git('worktree', 'list', '--porcelain');
    assert.match(bomen, new RegExp(path.basename(oud)));
    assert.equal(fs.existsSync(path.join(oud, 'werkruimte')), true);
    assert.match(bomen, new RegExp(path.basename(levend)));
    assert.equal(leeft(achter.pid), true, 'geen ongetekende numerieke groepskill');
  } finally {
    if (achter && leeft(achter.pid)) process.kill(achter.pid, 'SIGKILL');
    try { git('worktree', 'remove', '--force', path.join(levend, 'werkruimte')); } catch (e) {}
    weg();
  }
});

test('een andere nodeversie dan de keten zet, laat de job zakken en de rest overslaan', async () => {
  const { repo, weg } = wegwerpRepo();
  const tekst = jobTekst(['      - uses: ' + SETUP_NODE, '        with:', "          node-version: '1.2.3'", '      - id: na', '        run: "true"']);
  try {
    const { map, uit } = await speel(tekst, repo);
    assert.deepEqual(uit.stappen.map(s => s.outcome), ['success', 'failure', 'skipped']);
    assert.match(uit.stappen[1].melding, /de keten zet 1\.2\.3/);
  } finally { weg(); }
});

/* EN DE NPM NAAST DIE NODE (tegenkeuring ronde 9). setup-node zet een node met
   de npm uit zijn uitgave. node:<versie> peilt dat voor een losse rij
   (scripts/ci-lokaal.js, npmAnders), maar de setup-node van een replay keek
   alleen naar `node --version`: met de goede node en een npm van een andere
   installatie op het PATH van de stappen speelde de replay `npm ci` en `npm
   run` op die npm, en meldde groen. */
test('setup-node in een replay vraagt ook de npm die bij die node hoort, op het PATH van de stappen', async () => {
  const { repo, weg } = wegwerpRepo();
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-replaynpm-'));
  const eigen = JSON.parse(fs.readFileSync(path.join(path.dirname(path.dirname(fs.realpathSync(process.execPath))),
    'lib', 'node_modules', 'npm', 'package.json'), 'utf8')).version;
  fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  const omgeving = env => lokaal.kindOmgeving({ omgeving: Object.assign({ PATH: bin + path.delimiter + process.env.PATH }, env) });
  const tekst = jobTekst(['      - uses: ' + SETUP_NODE, '        with:', "          node-version-file: '.nvmrc'", '      - id: na', '        run: npm --version']);
  try {
    fs.writeFileSync(path.join(bin, 'npm'), '#!/bin/sh\necho 10.9.9\n', { mode: 0o755 });
    let { uit } = await speel(tekst, repo, { omgeving });
    assert.deepEqual(uit.stappen.map(s => s.outcome), ['success', 'failure', 'skipped'], 'een andere npm naast de goede node');
    assert.match(uit.stappen[1].melding, /npm 10\.9\.9/);
    assert.ok(uit.stappen[1].melding.includes(eigen), uit.stappen[1].melding);
    fs.writeFileSync(path.join(bin, 'npm'), '#!/bin/sh\necho ' + eigen + '\n', { mode: 0o755 });
    ({ uit } = await speel(tekst, repo, { omgeving }));
    assert.deepEqual(uit.stappen.map(s => s.outcome), ['success', 'success', 'success'], 'de npm van die node');
  } finally {
    fs.rmSync(bin, { recursive: true, force: true });
    weg();
  }
});

test('upload-artifact laat een verborgen pad weg tenzij include-hidden-files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-upload-'));
  try {
    for (const rel of ['.release/a/x.json', '.release/a/.y', 'b/c.txt', 'b/d.log', 'e.txt'])
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }), fs.writeFileSync(path.join(dir, rel), rel);
    assert.deepEqual(JR.uploadBestanden(dir, '.release/a/\nb/*.txt\ne.txt\nweg.txt', false), ['b/c.txt', 'e.txt']);
    assert.deepEqual(JR.uploadBestanden(dir, '.release/a/\nb/*.txt', true), ['.release/a/.y', '.release/a/x.json', 'b/c.txt']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* ------------------------------------------------------------- de ronde */

/* voerUit SPEELT EEN JOB EEN KEER en leest per rij de uitkomst van zijn stap.
   Wat niet liep, is NIET GEDRAAID en telt niet als gemeten; een stap zonder
   poort die zakt (de checkout, npm ci), laat de ronde zakken. */
/* if-no-files-found: error. ronde.yml#appbewijs en #staging uploaden zo hun
   bewijs: vindt de action niets, dan zakt de stap, en daarmee de job. Een
   replay die dan `success` zegt, laat een job slagen die in de keten zakt. */
test('upload-artifact zonder bestanden zakt alleen met if-no-files-found: error', async () => {
  const { repo, weg } = wegwerpRepo();
  const upload = wat => ['      - id: ' + (wat || 'standaard'), '        if: always()', '        uses: ' + UPLOAD, '        with:',
    '          name: ' + (wat || 'standaard'), '          path: .release/bestaat-niet.json', ...(wat ? ['          if-no-files-found: ' + wat] : [])];
  try {
    const { uit } = await speel(jobTekst([...upload('error'), ...upload('warn'), ...upload('ignore'), ...upload()]), repo);
    const per = Object.fromEntries(uit.stappen.filter(s => s.id).map(s => [s.id, s.outcome]));
    assert.deepEqual(per, { error: 'failure', warn: 'success', ignore: 'success', standaard: 'success' });
    assert.match(uit.stappen.find(s => s.id === 'error').melding, /geen bestand gevonden/);
    assert.equal(uit.conclusie, 'failure', 'de job zakt, zoals in de keten');
  } finally { weg(); }
});

test('voerUit: een replay per job, en een rij is staat, gezakt of niet gedraaid', async () => {
  const tekst = jobTekst(['      - run: npm ci', '      - run: node scripts/check.js', '      - run: node scripts/check.js --twee',
    '      - run: node scripts/check.js --drie']);
  const map = fixtureMap(tekst);
  const f = wegwerpRepo();
  const basis = { wortel: f.repo, hostslot: path.join(map, 'host.lock'), bronpoort: async root => ({ kandidaat: require('../scripts/lib/pr-voorbereiding').kandidaat(root) }) };
  try {
    const rijen = lokaal.plan(Object.assign({ map }, ALLES)).filter(r => r.gat.job === 'j');
    assert.deepEqual(rijen.map(r => r.stand), ['draait', 'draait', 'draait']);
    const regels = W.ontleed(tekst).jobs.j.steps.map(s => s.__regel);
    const speeld = [];
    const uitkomst = (...uit) => m => {
      speeld.push(m.reeks);
      return { reeks: m.reeks, map: '/nergens', stappen: ['success', ...uit].map((o, i) => [o, i]).filter(([o]) => o)
        .map(([o, i]) => ({ regel: regels[i], outcome: o, ms: 5, soort: 'run' })) };
    };
    const ronde = async (h, boek) => {
      const kopie = rijen.map(r => Object.defineProperty(Object.assign({}, r), 'replayModel', { value: r.replayModel }));
      return { kopie, ...await lokaal.voerUit(kopie, { ...basis, herspeel: h, log: () => {}, boek, draai: () => { throw new Error('nooit los'); } }) };
    };
    const boek = { poorten: {} };
    let r = await ronde(uitkomst('success', 'success', 'success', 'failure'), boek);
    assert.deepEqual(speeld, ['f.yml#j'], 'een keer per job');
    assert.deepEqual([r.gedraaid, r.gezakt], [3, 1]);
    assert.deepEqual(Object.values(boek.poorten).map(p => p.uitslag), ['staat', 'staat', 'gezakt']);
    /* Geannuleerd is gezakt (naherstel 1): een job die zijn timeout-minutes
       haalt, is in de keten niet groen, en hier dus ook niet. De rijen zelf
       liepen niet, en heten NIET GEDRAAID. */
    r = await ronde(uitkomst('success', 'success', 'skipped', 'cancelled'), { poorten: {} });
    assert.deepEqual([r.gedraaid, r.gezakt], [1, 1], 'een geannuleerde job telt als gezakt');
    assert.deepEqual(r.kopie.map(x => x.stand), ['draait', 'niet-gedraaid', 'niet-gedraaid'], 'overgeslagen en geannuleerd zijn nooit staat');
    r = await ronde(m => Object.assign(uitkomst('success', 'success', 'success')(m), { conclusie: 'cancelled' }), { poorten: {} });
    assert.deepEqual([r.gedraaid, r.gezakt], [2, 1], 'een replay met de conclusie cancelled telt als gezakt, ook als de stappen het niet zeggen');
    r = await ronde(uitkomst('failure', 'skipped', 'skipped', 'skipped'), { poorten: {} });
    assert.deepEqual([r.gedraaid, r.gezakt], [0, 1], 'npm ci zakt zonder poort, en telt');
    assert.ok(r.kopie.every(x => x.stand === 'niet-gedraaid'));
    r = await ronde(uitkomst('success', 'success', 'success', null), { poorten: {} });
    assert.equal(r.kopie[2].stand, 'niet-gedraaid', 'een stap die ontbreekt, liep niet');
    r = await ronde(() => { throw new Error('kapot'); }, { poorten: {} });
    assert.deepEqual([r.gedraaid, r.gezakt], [0, 1]);
    assert.ok(r.kopie.every(x => x.stand === 'niet-gedraaid'));
  } finally { f.weg(); fs.rmSync(map, { recursive: true, force: true }); }
});

/* DE KETEN-LAAG OP DE TIJDSLIMIET VAN EEN JOB (naherstel 1, tegenkeuring). Een
   herspeelde job die zijn timeout-minutes haalt, gaf in ronde() 'niet
   gedraaid: 18' en ONBEWEZEN, en met --eis-schoon toch exit 0: de laag stond
   dan, terwijl de rijen die de ladder lokaal telt niet liepen. Nu zakt een
   geannuleerde job, en met --eis-schoon zakt ook een ronde waarin een rij uit
   het plan niet liep (hier: een stap die in de uitslag ontbreekt). Dat geldt
   voor de volledige lokale ronde, de maat van lokaal: de vlaggen hier zijn die
   van bewijsladder.js VOLLEDIGE_RONDE, en daar staat --eis-schoon in. */
test('ronde(): een geannuleerde replay zakt, en met --eis-schoon ook een geplande rij die niet liep', async t => {
  const tekst = jobTekst(['      - run: npm ci', '      - run: node scripts/check.js', '      - run: node scripts/check.js --twee']);
  const map = fixtureMap(tekst);
  const f = wegwerpRepo();
  const basis = { wortel: f.repo, hostslot: path.join(map, 'host.lock'), bronpoort: async root => ({ kandidaat: require('../scripts/lib/pr-voorbereiding').kandidaat(root) }) };
  t.mock.method(console, 'log', () => {});
  try {
    const regels = W.ontleed(tekst).jobs.j.steps.map(s => s.__regel);
    const codes = {};
    const geval = {
      geannuleerd: m => ({ reeks: m.reeks, map: '/nergens', conclusie: 'cancelled', stappen: regels.map(regel =>
        ({ regel, outcome: 'cancelled', ms: 0, soort: 'run', melding: 'de tijdslimiet van de job is op' })) }),
      ontbreekt: m => ({ reeks: m.reeks, map: '/nergens', conclusie: 'success', stappen: regels.slice(0, -1).map(regel =>
        ({ regel, outcome: 'success', ms: 1, soort: 'run' })) }),
      goed: m => ({ reeks: m.reeks, map: '/nergens', conclusie: 'success', stappen: regels.map(regel => ({ regel, outcome: 'success', ms: 1, soort: 'run' })) })
    };
    for (const [naam, speel] of Object.entries(geval)) for (const vlaggen of [[], require('../scripts/bewijsladder').VOLLEDIGE_RONDE.slice(1)]) {
      const rijen = lokaal.plan(Object.assign({ map }, ALLES)).filter(r => r.gat.job === 'j');
      assert.deepEqual(rijen.map(r => r.stand), ['draait', 'draait']);
      t.mock.method(JR, 'speel', speel);
      try {
        codes[naam + (vlaggen.length ? ' schoon' : '')] = await lokaal.ronde({ ...basis, argv: [process.execPath, 'scripts/ci-lokaal.js'].concat(vlaggen),
          rijen, extern: [], register: path.join(map, 'nep.cilokaal'), log: () => {}, draai: () => { throw new Error('nooit los'); } });
      } finally { JR.speel.mock.restore(); }
    }
    assert.deepEqual(codes, { geannuleerd: 1, 'geannuleerd schoon': 1, ontbreekt: 0, 'ontbreekt schoon': 1, goed: 0, 'goed schoon': 0 });
  } finally { f.weg(); fs.rmSync(map, { recursive: true, force: true }); }
});

/* ------------------------------------------------------------ de echte jobs */

/* Staging herspeelt dezelfde PostgreSQL-service via het bestaande dienstbeheer.
   Zonder Docker, gezonde dienst en bewezen opruiming geen geslaagde replay.
   appbewijs blijft herspeelbaar; beproeving vraagt de echte runner. */
const ronde = () => W.werkstromen().find(w => w.bestand === 'ronde.yml');
const echt = (j, opties) => JR.herspeelbaar(ronde(), j, W.poorten().filter(g => g.werkstroom === 'ronde.yml' && g.job === j && g.soort === 'toets'), opties);
test('ronde.yml: staging vereist zijn PG-service, appbewijs is herspeelbaar', () => {
  const staging = echt('staging'), app = echt('appbewijs'), beproeving = echt('beproeving');
  assert.equal(staging.ja, true, staging.waarom);
  assert.equal(staging.diensten.length, 1);
  assert.ok(staging.voorzieningen.includes('docker'));
  assert.equal(app.ja, true, app.waarom);
  assert.deepEqual(app.voorzieningen, ['browser']);
  assert.equal(beproeving.ja, false);
  assert.equal(beproeving.soortReden, 'runnerwaarde');
  assert.match(beproeving.waarom, /GITHUB_STEP_SUMMARY/);
  for (const m of [app]) for (const s of m.stappen)
    assert.deepEqual(s.kandidaat, ['github.sha', 'inputs.candidate'], m.reeks + ':' + s.regel + ' meet de kandidaat, en die is hier HEAD');
  /* De ids die scripts/appbewijs-ci-bewijs.js uit STEP_OUTCOMES leest, zijn
     precies de stappen met een id die in ronde.yml voor hem aan de beurt
     komen; hij draait ook na een zakker (always). */
  const bron = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'appbewijs-ci-bewijs.js'), 'utf8');
  const namen = bron.match(/for\(const name of \[([^\]]+)\]\)report\.steps/)[1].split(',').map(n => n.trim().replace(/'/g, ''));
  const i = app.stappen.findIndex(s => s.soort === 'run' && /appbewijs-ci-bewijs\.js/.test(s.run));
  assert.deepEqual(app.stappen.slice(0, i).map(s => s.id).filter(Boolean), namen);
  assert.equal(app.stappen[i].als, 'always');
  assert.ok(app.stappen.slice(0, i).filter(s => s.id).every(s => s.doorgaan), 'elke proef met continue-on-error');
});

/* De herspeelde jobs draaien alleen onder --alle (besluit D4), en dat is de
   volledige lokale ronde: de maat van lokaal (eigenaarsbesluit van 21 december
   2026, bewijsladder.js VOLLEDIGE_RONDE). Lokaal via een replay telt dus; de
   keten-laag van de Slotsuite draait zonder --alle en speelt geen replay, en
   in het strengere getal (gewoneRondePlan) draaien deze rijen niet. */
const BL = () => require('../scripts/bewijsladder');
const gewoneRonde = () => { const LAGEN = require('../scripts/slotsuite').LAGEN; return BL().gewoneRondePlan(LAGEN, BL().referentieprofiel(LAGEN)); };
test('de bewijsladder: lokaal via een replay, met de kandidaat in lokaalNiet', () => {
  const uit = BL().meet();
  const mech = new Map(uit.sporten.flatMap(s => s.mechanismen).map(m => [m.doel, m]));
  const gewoon = gewoneRonde();
  for (const doel of ['scripts/appbewijs-ci-bewijs.js', 'scripts/appwerkt-vers.js', 'scripts/lokale-toetsomgeving.js']) {
    assert.ok(!gewoon.some(r => r.doel === doel && ['draait', 'dubbel'].includes(r.stand)), doel + ': de Slotsuite draait de replay niet (D4)');
    const m = mech.get(doel);
    assert.equal(m.lokaal, true, doel);
    const k = (m.lokaalNiet || []).filter(x => x.soortReden === 'kandidaat');
    assert.equal(k.length, doel === 'scripts/lokale-toetsomgeving.js' ? 2 : 1, doel + ': een keer per job');
    /* Woordelijk de zin van eigenaarsbesluit D4 (herstelronde 5). */
    assert.ok(k.some(x => /^kandidaat = workflowrevisie; de binding is lokaal een tautologie \(github\.sha en inputs\.candidate is in de replay van ronde\.yml#appbewijs HEAD van een wegwerpwerkboom\)$/.test(x.waarom)));
  }
  assert.ok(uit.profiel.aanwezig.includes(W.rustVan('')), 'de pretest-haak eist de gedeelde toolchain');
  assert.equal(W.rustVan(''), W.rustVan('motor'));
  assert.equal(mech.get('scripts/staging-ci-bewijs.js').lokaal, true, 'staging is met dezelfde toolchain en eigen diensten herspeelbaar');
  assert.equal(mech.get('scripts/beproeving-ci-bewijs.js').lokaal, false);
});

/* ci.yml#adversarial (stap 12). De job wacht op de voorpoort en draait alleen
   bij diens uitvoer: een voorwaarde, geen invoer. De poort leest de uitkomst
   van precies de vier proeven ervoor, elk met continue-on-error, en draait
   ook na een zakker. De checkout heeft geen ref en geen fetch-depth: de keten
   checkt een commit uit, en die is daar ook de revisie van de werkstroom. Er
   is dus geen kandidaat die hier een tautologie wordt. */
const ci = () => W.werkstromen().find(w => w.bestand === 'ci.yml');
const poortVan = job => job.steps.findIndex(s => typeof s.run === 'string' && /evidence-gate\.js --mode=adversarial/.test(s.run));
test('ci.yml: adversarial is herspeelbaar, en de poort leest de uitkomst van de vier proeven ervoor', () => {
  const m = JR.herspeelbaar(ci(), 'adversarial', W.poorten().filter(g => g.werkstroom === 'ci.yml' && g.job === 'adversarial' && g.soort === 'toets'));
  assert.equal(m.ja, true, m.waarom);
  assert.deepEqual(m.voorzieningen, []);
  assert.equal(m.timeoutMs, 40 * 60000);
  assert.deepEqual([m.stappen[0].soort, m.stappen[0].diepte], ['checkout', 1]);
  assert.ok(m.stappen.every(s => !s.kandidaat.length), 'geen kandidaat in deze job');
  const i = m.stappen.findIndex(s => s.soort === 'run' && /evidence-gate\.js --mode=adversarial/.test(s.run));
  assert.equal(m.stappen[i].als, 'always');
  const ids = [...m.stappen[i].run.matchAll(/steps\.([\w-]+)\.outcome/g)].map(x => x[1]);
  const proeven = m.stappen.slice(0, i).filter(s => s.id);
  assert.deepEqual(ids, proeven.map(s => s.id));
  assert.equal(ids.length, 4);
  assert.ok(proeven.every(s => s.soort === 'run' && s.doorgaan), 'elke proef met continue-on-error');
});

/* DE POORT OORDEELT IN DE REPLAY OP ECHTE UITKOMSTEN. De job hieronder is
   ci.yml#adversarial met zijn needs, zijn voorwaarde, zijn proef-ids en de
   tekst van zijn poort, en scripts/evidence-gate.js zelf; alleen de proeven
   en npm ci zijn exitcodes. Een zakker is failure, en een proef die niet liep
   (na een zakker zonder continue-on-error) is skipped, en nooit groen. */
test('ci.yml#adversarial: de poort oordeelt in de replay op echte uitkomsten', async () => {
  const job = ci().doc.jobs.adversarial;
  const i = poortVan(job);
  const poort = job.steps[i];
  const proeven = job.steps.slice(0, i).filter(s => s.id);
  const namen = [...poort.run.matchAll(/--([\w-]+)=\$\{\{\s*steps\.[\w-]+\.outcome\s*\}\}/g)].map(x => x[1]);
  assert.equal(namen.length, proeven.length);
  const wacht = Array.isArray(job.needs) ? '[' + job.needs.join(', ') + ']' : job.needs;
  const tekst = codes => ['on:', '  pull_request:', 'jobs:',
    ...[].concat(job.needs).flatMap(n => ['  ' + n + ':', '    runs-on: ubuntu-latest', '    steps:', '      - run: echo ' + n]),
    '  j:', '    runs-on: ubuntu-latest', '    needs: ' + wacht, '    if: ' + job.if, '    steps:',
    '      - uses: ' + CHECKOUT, '        with:', '          persist-credentials: false', '      - run: exit ' + (codes.voor || 0),
    ...proeven.flatMap(s => ['      - id: ' + s.id, '        continue-on-error: ' + s['continue-on-error'], '        run: exit ' + (codes[s.id] || 0)]),
    '      - if: ' + poort.if, '        run: ' + poort.run].join('\n');
  const { repo, git, weg } = wegwerpRepo();
  fs.mkdirSync(path.join(repo, 'scripts'));
  fs.copyFileSync(path.join(__dirname, '..', 'scripts', 'evidence-gate.js'), path.join(repo, 'scripts', 'evidence-gate.js'));
  git('add', '.'); git('commit', '-q', '-m', 'poort');
  const log = uit => { const s = uit.stappen[uit.stappen.length - 1]; return s.log ? fs.readFileSync(s.log, 'utf8') : ''; };
  try {
    let { uit } = await speel(tekst({}), repo);
    assert.deepEqual(uit.stappen.map(s => s.outcome), Array(uit.stappen.length).fill('success'));
    assert.match(log(uit), /adversarial bewijs: aanval, rollen en horizontale isolatie zijn groen/);
    assert.equal(uit.conclusie, 'success');
    ({ uit } = await speel(tekst({ [proeven[1].id]: 1 }), repo));
    assert.deepEqual(uit.stappen.slice(2).map(s => [s.outcome, s.conclusion]),
      [['success', 'success'], ['failure', 'success'], ['success', 'success'], ['success', 'success'], ['failure', 'failure']]);
    assert.match(log(uit), new RegExp('niet volledig groen: ' + namen[1] + '=failure\n'));
    ({ uit } = await speel(tekst({ voor: 1 }), repo));
    assert.deepEqual(uit.stappen.slice(1).map(s => s.outcome), ['failure', 'skipped', 'skipped', 'skipped', 'skipped', 'failure']);
    assert.match(log(uit), new RegExp('niet volledig groen: ' + namen.map(n => n + '=skipped').join(', ') + '\n'), 'niet gedraaid is nooit groen');
    assert.equal(uit.conclusie, 'failure');
  } finally { weg(); }
});

/* IN HET PLAN EN IN DE BEWIJSLADDER. Met --alle draait elke rij van
   adversarial in de replay, en ladder, rolronde en gluurronde nergens nog eens
   los; zonder --alle is alles zoals het was. In de volledige lokale ronde (de
   maat; de keten-laag van de Slotsuite draait zonder --alle en speelt hem
   niet) is evidence-gate lokaal, maar deels: in lokaalNiet staan precies zijn rijen in de andere jobs (de split-,
   de modus- en de mergepoort, die needs.* van andere jobs lezen), en geen
   regel `kandidaat`. */
test('de bewijsladder: evidence-gate deels lokaal via adversarial, met de rijen van de andere jobs in lokaalNiet', () => {
  const opties = { alle: true, gedekt: new Set(), register: false, voorziening: () => ({ er: true }) };
  const doelen = ['scripts/ladder.js', 'scripts/rolronde.js', 'scripts/gluurronde.js'];
  const rijen = lokaal.plan(opties);
  const adv = rijen.filter(r => r.gat.werkstroom === 'ci.yml' && r.gat.job === 'adversarial');
  assert.deepEqual([...new Set(adv.map(r => r.stand + ' ' + r.reeks))], ['draait ci.yml#adversarial']);
  assert.deepEqual(adv.map(r => r.doel), doelen.concat(['scripts/gluurronde.js', 'scripts/evidence-gate.js']));
  assert.deepEqual(rijen.filter(r => doelen.includes(r.doel) && !r.reeks), [], 'nergens nog eens los');
  const gewoon = lokaal.plan(Object.assign({}, opties, { alle: false })).filter(r => r.gat.werkstroom === 'ci.yml' && r.gat.job === 'adversarial');
  assert.deepEqual(gewoon.map(r => [r.doel, r.stand, r.reeks]), adv.map((r, i) => [r.doel, i < 4 ? 'draait' : 'niet-lokaal', undefined]));

  assert.ok(!gewoneRonde().some(r => r.doel === 'scripts/evidence-gate.js' && ['draait', 'dubbel'].includes(r.stand)), 'de Slotsuite draait de replay niet (D4)');
  const uit = BL().meet();
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/evidence-gate.js');
  assert.equal(m.lokaal, true);
  const elders = W.poorten().filter(g => g.doel === 'scripts/evidence-gate.js' && g.soort === 'toets' && g.job !== 'adversarial')
    .map(g => g.werkstroom + ':' + g.regel).sort();
  assert.equal(elders.length, 3);
  assert.deepEqual(m.lokaalNiet.map(x => x.rij).sort(), elders);
  assert.ok(m.lokaalNiet.every(x => x.soortReden === 'ketenwaarde'), JSON.stringify(m.lokaalNiet.map(x => x.soortReden)));
});

/* ronde.yml#performance-debt (stap 16). De env van de job komt uit de YAML en
   niet uit deze toets: elke naam die de job zet, heeft in de replay de waarde
   uit ronde.yml, en de drie expressies hun uitkomst met HEAD en de
   standaardwaarde van profile. Komt er een expressie bij, dan zakt dit. Dat
   is het mechanisme, met de standaardwaarde; zonder besluit speelt de lokale
   keten de job niet (de laatste toets hieronder). */
test('ronde.yml#performance-debt weigert lokale replay zonder het bewijs van de voorbereidingsjob', () => {
  const m = echt('performance-debt', MET_STANDAARD);
  assert.equal(m.ja, false);
  assert.match(m.waarom, /needs|andere job|waarde van de runner/);
  assert.match(JSON.stringify(ronde().doc.jobs['performance-debt'].env), /needs\.voorbereiding\.outputs\.rapport_hash/);
});

/* Ook alleen de identiteitsshell mag de workflowrevisie niet vervangen door
   kandidaat-HEAD. Die verschillende herkomst blijft een echte ketenwaarde. */
test('performance-identiteitsshell weigert een onbekende workflowrevisie', () => {
  const job = ronde().doc.jobs['performance-debt'];
  const identiteit = job.steps.find(s => typeof s.run === 'string' && /WORKFLOW-IDENTITY\.json/.test(s.run));
  assert.ok(identiteit);
  const tekst = jobTekst(['      - run: |', ...identiteit.run.split('\n').map(l => '          ' + l)], {
    env: Object.entries(job.env).filter(([,v]) => !String(v).includes('needs.'))
      .map(([k,v]) => '      ' + k + ': ' + JSON.stringify(String(v)))
  });
  const m = model(tekst, MET_STANDAARD);
  assert.equal(m.ja, false);
  assert.match(m.waarom, /workflow_sha|waarde van de run/);
});

/* IN HET PLAN EN IN DE BEWIJSLADDER (herstelronde 4). D4 staat de replay
   alleen inputs.candidate en github.sha toe. ronde.yml#performance-debt leest
   ook inputs.profile, en die speelt de replay alleen met zijn standaardwaarde:
   een verbreding van D4 die de eigenaar nog niet besliste. Tot dan blijft de
   job wat hij zonder replay was (elke rij het gat `checkout`, ook met --alle),
   blijft scripts/performance-debt.js keten, en staat de storm van
   scripts/beproeving.js in die job als dat gat bij het mechanisme. Van
   herstelronde 5 tot de afgeleide beproevingslaag stond hij in `andereVorm`:
   geen rij van de keten draaide scripts/beproeving.js hier in zijn vorm. Nu
   draait de Slotsuite de storm van ronde.yml#beproeving in zijn vorm (het
   merk, scripts/slotsuite.js beproevingVanKeten), telt het doel lokaal, en
   staat deze rij in lokaalNiet: de storm van performance-debt draait hier
   niet. */
test('een standaardwaarde speelt de replay pas als de eigenaar D4 verbreedt: performance-debt blijft keten', () => {
  assert.equal(JR.STANDAARD_MAG, false, 'het besluit is open');
  const klein = model(invoerTekst());
  assert.equal(klein.ja, false);
  assert.equal(klein.soortReden, 'ketenwaarde');
  assert.match(klein.waarom, /leest inputs\.profile met zijn standaardwaarde .*D4 staat de replay alleen inputs\.candidate en github\.sha toe/);
  assert.equal(model(invoerTekst(), MET_STANDAARD).ja, true, 'met het besluit zoals de toetsen hierboven');
  const zonderProfiel = model(invoerTekst().split('\n').filter(r => !/inputs\.profile/.test(r)).join('\n'));
  assert.equal(zonderProfiel.ja, true, 'de kandidaat alleen valt wel onder D4: ' + zonderProfiel.waarom);
  const pdModel = echt('performance-debt');
  assert.equal(pdModel.ja, false);
  assert.equal(pdModel.soortReden, 'runnerwaarde');
  assert.match(pdModel.waarom, /GITHUB_JOB/, 'de producent vereist zijn echte runneridentiteit voordat een standaardwaarde aan bod komt');

  const opties = { alle: true, gedekt: new Set(), register: false, voorziening: () => ({ er: true }) };
  const hier = r => r.gat.werkstroom === 'ronde.yml' && r.gat.job === 'performance-debt';
  const rijen = lokaal.plan(opties).filter(hier).sort((a, b) => a.gat.regel - b.gat.regel);
  const regels = W.poorten().filter(g => g.werkstroom === 'ronde.yml' && g.job === 'performance-debt' && g.soort === 'toets').map(g => g.regel);
  assert.deepEqual(rijen.map(r => r.gat.regel), [...new Set(regels)].sort((a, b) => a - b));
  assert.deepEqual(rijen.map(r => r.doel), ['scripts/performance-debt.js', 'scripts/beproeving.js', 'scripts/performance-debt.js']);
  assert.deepEqual(rijen.map(r => [r.stand, r.oordeel.soortReden, r.reeks, r.replay]), rijen.map(() => ['niet-lokaal', 'checkout', undefined, undefined]),
    'ook met --alle zoals zonder replay');
  assert.deepEqual(lokaal.plan(Object.assign({}, opties, { alle: false })).filter(hier), [], 'de gewone ronde kent ronde.yml niet');

  const uit = require('../scripts/bewijsladder').meet();
  const mech = new Map(uit.sporten.flatMap(s => s.mechanismen).map(m => [m.doel, m]));
  assert.equal(mech.get('scripts/performance-debt.js').lokaal, false, 'keten tot het besluit');
  assert.equal(mech.get('scripts/beproeving.js').lokaal, true, 'de storm van de job beproeving draait hier in de vorm van de keten');
  assert.equal(mech.get('scripts/beproeving.js').andereVorm, undefined);
  const storm = mech.get('scripts/beproeving.js').lokaalNiet.filter(x => x.rij === 'ronde.yml:' + rijen[1].gat.regel);
  assert.deepEqual(storm.map(x => x.soortReden), ['checkout'], 'de storm draait hier niet in de job; geen kandidaat of standaard');
  assert.ok(uit.sporten.flatMap(s => s.mechanismen).flatMap(m => m.lokaalNiet || []).every(x => x.soortReden !== 'standaard'),
    'zonder besluit staat nergens een standaardwaarde in lokaalNiet');
});

const PG_DIENST = ['    services:', '      postgres:', '        image: postgres:16-alpine',
  '        env:', '          POSTGRES_PASSWORD: proef', '        ports: ["5432:5432"]',
  '        options: --health-cmd "pg_isready -U postgres" --health-interval 1s --health-timeout 1s --health-retries 2'];
test('jobreplay leest diensten uit dezelfde YAML en weigert een onbekende inrichting', () => {
  const m = model(jobTekst(['      - run: "true"'], { job: PG_DIENST }));
  assert.equal(m.ja, true, m.waarom);
  assert.deepEqual(m.diensten, W.dienstenVan(ws(jobTekst([], { job: PG_DIENST })).doc.jobs.j).diensten);
  assert.ok(m.voorzieningen.includes('docker'));
  for (const extra of ['        volumes: ["/data:/data"]', '        credentials: geheim']) {
    const nee = model(jobTekst(['      - run: "true"'], { job: [...PG_DIENST, extra] }));
    assert.equal(nee.ja, false); assert.match(nee.waarom, /dienst/);
  }
});
for (const stand of ['goed', 'stapfout', 'startfout', 'startgooit', 'opruimfout']) {
  test('dienstlevenscyclus rond echte replaystappen: ' + stand, async () => {
    const f = wegwerpRepo(), gebeurtenissen = [];
    let ronde;
    const dienstbeheer = {
      async start(diensten, o) {
        gebeurtenissen.push('start'); ronde = o.ronde;
        assert.equal(diensten[0].image, 'postgres:16-alpine');
        if (stand === 'startgooit') throw Error('start onderbroken');
        return { ok: stand !== 'startfout', fout: 'dienst niet gezond' };
      },
      async stop(o) {
        gebeurtenissen.push('stop'); assert.equal(o.ronde, ronde);
        return { ok: stand !== 'opruimfout', fout: 'container bleef staan' };
      }
    };
    try {
      const werk = speel(jobTekst(['      - run: ' + (stand === 'stapfout' ? 'exit 1' : '"true"')], { job: PG_DIENST }), f.repo,
        { dienstbeheer, log: () => { gebeurtenissen.push('stap'); } });
      if (['startfout', 'startgooit', 'opruimfout'].includes(stand))
        await assert.rejects(werk, /dienst niet gezond|start onderbroken|container bleef staan/);
      else assert.equal((await werk).uit.conclusie, stand === 'stapfout' ? 'failure' : 'success');
      assert.equal(gebeurtenissen[0], 'start'); assert.equal(gebeurtenissen.at(-1), 'stop');
      assert.equal(gebeurtenissen.filter(x => x === 'stap').length, stand.startsWith('start') ? 0 : 2);
      assert.equal(f.git('worktree', 'list', '--porcelain').split('worktree ').length, 2, 'de replaywerkboom is verwijderd');
    } finally { f.weg(); }
  });
}

test('een databasevoorziening telt alleen als de YAML-dienst haar eigen adres levert', () => {
  const tekst = jobTekst(['      - run: "true"'], { job: PG_DIENST });
  for (const [url, verwacht] of [['postgresql://p:p@localhost:5432/proef', true],
    ['postgresql://p:p@extern.invalid:5432/proef', false], ['postgresql://p:p@localhost:6432/proef', false]]) {
    const m = JR.herspeelbaar(ws(tekst), 'j', [{ voorzieningen: ['postgres'], env: { DATABASE_URL: url } }]);
    assert.equal(m.ja, verwacht, m.waarom);
    if (verwacht) assert.deepEqual(m.voorzieningen, ['docker']);
    else assert.equal(m.soortReden, 'diensten');
  }
});

test('eigen replaydiensten worden ook gestopt als procesopruiming onzeker eindigt', async t => {
  const f = wegwerpRepo(), slots = require('../scripts/lib/voorbereidingsslot');
  const ruim = slots.ruimGroep;
  let gestart, gestopt = false;
  t.mock.method(slots, 'ruimGroep', async groep => {
    await ruim(groep);
    slots.behoud('gesimuleerde onzekerheid na procesopruiming');
    throw Error('procesopruiming onzeker');
  });
  try {
    await assert.rejects(speel(jobTekst(['      - run: "true"'], { job: PG_DIENST }), f.repo, {
      dienstbeheer: {
        async start(ds, o) { gestart = o.ronde; return { ok: true }; },
        async stop(o) { assert.equal(o.ronde, gestart); gestopt = true; return { ok: true }; }
      }
    }), /hostslot blijft staan: gesimuleerde onzekerheid na procesopruiming/);
    assert.equal(gestopt, true, 'eigen containeropruiming blijft verplicht na een eerdere opruimfout');
    assert.equal(f.git('worktree', 'list', '--porcelain').split('worktree ').length, 3,
      'de werkboom blijft beschikbaar voor inspectie na onzekere procesopruiming');
  } finally { f.weg(); }
});
