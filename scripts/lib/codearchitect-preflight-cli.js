'use strict';

/* CLI-adapter voor de bestaande Proof Envelope: argumenten, weergave en
   exitcode. De projectie en haar oordeel blijven bij proof-envelope. */
const P = require('./proof-envelope');
const BUDGETS = Object.freeze({ 'budget-minutes': 'budgetMinutes', 'budget-tokens': 'budgetTokens',
  'budget-ci-minutes': 'budgetCiMinutes', 'budget-review-minutes': 'budgetReviewMinutes' });

function opties(args) {
  const uit = {};
  for (const arg of args) {
    if (!arg.startsWith('--')) continue;
    const i = arg.indexOf('=');
    const key = arg.slice(2, i < 0 ? undefined : i);
    if (key.startsWith('budget-') && (!Object.hasOwn(BUDGETS, key) || Object.hasOwn(uit, key)))
      throw new Error('Onbekende of dubbele budgetoptie.');
    uit[key] = i < 0 ? true : arg.slice(i + 1);
  }
  return uit;
}

function preflight(args, { json = false, buildEnvelope = P.buildEnvelope, log = console.log } = {}) {
  let o;
  const budget = {};
  try {
    o = opties(args);
    for (const [key, name] of Object.entries(BUDGETS)) {
      const v = o[key];
      if (v !== undefined && (typeof v !== 'string' || !/^\d+(?:\.\d+)?$/.test(v) ||
          !Number.isFinite(Number(v)) || Number(v) > Number.MAX_SAFE_INTEGER ||
          Number(v) === 0 && /[1-9]/.test(v) ||
          name === 'budgetTokens' && (!/^\d+$/.test(v) || !Number.isSafeInteger(Number(v)))))
        throw new Error('Ongeldige budgetoptie.');
      budget[name] = v === undefined ? null : Number(v);
    }
  } catch (error) {
    log(json ? JSON.stringify({ valid: false, error: error.message }) : error.message);
    return 2;
  }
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
    ...budget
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
  try {
    const head = Candidate.headCommit(root);
    const result = Candidate.validateCandidate(root, Candidate.basis(root, base), head);
    log(JSON.stringify(result, null, 2));
    return result.valid ? 0 : 2;
  } catch (error) {
    log(JSON.stringify({ valid: false, error: error.message }));
    return 2;
  }
};

module.exports = preflight;
