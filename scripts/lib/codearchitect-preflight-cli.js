'use strict';

/* CLI-adapter voor de bestaande Proof Envelope: argumenten, weergave en
   exitcode. De projectie en haar oordeel blijven bij proof-envelope. */
const P = require('./proof-envelope');

function opties(args) {
  const uit = {};
  for (const arg of args) {
    if (!arg.startsWith('--')) continue;
    const i = arg.indexOf('=');
    const key = arg.slice(2, i < 0 ? undefined : i);
    uit[key] = i < 0 ? true : arg.slice(i + 1);
  }
  return uit;
}

function preflight(args, { json = false, buildEnvelope = P.buildEnvelope, log = console.log } = {}) {
  const o = opties(args);
  const allowedFiles = String(o.allow || o.subject || '').split(',').map(x => x.trim()).filter(Boolean);
  const envelope = buildEnvelope({
    taskId: o.task,
    cureReviewFile: o['cure-review'],
    agent: o.agent,
    taskClass: o.class || 'code-wijzigen',
    subject: o.subject,
    allowedFiles,
    baseCommit: o.base,
    integrationRef: o['integration-ref'],
    prSnapshot: o['pr-snapshot'],
    budgetMinutes: o['budget-minutes'] == null ? null : Number(o['budget-minutes']),
    budgetTokens: o['budget-tokens'] == null ? null : Number(o['budget-tokens']),
    budgetCiMinutes: o['budget-ci-minutes'] == null ? null : Number(o['budget-ci-minutes'])
  });
  if (json) log(JSON.stringify(envelope, null, 1));
  else {
    log('\nPROOF ENVELOPE ' + envelope.task.id + ': ' + envelope.validity.status + '\n');
    log('  commit      ' + envelope.git.headCommit);
    log('  agent       ' + envelope.task.agent);
    log('  onderwerp   ' + envelope.task.subject);
    log('  risico      ' + envelope.task.risk);
    log('  scope       ' + envelope.scope.allowedFiles.join(', '));
    const screens = envelope.context.screens.map(x => x.screen);
    log('  schermen    ' + (screens.length ? screens.length + ': ' + screens.slice(0, 12).join(', ') + (screens.length > 12 ? ', …' : '') : 'geen vastgesteld'));
    const tests = envelope.tests.direct.concat(envelope.tests.indirect);
    log('  toetsen     ' + (tests.length ? tests.length + ': ' + tests.slice(0, 12).join(', ') + (tests.length > 12 ? ', …' : '') : 'geen gericht vastgesteld'));
    log('  conflicten  ' + envelope.conflicts.detected.length);
    log('  onbekenden  ' + envelope.tests.unknownDependencies.length);
    for (const reason of envelope.validity.reasons) log('    - ' + reason);
    log('\n  exitcode 0 vereist een geldig rapport met voldoende context; anders exitcode 2.');
    log('  alleen contextcontrole: geen push, merge, bewijswijziging, lock of releaseactie uitgevoerd.');
  }
  /* Een correct gerapporteerd conflict of kennisgat is een geldig rapport,
     maar geen geslaagde voorcontrole. Dit verleent geen uitvoerrechten. */
  return envelope.validation.valid && envelope.validation.expectedStatus === 'VALID' ? 0 : 2;
}

preflight.verifyCandidate = function ({ root = require('node:path').join(__dirname, '../..'),
  base = process.env.RTG_CURE_BASIS, log = console.log } = {}) {
  const Candidate = require('./proof-envelope-candidate');
  const cp = require('node:child_process');
  try {
    const head = cp.execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    const result = Candidate.validateCandidate(root, Candidate.basis(root, base), head);
    log(JSON.stringify(result, null, 2));
    return result.valid ? 0 : 2;
  } catch (error) {
    log(JSON.stringify({ valid: false, error: error.message }));
    return 2;
  }
};

module.exports = preflight;
