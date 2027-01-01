/* De organisatiepoort moet beide echte resultaten eisen. De gegenereerde
   shellbeslissing draait voor elke combinatie van geslaagd, mislukt, leeg,
   onbekend, overgeslagen en afgebroken. Verder bewaken we de vaste herkomst
   en de scheiding tussen kandidaatmetingen en publiceren met schrijfrecht. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { werkstroom, regels } = require('../scripts/lib/ci-organisatie');
const { ontleed } = require('../scripts/lib/werkstroom');
const commit = 'a'.repeat(40);
const repository = 'voorbeeld/product';

test('de organisatie pint instrument en volledige bestaande CI op dezelfde commit', () => {
  const tekst = werkstroom({ repository, commit });
  const w = ontleed(tekst);
  assert.deepEqual(Object.keys(w.on), ['pull_request', 'merge_group']);
  assert.equal(w.jobs.keten.uses, repository + '/.github/workflows/ci.yml@' + commit);
  assert.equal(w.jobs.keten.needs, 'beleid');
  assert.equal(w.concurrency['cancel-in-progress'], 'false');
  assert.equal(w.jobs.keten.with.organisatiepoort, 'true');
  const checkouts = w.jobs.beleid.steps.filter(s => s.uses?.startsWith('actions/checkout@'));
  assert.equal(checkouts[1].with.ref, commit);
  assert.equal(checkouts[1].with.repository, repository);
  assert.ok(checkouts.every(s => s.with['persist-credentials'] === 'false'));
  const node = w.jobs.beleid.steps.find(s => s.uses?.startsWith('actions/setup-node@'));
  assert.equal(node.with['node-version-file'], 'policy/.nvmrc');
  assert.match(w.jobs.beleid.steps.find(s => s.run).run, /^node policy\/scripts\/ci-beleidsgrens.js/);
  assert.doesNotMatch(tekst, /npm ci|secrets: inherit|pull_request_target/);
});

test('ook skipped, cancelled, onbekend en ontbrekend bewijs blokkeren de eindpoort', () => {
  const w = ontleed(werkstroom({ repository, commit }));
  const oordeel = w.jobs.oordeel;
  assert.equal(oordeel.if, 'always()');
  assert.deepEqual(oordeel.needs, ['beleid', 'keten']);
  for (const BELEID of ['success', 'failure', 'skipped', 'cancelled', '', 'unknown']) {
    for (const KETEN of ['success', 'failure', 'skipped', 'cancelled', '', 'unknown']) {
      const r = spawnSync('bash', ['-e', '-c', oordeel.steps[0].run], { env: { BELEID, KETEN } });
      assert.equal(r.status === 0, BELEID === 'success' && KETEN === 'success');
    }
  }
});

test('de huidige CI blijft herbruikbaar en kandidaatjobs hebben geen schrijftoken', () => {
  const w = ontleed(fs.readFileSync(path.join(__dirname, '../.github/workflows/ci.yml'), 'utf8'));
  assert.ok(Object.hasOwn(w.on, 'workflow_call'));
  assert.equal(w.concurrency['cancel-in-progress'], '${{ inputs.organisatiepoort != true }}');
  assert.equal(w.on.workflow_call.inputs.organisatiepoort.type, 'boolean');
  assert.equal(w.permissions.contents, 'read');
  const schrijvers = Object.entries(w.jobs).filter(([, j]) => Object.values(j.permissions || {}).includes('write'));
  assert.deepEqual(schrijvers.map(([naam]) => naam), ['gewichtvoorstel']);
  const job = w.jobs.gewichtvoorstel;
  assert.equal(job.if, "github.event_name == 'push' && github.ref == 'refs/heads/main'");
  assert.equal(job.needs, 'dekking');
  assert.ok(!job.steps.some(s => s.run === 'npm ci'));
  assert.deepEqual(job.steps.filter(s => s.uses?.startsWith('actions/download-artifact@')).map(s => s.with.name),
    ['gewichtdrift', 'toetsduur']);
});

test('organisatieregel beschermt main zonder bypass en behoudt bestaande checkidentiteiten', () => {
  const checks = [{ context: 'Tests, checks en build', app_id: 15368 }];
  const r = regels({ repositoryId: 1, policyRepositoryId: 2, policyCommit: commit, checks });
  assert.deepEqual(r.bypass_actors, []);
  assert.equal(r.enforcement, 'active');
  assert.deepEqual(r.conditions.ref_name, { include: ['refs/heads/main'], exclude: [] });
  assert.deepEqual(r.rules.find(x => x.type === 'required_status_checks').parameters.required_status_checks,
    [{ context: checks[0].context, integration_id: checks[0].app_id }]);
  assert.equal(r.rules.find(x => x.type === 'workflows').parameters.workflows[0].sha, commit);
  const review = r.rules.find(x => x.type === 'pull_request').parameters;
  assert.equal(review.required_approving_review_count, 1);
  assert.equal(review.require_last_push_approval, true);
});

test('bewegende refs, shellinjectie, ontbrekende bronapp en dezelfde policyrepo worden geweigerd', () => {
  for (const waarde of ['main', 'a'.repeat(39), commit + '\n', '$(true)'])
    assert.throws(() => werkstroom({ repository, commit: waarde }));
  assert.throws(() => werkstroom({ repository: 'voorbeeld/repo\npermissions: write-all', commit }));
  for (const invoer of [
    { repositoryId: 1, policyRepositoryId: 1, policyCommit: commit, checks: [] },
    { repositoryId: 1, policyRepositoryId: 2, policyCommit: commit, checks: [{ context: 'groen' }] },
    { repositoryId: 1, policyRepositoryId: 2, policyCommit: 'main', checks: [] }
  ]) assert.throws(() => regels(invoer));
});


test('beide browserpaden bouwen de echte motor vóór de schermproeven', () => {
  const w = ontleed(fs.readFileSync(path.join(__dirname, '../.github/workflows/ci.yml'), 'utf8'));
  for (const naam of ['schermen', 'incremental-browser']) {
    const stappen = w.jobs[naam].steps;
    const bouw = stappen.findIndex(s => s['working-directory'] === 'motor' && s.run === 'cargo build --release --locked');
    const proef = stappen.findIndex(s => /npm run (e2e|evidence:run)/.test(s.run || ''));
    assert.ok(bouw >= 0 && proef > bouw, naam);
    assert.equal(stappen[bouw].if, undefined, 'de motor is geen optionele testvoorwaarde');
    assert.equal(stappen[bouw]['continue-on-error'], undefined);
  }
});
