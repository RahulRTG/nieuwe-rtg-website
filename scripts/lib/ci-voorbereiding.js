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
  'identity-key-service.yml': { candidate: '${{ github.sha }}' },
  'desktop-standard.yml': { candidate: '${{ github.sha }}' },
  'codeql.yml': { candidate: '${{ github.sha }}' },
  'kwalificatie-lokaal.yml': { candidate: '${{ github.sha }}' },
  'release-image.yml': { candidate: '${{ github.sha }}' },
  'release-native.yml': { candidate: '${{ github.sha }}', condition: "inputs.mode != 'rollback'", rollback: true },
  'mutationproof.yml': { candidate: '${{ inputs.candidate }}', uitslagen: ['aggregate'] },
  'ronde.yml': { candidate: "${{ inputs.scope != 'full' && inputs.candidate || github.sha }}",
    condition: "inputs.scope != 'mutationproof'", uitslagen: ['output-aggregate', 'registers-pr', 'mutationproof'] },
  'wacht.yml': { candidate: '${{ github.sha }}',
    condition: "github.event.schedule != '41 7 1 * *' && contains(fromJSON('[\"\", \"alles\", \"browser\"]'), inputs.onderdeel || '')",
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
  "live-monitor.yml:*": "72ae90f8f84b05d9ad9fb954861cce1431dd9858848b9902defef701358bb48e",
  "pages.yml:*": "b54be26fb75ad05672ddb680870f492be720737c0cf816962b7cf4e8bdd33b69",
  "takken.yml:*": "34e8e5562a7769bfa8b5f5ba3ebbecc67559a7ac5f75265f8a7f3d0004a730f5",
  "ci.yml:incremental": "79f0e05c85a757ae6c09980fc6500bf92ab6a1a1d67166a5453e8097eb3c08b8",
  "ci.yml:test": "ea708292c86415fc743359dfc4a30918690fda12f1a088c2246cd8c383155876",
  "ci.yml:calibration": "57244555fe00ced56fd52d7e0470a57cf53afe313dc75dafac5767cc04e0e764",
  "ci.yml:gewichtvoorstel": "bc797ae873636d1fa682ea2260bb37940850e017a1cbb2081064ca47919c5d7d",
  "mutationproof.yml:aggregate": "265e7154cf1777c05407de47de25e0d007f0abd0615cb37b7f3cb55ce3a302c5",
  "ronde.yml:output-aggregate": "8961fa64e0f240b133cae84df24f3126e7adbf5987d058faaf3f5fa8588e4765",
  "ronde.yml:registers-pr": "cef7848874f6ef305fbc9bcac0ce036ea185c03e8796284489cb6993afb9cd29",
  "wacht.yml:runtime": "60402cca1af9b824086d04e17659bb0b0a9dee3cf8475be51eac2ba8a58f171e",
  "wacht.yml:wet": "b6fc2afe3dc732686bb7d95eb0af16d2b9a3886276d5467ad848651cfe4aaa45"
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
    const oproep = W.ontleed(tekst).on?.workflow_call;
    if (oproep?.inputs?.doel?.default !== 'voorbereiding' ||
        oproep?.outputs?.rapport_hash?.value !== '${{ jobs.bron.outputs.rapport_hash }}' ||
        job?.outputs?.rapport_hash !== '${{ steps.bewijs.outputs.rapport_hash }}' ||
        job?.env?.VOORBEREIDING_DOEL !== '${{ inputs.doel }}')
      fout('voorbereidingsdoel en gecontroleerde rapportoverdracht zijn niet vast gebonden');
    if (Object.keys(jobs).join(',') !== 'bron') fout('alleen de bronjob is toegestaan in deze gedeelde poort');
    const laden = "[[ \"$POORT_SHA\" =~ ^[0-9a-f]{40}$ ]]\nmkdir -p \"$RUNNER_TEMP/rtg-bronpoort/scripts/lib\"\nfor bestand in scripts/voorbereidingsbewijs.js scripts/lib/pr-voorbereiding.js scripts/lib/voorbereidingsslot.js scripts/lib/voorbereidingsrapport.js server/lib/canonieke-json.js; do\n  mkdir -p \"$RUNNER_TEMP/rtg-bronpoort/$(dirname \"$bestand\")\"\n  git show \"$POORT_SHA:$bestand\" > \"$RUNNER_TEMP/rtg-bronpoort/$bestand\"\ndone\nnode \"$RUNNER_TEMP/rtg-bronpoort/scripts/voorbereidingsbewijs.js\" --protocol \"$GITHUB_WORKSPACE\"";
    const opdrachten = [
      s => s.run === '[[ "$CANDIDATE_SHA" =~ ^[0-9a-f]{40}$ ]]',
      s => s.uses?.startsWith('actions/checkout@'),
      s => s.uses?.startsWith('actions/setup-node@') && s.with?.['node-version-file'] === '.nvmrc',
      s => s.run === 'test "$(git rev-parse HEAD)" = "$CANDIDATE_SHA"',
      s => s.run === laden,
      s => s.run === 'npm ci',
      s => s.run === 'node scripts/pr-ready.js --voorbereiding --bron --doel="$VOORBEREIDING_DOEL"',
      s => s.run === 'node "$RUNNER_TEMP/rtg-bronpoort/scripts/voorbereidingsbewijs.js" --controle "$GITHUB_WORKSPACE" "$VOORBEREIDING_DOEL"' && s.id === 'bewijs',
      s => s.run === 'npm audit --audit-level=high',
      s => s.uses?.startsWith('actions/dependency-review-action@'),
      s => s.uses?.startsWith('actions/upload-artifact@') &&
        s.with?.name === 'bronvoorbereiding-${{ inputs.label }}-${{ inputs.candidate }}-${{ github.run_id }}-${{ github.run_attempt }}' &&
        s.with?.path === '.release/pr-voorbereiding/'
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
      'node scripts/pr-ready.js --voorbereiding --bron --doel="$VOORBEREIDING_DOEL"', 'npm audit --audit-level=high'])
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
    const verwachtDoel = naam === 'ronde.yml' ? "${{ inputs.scope == 'performance' && 'prestatiebewijs' || 'voorbereiding' }}" : undefined;
    if (job?.with?.doel !== verwachtDoel) fout('producentdoel is buiten de vaste performance-ingang gezet');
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
  if (naam === 'ronde.yml') {
    // De volledige beoordeelde job en scopegraaf vormen het producentcontract.
    // Een extra stap, omgeving of consument vraagt opnieuw inhoudelijke review.
    const afdruk = waarde => createHash('sha256').update(JSON.stringify(waarde)).digest('hex');
    const voorwaarden = Object.entries(jobs).filter(([id]) => id !== 'voorbereiding')
      .map(([id, job]) => [id, job.if || '']);
    if (afdruk(voorwaarden) !== '146e6d1aaa629b37c9d55166d6c62be8e1ed44491230941523de8267dafedc72')
      fout('gewijzigde job/scope kan de producentvoorbereiding gebruiken');
    if (afdruk(jobs['performance-debt']) !== 'ed814ba00ae6e461f0dc71f109c9620386b7ce4add4411e0bf8b9b47bb067d00')
      fout('performanceproducent wijkt af van het beoordeelde meet- en bewijscontract');
  }
  if (naam === 'ronde.yml' && (jobs.mutationproof?.uses !== './.github/workflows/mutationproof.yml' ||
      jobs.mutationproof.with?.candidate !== '${{ inputs.candidate }}'))
    fout('mutatiebewijs moet zijn eigen bewaakte kandidaat-ingang gebruiken');
  return fouten;
}
module.exports = { controleer, bereikt, verplichteStap, uitzondering };
