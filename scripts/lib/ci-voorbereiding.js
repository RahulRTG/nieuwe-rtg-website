'use strict';
// De workflowgraaf bewaakt de volgorde; de bestaande PR-voorbereiding bezit
// de bronregels. Dit bestand voert geen proeven uit en verleent geen vrijgave.
const path = require('node:path');
const W = require('./werkstroom');
const { createHash } = require('node:crypto');
const STATUS = /(?:always|success|failure|cancelled)\s*\(/;
const vrijwillig = o => !!o?.['continue-on-error'] && o['continue-on-error'] !== 'false';

function bereikt(jobs, naam, doel, gezien = new Set()) {
  const job = jobs[naam];
  if (!job || STATUS.test(job.if || '') || vrijwillig(job) || gezien.has(naam)) return false;
  if (naam === doel) return true;
  gezien.add(naam);
  const needs = job.needs || [];
  return (Array.isArray(needs) ? needs : [needs]).some(n => bereikt(jobs, n, doel, new Set(gezien)));
}

function verplichteStap(job, zoek, voorwaarde = '') {
  const stappen = job?.steps?.filter(zoek) || [];
  return stappen.length === 1 && (stappen[0].if || '') === voorwaarde && !vrijwillig(stappen[0]);
}

const INGANGEN = {
  'desktop-standard.yml': { candidate: '${{ github.sha }}' },
  'codeql.yml': { candidate: '${{ github.sha }}' },
  'kwalificatie-lokaal.yml': { candidate: '${{ github.sha }}' },
  'release-image.yml': { candidate: '${{ github.sha }}' },
  'release-native.yml': { candidate: '${{ github.sha }}', condition: "inputs.mode != 'rollback'", rollback: true },
  'mutationproof.yml': { candidate: '${{ inputs.candidate }}', uitslagen: ['aggregate'] },
  'ronde.yml': { candidate: "${{ inputs.scope != 'full' && inputs.candidate || github.sha }}",
    condition: "inputs.scope != 'mutationproof'", uitslagen: ['output-aggregate', 'registers-pr', 'mutationproof'] },
  'wacht.yml': { candidate: '${{ github.sha }}',
    condition: "github.event.schedule != '41 7 1 * *' || github.event_name == 'workflow_dispatch'",
    uitslagen: ['runtime', 'wet'] }
};
// Deze ingangen bouwen/meten geen productkandidaat. Hun eigen operationele
// veiligheidsgrenzen blijven gelden; een nieuwe workflow is niet vrijgesteld.
const BEDIENING = ['automerge.yml', 'herstel.yml', 'live-monitor.yml', 'pages.yml', 'takken.yml'];
const HERBRUIK = './.github/workflows/voorbereiding.yml';

// Beoordeelde uitzonderingen bevatten alleen de bestaande uitslag- of
// bedieningsstappen. Iedere inhoudelijke wijziging vraagt herclassificatie;
// alleen een vertrouwde jobnaam is nooit een vrijstelling voor nieuwe proeven.
const UITZONDERINGEN = {
  "automerge.yml:*": "2184b58745b93034a570e34561f5df52a8f90714a8fb4caae4014d6a54020859",
  "herstel.yml:*": "e12d10a2f3aa0b7ee062e956f2b213aac8d5196542326754e4cd831d7d24a7f8",
  "live-monitor.yml:*": "4d233b25d002cfff925a07c16b50f5f8c1d2b9df34fdbac780fc69cfe1738a25",
  "pages.yml:*": "12dbd36cc396559885274ee0c5c34b9feed6707fa4ca097fdfa0205a40f92d31",
  "takken.yml:*": "10198ba2d2a81dc272076355fe91614e1e2a1f8e67f71d869acb251ca78b773e",
  "ci.yml:incremental": "79f0e05c85a757ae6c09980fc6500bf92ab6a1a1d67166a5453e8097eb3c08b8",
  "ci.yml:test": "ea708292c86415fc743359dfc4a30918690fda12f1a088c2246cd8c383155876",
  "ci.yml:calibration": "d826b2f759c30ee70ff75a2419884dfe16bac345a3655fb1febdd7c0156b92b3",
  "ci.yml:gewichtvoorstel": "3fa7360550711f141c76e615d2aefd1ccde972594cdb589b219dc97299a7ad0c",
  "mutationproof.yml:aggregate": "1342ab0f582122bbcc3cd4e7198ea673707c0904a65db8c9ea9809e690e5afd4",
  "ronde.yml:output-aggregate": "bc0c13f7bf919b2f6371deedd7e7749841779870ef64373a411ea5827244d4e7",
  "ronde.yml:registers-pr": "7e9eb12ab5f46aa08983136ae70d4094096e33aa5be15bd80ad1e753b1f502f9",
  "wacht.yml:runtime": "74f529f541a9dcb7b6f86d9037d3ad628451f85a83f78a8484458e6b5ac5ad3c",
  "wacht.yml:wet": "25a760b05fa43719762d0f08246f9693928d0c6401de8d80d22c1ec7cb887e20"
};
function uitzondering(naam, id, waarde) {
  return UITZONDERINGEN[naam + ':' + id] === createHash('sha256')
    .update(JSON.stringify(waarde)).digest('hex');
}
function kandidaatCheckout(job, ref, dubbel = false) {
  const stappen = job?.steps || [];
  const checkouts = stappen.filter(s => s.uses?.startsWith('actions/checkout@'));
  const verwacht = dubbel ? [['tooling', '${{ github.sha }}'], ['candidate', ref]] : [['', ref]];
  if (checkouts.length !== verwacht.length) return false;
  return verwacht.every(([map, sha], i) => {
    const s = checkouts[i], w = s.with || {};
    return !s.if && !vrijwillig(s) && !w.repository && (w.path || '') === map &&
      (w.ref || '${{ github.sha }}') === sha &&
      !stappen.slice(0, stappen.indexOf(s)).some(v => v.uses?.startsWith('actions/setup-node@'));
  });
}


function controleer(tekst, bestand) {
  const naam = path.basename(bestand);
  if (naam === 'ci.yml') return [];
  const jobs = W.ontleed(tekst).jobs || {};
  if (BEDIENING.includes(naam)) return uitzondering(naam, '*', jobs) ? [] :
    [bestand + ': gewijzigde bediening moet opnieuw op vroege uitvoering worden beoordeeld'];
  const fouten = [];
  const fout = bericht => fouten.push(bestand + ': ' + bericht);
  if (naam === 'voorbereiding.yml') {
    const job = jobs.bron;
    if (Object.keys(jobs).join(',') !== 'bron') fout('alleen de bronjob is toegestaan in deze gedeelde poort');
    const laden = "[[ \"$POORT_SHA\" =~ ^[0-9a-f]{40}$ ]]\nmkdir -p \"$RUNNER_TEMP/rtg-bronpoort/scripts/lib\"\nfor bestand in scripts/voorbereidingsbewijs.js scripts/lib/pr-voorbereiding.js scripts/lib/voorbereidingsslot.js scripts/lib/voorbereidingsrapport.js; do\n  git show \"$POORT_SHA:$bestand\" > \"$RUNNER_TEMP/rtg-bronpoort/$bestand\"\ndone\nnode \"$RUNNER_TEMP/rtg-bronpoort/scripts/voorbereidingsbewijs.js\" --protocol \"$GITHUB_WORKSPACE\"";
    const opdrachten = [
      s => s.run === '[[ "$CANDIDATE_SHA" =~ ^[0-9a-f]{40}$ ]]',
      s => s.uses?.startsWith('actions/checkout@'),
      s => s.uses?.startsWith('actions/setup-node@') && s.with?.['node-version-file'] === '.nvmrc',
      s => s.run === 'test "$(git rev-parse HEAD)" = "$CANDIDATE_SHA"',
      s => s.run === laden,
      s => s.run === 'npm ci',
      s => s.run === 'npm run pr:ready:voorbereiding -- --bron',
      s => s.run === 'node "$RUNNER_TEMP/rtg-bronpoort/scripts/voorbereidingsbewijs.js" --controle "$GITHUB_WORKSPACE"',
      s => s.run === 'npm audit --audit-level=high',
      s => s.uses?.startsWith('actions/dependency-review-action@'),
      s => s.uses?.startsWith('actions/upload-artifact@')
    ];
    if (job?.steps?.length !== opdrachten.length || opdrachten.some((goed, i) => {
      const s = job?.steps?.[i];
      return !s || !goed(s) || vrijwillig(s) ||
        (s.if || '') !== (i === 9 ? "github.event_name == 'pull_request'" : i === 10 ? 'always()' : '');
    })) fout('bronstappen moeten volledig en in de beoordeelde volgorde staan');
    if (job?.env?.POORT_SHA !== '${{ github.workflow_sha }}' ||
        job?.env?.RTG_BASIS !== '${{ github.event.pull_request.base.sha }}')
      fout('het poortprotocol en de meetomgeving moeten aan de workflowrevisie gebonden zijn');
    if (!job || job.if || vrijwillig(job) || job.services) fout('bronvoorbereiding is niet onvoorwaardelijk');
    for (const opdracht of ["[[ \"$CANDIDATE_SHA\" =~ ^[0-9a-f]{40}$ ]]",
      'test "$(git rev-parse HEAD)" = "$CANDIDATE_SHA"', 'npm ci',
      'npm run pr:ready:voorbereiding -- --bron', 'npm audit --audit-level=high'])
      if (!verplichteStap(job, s => s.run?.trim() === opdracht)) fout('verplichte bronstap ontbreekt of is omzeilbaar: ' + opdracht);
    if (job?.env?.CANDIDATE_SHA !== '${{ inputs.candidate }}' ||
      !verplichteStap(job, s => s.uses?.startsWith('actions/checkout@') &&
        s.with?.ref === '${{ inputs.candidate }}' && String(s.with?.['fetch-depth']) === '0'))
      fout('voorbereiding moet de volledige exacte kandidaat uitchecken');
    if (!verplichteStap(job, s => s.uses?.startsWith('actions/dependency-review-action@') &&
        s.with?.['fail-on-severity'] === 'high', "github.event_name == 'pull_request'"))
      fout('de verplichte PR-afhankelijkheidscontrole ontbreekt');
    return fouten;
  }
  const ingang = INGANGEN[naam];
  if (!ingang) return [bestand + ': nieuwe workflow mist een beoordeelde voorbereidingsgrens'];
  function poort(id, candidate, condition = '') {
    const job = jobs[id];
    if (!job || job.uses !== HERBRUIK || job.with?.candidate !== candidate ||
        !job.with?.label || (job.if || '') !== condition || vrijwillig(job))
      fout('gedeelde bronpoort ' + id + ' ontbreekt of heeft een andere kandidaat/voorwaarde');
  }
  poort('voorbereiding', ingang.candidate, ingang.condition);
  if (ingang.rollback) poort('rollback-voorbereiding', '${{ inputs.candidate_commit }}',
    "github.event_name == 'workflow_dispatch' && inputs.mode == 'rollback'");
  for (const [id, job] of Object.entries(jobs)) {
    if (id === 'voorbereiding' || (ingang.rollback && id === 'rollback-voorbereiding')) continue;
    if ((ingang.uitslagen || []).includes(id)) {
      if (id !== 'mutationproof' && !uitzondering(naam, id, job))
        fout('gewijzigde uitslagjob ' + id + ' moet opnieuw worden geclassificeerd');
      continue;
    }
    const doel = ingang.rollback && id === 'rollback' ? 'rollback-voorbereiding' : 'voorbereiding';
    if (!bereikt(jobs, id, doel)) fout('job ' + id + ' kan vóór de geslaagde bronpoort starten');
    const dubbel = naam === 'mutationproof.yml' || (naam === 'ronde.yml' && id.startsWith('output-'));
    let ref = dubbel ? '${{ inputs.candidate }}' : '${{ github.sha }}';
    if (naam === 'release-native.yml' && id === 'rollback') ref = '${{ inputs.candidate_commit }}';
    if (naam === 'ronde.yml' && ['staging', 'appbewijs'].includes(id)) ref = '${{ inputs.candidate }}';
    if (naam === 'ronde.yml' && id === 'performance-debt') {
      ref = '${{ env.RTG_PERFORMANCE_COMMIT }}';
      if (job.env?.RTG_PERFORMANCE_COMMIT !== '${{ inputs.candidate || github.sha }}')
        fout('performancekandidaat wijkt af van de bronpoort');
    }
    if (!kandidaatCheckout(job, ref, dubbel)) fout('job ' + id + ' checkt niet de bewaakte kandidaat uit');
  }
  if (naam === 'ronde.yml' && (jobs.mutationproof?.uses !== './.github/workflows/mutationproof.yml' ||
      jobs.mutationproof.with?.candidate !== '${{ inputs.candidate }}'))
    fout('mutatiebewijs moet zijn eigen bewaakte kandidaat-ingang gebruiken');
  return fouten;
}
module.exports = { controleer, bereikt, verplichteStap, uitzondering };
