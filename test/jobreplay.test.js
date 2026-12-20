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
const model = tekst => JR.herspeelbaar(ws(tekst), 'j', W.poortenVan('f.yml', tekst).filter(g => g.job === 'j'));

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
function speel(tekst, repo, extra) {
  const m = model(tekst);
  assert.equal(m.ja, true, 'de fixture hoort herspeelbaar te zijn: ' + m.waarom);
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-replay-'));
  mappen.push(map);
  return { m, map, uit: JR.speel(m, Object.assign({ wortel: repo, map, voorziening: geenRunner }, extra || {})) };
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
      'github.event_name', 'github.event.pull_request.base.sha', 'github.repository', 'Github.sha', 'inputs.scope'],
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
    assert.deepEqual(rijen[0].replay, { reeks: 'f.yml#j', kandidaat: ['inputs.candidate'] }, 'de kandidaat staat bij de rij');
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
    assert.deepEqual(model(tekst).voorzieningen, ['cargo']);
    const met = lokaal.plan(Object.assign({ map }, ALLES)).filter(r => r.gat.job === 'j');
    assert.deepEqual(met.map(r => [r.stand, r.reeks, r.replay.kandidaat]), [['draait', 'f.yml#j', ['github.sha']], ['draait', 'f.yml#j', ['github.sha']]]);
    const zonder = lokaal.plan(Object.assign({ map }, ALLES, { voorziening: n => n === 'cargo' ? { er: false, hoe: 'geen cargo' } : { er: true } }))
      .filter(r => r.gat.job === 'j');
    assert.deepEqual(zonder.map(r => [r.stand, r.reeks]), [['draait', undefined], ['voorziening', 'f.yml#j']]);
    assert.match(zonder[1].waarom, /de herspeelde job f\.yml#j: geen cargo/);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* ------------------------------------------------------------------ spelen */

test('het script is het run-blok uit de YAML, met alleen de herleide atomen ingevuld', () => {
  const { repo, git, weg } = wegwerpRepo();
  const tekst = jobTekst(['      - name: tekst', '        run: |',
    '          echo "${{ inputs.candidate }}" > k.txt',
    "          echo '${{ github.sha }}' \"$HOME\" ${{github.workspace}} >> k.txt",
    '          # een commentaar met $CANDIDATE_SHA en ${{ inputs.candidate }}',
    '      - uses: ' + UPLOAD, '        with:', '          name: k-${{ github.run_id }}', '          path: k.txt']);
  try {
    const { map, uit } = speel(tekst, repo);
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

/* DE UITKOMST KOMT UIT EEN EXITCODE. Een stap die niet liep, is `skipped` en
   nooit `success`; een continue-on-error is `failure` met conclusie `success`;
   en toJSON(steps) bevat alleen wat al aan de beurt was. */
test('steps.*.outcome en toJSON(steps) komen uit echte exitcodes', () => {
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
    const { map, uit } = speel(tekst, repo);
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
test('de replay draait op HEAD zonder vuil werk en lekt niets naar de repo', () => {
  const { repo, git, toestand, weg } = wegwerpRepo();
  fs.writeFileSync(path.join(repo, 'a.txt'), 'niet vastgelegd\n');
  fs.writeFileSync(path.join(repo, 'los.txt'), 'ongetrackt\n');
  fs.mkdirSync(path.join(repo, '.release'));
  fs.writeFileSync(path.join(repo, '.release', 'oud.json'), '{"van":"gisteren"}\n');
  const tekst = jobTekst(['      - run: |', '          cat a.txt > uit.txt', '          ls -A >> uit.txt',
    '          git rev-parse HEAD >> uit.txt', '          mkdir -p .release && echo nieuw > .release/vers.json && echo x > nieuw.txt',
    '      - uses: ' + UPLOAD, '        with:', '          name: u', '          path: uit.txt']);
  try {
    const voor = toestand();
    const { map, uit } = speel(tekst, repo);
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
test('een checkout zonder fetch-depth 0 is ondiep, zoals in de keten', () => {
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
      const { m, map, uit } = speel(jobTekst(stappen, { diepte }), repo);
      assert.equal(m.stappen[0].diepte, diepte === null ? 1 : Number(diepte), 'diepte ' + diepte);
      assert.deepEqual(uit.stappen.map(s => s.outcome), ['success', 'success', 'success'], 'diepte ' + diepte);
      const regels = lees(map, 2, 'g.txt').trim().split('\n');
      assert.deepEqual(regels, verwacht.concat([sha, 'derde']), 'diepte ' + diepte);
      assert.equal(fs.existsSync(path.join(map, 'werkruimte')), false, 'de werkruimte is weg (diepte ' + diepte + ')');
    }
    assert.equal(toestand(), voor, 'status, werkbomen en refs van de repo zijn onveranderd');
  } finally { weg(); }
});

test('een kind krijgt nooit CI, GITHUB_* of RUNNER_*, ook niet uit de shell', () => {
  const { repo, git, weg } = wegwerpRepo();
  const shell = { CI: 'true', GITHUB_ACTIONS: 'true', GITHUB_SHA: 'f'.repeat(40), GITHUB_STEP_SUMMARY: '/tmp/x', RUNNER_TEMP: '/tmp', RUNNER_SHA: 'f'.repeat(40) };
  const was = Object.fromEntries(Object.keys(shell).map(n => [n, process.env[n]]));
  Object.assign(process.env, shell);
  const tekst = jobTekst(['      - env:', '          EIGEN: ja', '        run: env > env.txt',
    '      - uses: ' + UPLOAD, '        with:', '          name: e', '          path: env.txt']);
  try {
    const { map } = speel(tekst, repo);
    const env = Object.fromEntries(lees(map, 2, 'env.txt').trim().split('\n').map(r => [r.split('=')[0], r.slice(r.indexOf('=') + 1)]));
    for (const n of Object.keys(env)) assert.doesNotMatch(n, /^(?:CI|GITHUB_.*|RUNNER_.*)$/, n);
    assert.equal(env.CANDIDATE_SHA, git('rev-parse', 'HEAD'), 'de kandidaat is HEAD');
    assert.equal(env.EIGEN, 'ja');
  } finally {
    for (const [n, v] of Object.entries(was)) if (v === undefined) delete process.env[n]; else process.env[n] = v;
    weg();
  }
});

test('de shell en de werkmap van de job gelden, en een tijdslimiet annuleert de rest', () => {
  const { repo, weg } = wegwerpRepo();
  const tekst = jobTekst(['      - id: standaard', '        run: false | true',
    '      - id: bash', '        shell: bash', '        run: false | true',
    '      - id: werkmap', '        if: always()', '        working-directory: sub', '        run: test -f b.txt && pwd > ../pwd.txt',
    '      - id: node', '        if: always()', '        uses: ' + SETUP_NODE, '        with:', "          node-version-file: '.nvmrc'",
    '      - id: slaap', '        if: always()', '        run: sleep 30',
    '      - id: daarna', '        if: always()', '        run: "true"'], { job: ['    timeout-minutes: 0.05'] });
  try {
    const { map, uit } = speel(tekst, repo);
    const per = Object.fromEntries(uit.stappen.filter(s => s.id).map(s => [s.id, s.outcome]));
    assert.deepEqual(per, { standaard: 'success', bash: 'failure', werkmap: 'success', node: 'success', slaap: 'cancelled', daarna: 'cancelled' });
    assert.ok(uit.stappen.find(s => s.id === 'slaap').ms < 20000, 'de limiet van de job breekt de stap af');
    assert.equal(uit.conclusie, 'cancelled');
  } finally { weg(); }
});

test('een andere nodeversie dan de keten zet, laat de job zakken en de rest overslaan', () => {
  const { repo, weg } = wegwerpRepo();
  const tekst = jobTekst(['      - uses: ' + SETUP_NODE, '        with:', "          node-version: '1.2.3'", '      - id: na', '        run: "true"']);
  try {
    const { map, uit } = speel(tekst, repo);
    assert.deepEqual(uit.stappen.map(s => s.outcome), ['success', 'failure', 'skipped']);
    assert.match(uit.stappen[1].melding, /de keten zet 1\.2\.3/);
  } finally { weg(); }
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
test('voerUit: een replay per job, en een rij is staat, gezakt of niet gedraaid', () => {
  const tekst = jobTekst(['      - run: npm ci', '      - run: node scripts/check.js', '      - run: node scripts/check.js --twee',
    '      - run: node scripts/check.js --drie']);
  const map = fixtureMap(tekst);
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
    const ronde = (h, boek) => {
      const kopie = rijen.map(r => Object.defineProperty(Object.assign({}, r), 'replayModel', { value: r.replayModel }));
      return { kopie, ...lokaal.voerUit(kopie, { herspeel: h, log: () => {}, boek, draai: () => { throw new Error('nooit los'); } }) };
    };
    const boek = { poorten: {} };
    let r = ronde(uitkomst('success', 'success', 'success', 'failure'), boek);
    assert.deepEqual(speeld, ['f.yml#j'], 'een keer per job');
    assert.deepEqual([r.gedraaid, r.gezakt], [3, 1]);
    assert.deepEqual(Object.values(boek.poorten).map(p => p.uitslag), ['staat', 'staat', 'gezakt']);
    r = ronde(uitkomst('success', 'success', 'skipped', 'cancelled'), { poorten: {} });
    assert.deepEqual([r.gedraaid, r.gezakt], [1, 0]);
    assert.deepEqual(r.kopie.map(x => x.stand), ['draait', 'niet-gedraaid', 'niet-gedraaid'], 'overgeslagen en geannuleerd zijn nooit staat');
    r = ronde(uitkomst('failure', 'skipped', 'skipped', 'skipped'), { poorten: {} });
    assert.deepEqual([r.gedraaid, r.gezakt], [0, 1], 'npm ci zakt zonder poort, en telt');
    assert.ok(r.kopie.every(x => x.stand === 'niet-gedraaid'));
    r = ronde(uitkomst('success', 'success', 'success', null), { poorten: {} });
    assert.equal(r.kopie[2].stand, 'niet-gedraaid', 'een stap die ontbreekt, liep niet');
    r = ronde(() => { throw new Error('kapot'); }, { poorten: {} });
    assert.deepEqual([r.gedraaid, r.gezakt], [0, 1]);
    assert.ok(r.kopie.every(x => x.stand === 'niet-gedraaid'));
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

/* ------------------------------------------------------------ de echte jobs */

/* staging en appbewijs zijn herspeelbaar sinds ronde.yml de revisie van de
   werkstroom WORKFLOW_SHA noemt en niet RUNNER_SHA (een naam van de runner,
   die de replay nooit zet). beproeving blijft staan zolang hij naar
   $GITHUB_STEP_SUMMARY schrijft: dat is een besluit, geen gat in de tabel. */
const ronde = () => W.werkstromen().find(w => w.bestand === 'ronde.yml');
const echt = j => JR.herspeelbaar(ronde(), j, W.poorten().filter(g => g.werkstroom === 'ronde.yml' && g.job === j && g.soort === 'toets'));
test('ronde.yml: staging en appbewijs zijn herspeelbaar, beproeving niet', () => {
  const staging = echt('staging'), app = echt('appbewijs'), beproeving = echt('beproeving');
  assert.equal(staging.ja, true, staging.waarom);
  assert.deepEqual(staging.voorzieningen, ['cargo']);
  assert.equal(app.ja, true, app.waarom);
  assert.deepEqual(app.voorzieningen, ['browser']);
  assert.equal(beproeving.ja, false);
  assert.equal(beproeving.soortReden, 'runnerwaarde');
  assert.match(beproeving.waarom, /GITHUB_STEP_SUMMARY/);
  for (const m of [staging, app]) for (const s of m.stappen)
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

test('de bewijsladder: lokaal via een replay, met de kandidaat in lokaalNiet', () => {
  const uit = require('../scripts/bewijsladder').meet();
  const mech = new Map(uit.sporten.flatMap(s => s.mechanismen).map(m => [m.doel, m]));
  for (const doel of ['scripts/appbewijs-ci-bewijs.js', 'scripts/appwerkt-vers.js', 'scripts/lokale-toetsomgeving.js']) {
    const m = mech.get(doel);
    assert.equal(m.lokaal, true, doel);
    const k = (m.lokaalNiet || []).filter(x => x.soortReden === 'kandidaat');
    assert.equal(k.length, 1, doel + ': een keer per job');
    assert.match(k[0].waarom, /^kandidaat = workflowrevisie; binding lokaal een tautologie \(github\.sha en inputs\.candidate is in de replay van ronde\.yml#appbewijs HEAD van een wegwerpwerkboom\)$/);
  }
  assert.equal(mech.get('scripts/staging-ci-bewijs.js').lokaal, false, 'cargo staat niet in het referentieprofiel (D1): staging draait in de meting niet');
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
test('ci.yml#adversarial: de poort oordeelt in de replay op echte uitkomsten', () => {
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
    let { uit } = speel(tekst({}), repo);
    assert.deepEqual(uit.stappen.map(s => s.outcome), Array(uit.stappen.length).fill('success'));
    assert.match(log(uit), /adversarial bewijs: aanval, rollen en horizontale isolatie zijn groen/);
    assert.equal(uit.conclusie, 'success');
    ({ uit } = speel(tekst({ [proeven[1].id]: 1 }), repo));
    assert.deepEqual(uit.stappen.slice(2).map(s => [s.outcome, s.conclusion]),
      [['success', 'success'], ['failure', 'success'], ['success', 'success'], ['success', 'success'], ['failure', 'failure']]);
    assert.match(log(uit), new RegExp('niet volledig groen: ' + namen[1] + '=failure\n'));
    ({ uit } = speel(tekst({ voor: 1 }), repo));
    assert.deepEqual(uit.stappen.slice(1).map(s => s.outcome), ['failure', 'skipped', 'skipped', 'skipped', 'skipped', 'failure']);
    assert.match(log(uit), new RegExp('niet volledig groen: ' + namen.map(n => n + '=skipped').join(', ') + '\n'), 'niet gedraaid is nooit groen');
    assert.equal(uit.conclusie, 'failure');
  } finally { weg(); }
});

/* IN HET PLAN EN IN DE BEWIJSLADDER. Met --alle draait elke rij van
   adversarial in de replay, en ladder, rolronde en gluurronde nergens nog eens
   los; zonder --alle is alles zoals het was. evidence-gate is dan lokaal, maar
   deels: in lokaalNiet staan precies zijn rijen in de andere jobs (de split-,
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

  const uit = require('../scripts/bewijsladder').meet();
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/evidence-gate.js');
  assert.equal(m.lokaal, true);
  const elders = W.poorten().filter(g => g.doel === 'scripts/evidence-gate.js' && g.soort === 'toets' && g.job !== 'adversarial')
    .map(g => g.werkstroom + ':' + g.regel).sort();
  assert.equal(elders.length, 3);
  assert.deepEqual(m.lokaalNiet.map(x => x.rij).sort(), elders);
  assert.ok(m.lokaalNiet.every(x => x.soortReden === 'ketenwaarde'), JSON.stringify(m.lokaalNiet.map(x => x.soortReden)));
});
