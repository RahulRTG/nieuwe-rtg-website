'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const vm = require('node:vm');
const P = require('../scripts/lib/proof-envelope');
const preflight = require('../scripts/lib/codearchitect-preflight-cli');
const ROOT = path.join(__dirname, '..');
const HEAD = cp.execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

function synthetic() {
  return {
    format: P.FORMAT,
    contractVersion: P.CONTRACT_VERSION,
    task: { id: 'synthetic-task', agent: 'agent', class: 'scherm-wijzigen', subject: 'public/apps/browser.html', risk: 'medium',
      budget: { minutes: 30, tokens: 10000, ciMinutes: 5 } },
    git: { baseCommit: HEAD, headCommit: HEAD, clean: true },
    scope: { allowedFiles: ['public/apps/browser.html'], missingFiles: [] },
    context: { architectStatus: 'voldoende', productOwnershipRequired: true, screens: [{ screen: 'apps/browser.html' }] },
    tests: { direct: ['test/browser-ds.test.js'], indirect: [], integralRequired: [...P.FULL_GATES],
      unknownDependencies: ['runtime-afhankelijkheid onbekend'], narrowingAllowed: false },
    evidence: {},
    cure: {
      version: 1, taskId: 'synthetic-task', baseCommit: HEAD,
      scope: ['public/apps/browser.html'],
      sources: [{ path: 'public/apps/browser.html', blob: cp.execFileSync('git',
        ['rev-parse', HEAD + ':public/apps/browser.html'], { cwd: ROOT, encoding: 'utf8' }).trim() }],
      assessments: Object.fromEntries(['debtReduction', 'consolidation', 'retirement'].map(kind => [kind, {
        decision: 'deferred', finding: 'Fixture: geen inhoudelijk oordeel.',
        rationale: 'Een CLI-test verleent geen reparatiegoedkeuring.',
        validationPlan: 'Bestaande browsertests en menselijke beoordeling blijven nodig.',
        sources: ['public/apps/browser.html']
      }]))
    },
    conflicts: { pullRequests: { status: 'CURRENT' }, detected: [] },
    validity: { status: 'INSUFFICIENT_CONTEXT' }
  };
}

/* Beproef de echte CLI met een gecontroleerde projectie. De projectie zelf
   wordt in codearchitect-preflight.test.js tegen de repository getest; hier gaat het om het externe
   procescontract waarop een aanroeper zijn volgende stap baseert. */
function command(envelope, json = true) {
  envelope.validation = P.validateEnvelope(envelope, { currentHead: HEAD });
  const state = { argv: ['node', 'codearchitect.js', 'preflight', ...(json ? ['--json'] : [])] };
  const output = [];
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'scripts/codearchitect.js'), 'utf8'), {
    process: state,
    console: { log: value => output.push(value), error: value => output.push(value) },
    require: name => {
      if (name === './lib/codearchitect') return { maakLezer: () => ({}) };
      if (name === './lib/codearchitect-preflight-cli') return (args, options) => preflight(args,
        { ...options, buildEnvelope: () => envelope, log: value => output.push(value) });
      throw new Error('onverwachte CLI-afhankelijkheid: ' + name);
    }
  }, { timeout: 1000 });
  return { exitCode: state.exitCode, output };
}

test('preflight-CLI stopt een geldige rapportage met onvoldoende context', () => {
  const envelope = synthetic();
  const result = command(envelope);
  assert.equal(envelope.validation.valid, true, 'rapportvorm is geldig, opdrachtcontext niet');
  assert.equal(JSON.parse(result.output[0]).validity.status, 'INSUFFICIENT_CONTEXT');
  assert.equal(result.exitCode, 2, 'een succesketen mag de volgende stap niet starten');
});

test('preflight-CLI stopt een geldig gerapporteerd conflict', () => {
  const envelope = synthetic();
  envelope.conflicts.detected = [{ type: 'pull-request', files: ['public/apps/browser.html'] }];
  envelope.validity.status = 'CONFLICT';
  const result = command(envelope);
  assert.equal(envelope.validation.valid, true);
  assert.equal(result.exitCode, 2);
});

test('preflight-CLI laat voldoende context door en weigert een vervalst groen oordeel', () => {
  const envelope = synthetic();
  envelope.git.integration = { status: 'LOCAL_SNAPSHOT', behind: 0 };
  envelope.tests.unknownDependencies = [];
  envelope.validity.status = 'VALID';
  assert.equal(command(envelope).exitCode, 0, 'de controle mag niet alles weigeren');

  envelope.conflicts.detected = [{ type: 'pull-request', files: ['public/apps/browser.html'] }];
  assert.equal(command(envelope).exitCode, 2, 'een handmatig groen statusveld is geen geldig oordeel');
});

test('preflight-CLI geeft in tekstmodus dezelfde stopcode als in JSON', () => {
  const envelope = synthetic();
  envelope.validity.reasons = ['onbekende testafhankelijkheid'];
  assert.equal(command(envelope, false).exitCode, 2);
});

for (const kind of ['debtReduction', 'consolidation', 'retirement']) {
  test('preflight-CLI weigert ontbrekende CURE-beoordeling: ' + kind, () => {
    const envelope = synthetic();
    envelope.git.integration = { status: 'LOCAL_SNAPSHOT', behind: 0 };
    envelope.tests.unknownDependencies = [];
    envelope.validity.status = 'VALID';
    delete envelope.cure.assessments[kind];
    assert.equal(command(envelope).exitCode, 2);
    assert.ok(envelope.validation.warnings.includes('cure.assessment:' + kind));
  });
}

test('preflight geeft de CURE-invoer door aan de bestaande projectie', () => {
  let received;
  preflight(['--cure-review=.release/review.json'], { json: true,
    buildEnvelope: options => { received = options; return { validation: { valid: false } }; }, log: () => {} });
  assert.equal(received.cureReviewFile, '.release/review.json');
});

for (const args of [
  ['--budget-minutes=onbekend'], ['--budget-minutes'], ['--budget-minutes='],
  ['--budget-ci-minutes= '], ['--budget-tokens=0x10'], ['--budget-tokens=1.5'],
  ['--budget-minutes=Infinity'], ['--budget-minutes=-1'], ['--budget-tokens=9007199254740992'],
  ['--budget-review-minutes=NaN'], ['--budget-token=10'],
  ['--budget-tokens=1.0000000000000001'], ['--budget-minutes=0.' + '0'.repeat(400) + '1'],
  ['--budget-minutes=10', '--budget-minutes=20']
]) test('ongeldige budget-CLI start geen projectie: ' + args.join(' '), () => {
  let calls = 0;
  const output = [];
  const code = preflight(args, { json: true, log: x => output.push(x),
    buildEnvelope: () => { calls++; return { validation: { valid: true, expectedStatus: 'VALID' } }; } });
  assert.equal(code, 2);
  assert.equal(calls, 0, 'ongeldige budgetinvoer moet vóór brononderzoek stoppen');
  assert.equal(JSON.parse(output[0]).valid, false);
});

test('budget-CLI bewaart afzonderlijke nul-, fractie-, review- en ontbrekende grenzen', () => {
  let received;
  const buildEnvelope = o => { received = o; return { validation: { valid: false } }; };
  preflight(['--budget-minutes=0', '--budget-tokens=100', '--budget-ci-minutes=1.5',
    '--budget-review-minutes=2'], { json: true, log: () => {}, buildEnvelope });
  assert.deepEqual([received.budgetMinutes, received.budgetTokens, received.budgetCiMinutes,
    received.budgetReviewMinutes], [0, 100, 1.5, 2]);
  preflight([], { json: true, log: () => {}, buildEnvelope });
  assert.deepEqual([received.budgetMinutes, received.budgetTokens, received.budgetCiMinutes,
    received.budgetReviewMinutes], [null, null, null, null]);
});

test('werkelijk preflight-proces weigert budgettekst met exit 2 en zonder projectie', () => {
  const r = cp.spawnSync(process.execPath, ['scripts/codearchitect.js', 'preflight', '--json',
    '--budget-minutes=ongeldig'], { cwd: ROOT, encoding: 'utf8', timeout: 10000 });
  assert.equal(r.status, 2);
  const result = JSON.parse(r.stdout);
  assert.equal(result.valid, false);
  assert.equal(result.task, undefined);
  assert.equal(r.stderr, '');
});
