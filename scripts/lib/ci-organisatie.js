'use strict';

// Render de koppeling met GitHub; dit koopt, verplaatst of activeert niets.
// De policy-repository en haar regels worden door organisatiebeheerders
// beheerd. Ontwikkelaccounts krijgen daarop geen schrijf- of bypassrecht.
const SHA = /^[a-f0-9]{40}$/;
const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/;
const expressie = waarde => '${{ ' + waarde + ' }}';

function werkstroom({ repository, commit }) {
  if (!REPO.test(repository) || !SHA.test(commit)) throw new Error('Vaste instrument-repository en commit vereist.');
  return `# Gegenereerd door scripts/lib/ci-organisatie.js; onafhankelijk reviewen en pinnen.
name: RTG verplichte werkpoort
on:
  pull_request:
  merge_group:
permissions:
  contents: read
  actions: read
concurrency:
  group: rtg-policy-${expressie('github.event_name')}-${expressie('github.event.pull_request.number || github.ref')}
  cancel-in-progress: false
jobs:
  beleid:
    name: Onafhankelijke meetlat
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    env:
      RTG_POLICY: '${commit}'
      RTG_BASIS: ${expressie('github.event.pull_request.base.sha || github.event.merge_group.base_sha')}
      RTG_KANDIDAAT: ${expressie('github.sha')}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${expressie('github.sha')}
          path: candidate
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          repository: ${repository}
          ref: '${commit}'
          path: policy
          fetch-depth: 1
          persist-credentials: false
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1
        with:
          node-version-file: policy/.nvmrc
      - name: Controle zonder uitvoering van kandidaatcode
        run: node policy/scripts/ci-beleidsgrens.js candidate policy "$RTG_POLICY" "$RTG_BASIS" "$RTG_KANDIDAAT" > beleidsgrens.json
      - uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9
        if: always()
        with:
          name: beleidsgrens-${expressie('github.run_id')}-${expressie('github.run_attempt')}
          path: beleidsgrens.json
          if-no-files-found: error
          retention-days: 30
  keten:
    needs: beleid
    with:
      organisatiepoort: true
    # De aangeroepen keten reduceert alle kandidaatjobs naar leesrecht.
    # Alleen haar afzonderlijke publicatiejob vraagt write; die is beperkt
    # tot push op main, een event dat deze werkstroom nooit start.
    permissions:
      contents: write
      pull-requests: write
      actions: read
    uses: ${repository}/.github/workflows/ci.yml@${commit}
  oordeel:
    name: RTG onafhankelijke integratiepoort
    if: always()
    needs: [beleid, keten]
    runs-on: ubuntu-24.04
    timeout-minutes: 2
    permissions: {}
    env:
      BELEID: ${expressie('needs.beleid.result')}
      KETEN: ${expressie('needs.keten.result')}
    steps:
      - run: test "$BELEID" = success && test "$KETEN" = success
`;
}

function regels({ repositoryId, policyRepositoryId, policyCommit, checks }) {
  if (![repositoryId, policyRepositoryId].every(n => Number.isSafeInteger(n) && n > 0) ||
      repositoryId === policyRepositoryId || !SHA.test(policyCommit))
    throw new Error('Twee verschillende repository-identiteiten en vaste policy-commit vereist.');
  if (!Array.isArray(checks) || !checks.length || checks.some(c =>
    !c.context || !Number.isSafeInteger(c.app_id) || c.app_id <= 0))
    throw new Error('Bestaande verplichte checks met bronapp moeten behouden blijven.');
  return {
    name: 'RTG onafhankelijke integratiepoort', target: 'branch', enforcement: 'active', bypass_actors: [],
    conditions: { repository_id: { repository_ids: [repositoryId] },
      ref_name: { include: ['refs/heads/main'], exclude: [] } },
    rules: [
      { type: 'deletion' }, { type: 'non_fast_forward' },
      { type: 'pull_request', parameters: { required_approving_review_count: 1,
        dismiss_stale_reviews_on_push: true, require_code_owner_review: true,
        require_last_push_approval: true, required_review_thread_resolution: true } },
      { type: 'required_status_checks', parameters: { strict_required_status_checks_policy: true,
        do_not_enforce_on_create: false,
        required_status_checks: checks.map(c => ({ context: c.context, integration_id: c.app_id })) } },
      { type: 'workflows', parameters: { do_not_enforce_on_create: false,
        workflows: [{ repository_id: policyRepositoryId,
          path: '.github/workflows/rtg-werkpoort.yml', sha: policyCommit }] } }
    ]
  };
}

module.exports = { werkstroom, regels };
