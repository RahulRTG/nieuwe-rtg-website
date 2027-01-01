'use strict';

// Het bron- en loggebonden rapportcontract. Geen controle-uitvoering of slotverwerving.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const slots = require('./voorbereidingsslot');
const canoniek = require('../../server/lib/canonieke-json');

const hash = waarde => crypto.createHash('sha256').update(
  Buffer.isBuffer(waarde) ? waarde : JSON.stringify(waarde)).digest('hex');
const git = (root, args) => execFileSync('git', args, {
  cwd: root, encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe']
}).trim();

// Uitsluitend deze beoordeelde schuldobjecten mogen op hun eigen producent
// wachten. Dit zijn inhoudsidentiteiten, geen nieuwe prestatienormen.
const PRODUCENT = Object.freeze({ doel: 'prestatiebewijs', naam: 'performance-debt',
  script: 'scripts/beproeving.js', versie: 1 });
const SCHULDEN = new Set([
  'e37a5ade87d26498ad272fa92ade314814799064c6bab2c36cdd061e7bffdacf',
  '9edb97e39f4047a2a7ef331167180c754fc615068eb56c4091f2fcf38c2dda99',
  '2eb6806415452d6081c4956d49b00ecba35b0f4fee0a15ddfd75878d80a059ae'
]);
const schuldHash = n => hash(Buffer.from(canoniek(n)));
const producentPlanHash = stappen => hash({ producent: PRODUCENT, stappen });
function herkomst(env = process.env) {
  const uit = { repository: env.GITHUB_REPOSITORY, run: env.GITHUB_RUN_ID,
    attempt: env.GITHUB_RUN_ATTEMPT, workflow: env.GITHUB_WORKFLOW_REF,
    workflowCommit: env.GITHUB_WORKFLOW_SHA };
  if (env.CI !== 'true' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
      !/^[\w.-]+\/[\w.-]+$/.test(uit.repository || '') ||
      !/^\d+$/.test(uit.run || '') || !/^[1-9]\d*$/.test(uit.attempt || '') ||
      !/^[a-f0-9]{40}$/.test(uit.workflowCommit || '') ||
      !String(uit.workflow || '').startsWith(uit.repository + '/.github/workflows/ronde.yml@'))
    throw new Error('Producentbewijs vereist de vaste ronde-workflow en volledige runherkomst.');
  return uit;
}
function afhankelijkheden(verval, normBytes, dag) {
  const norm = JSON.parse(normBytes.toString());
  if (verval?.formaat !== 'rtg-normverval-v1' || verval.normHash !== hash(normBytes) ||
      verval.meetdag !== dag || !/^[a-f0-9]{40}$/.test(verval.basis || '') || !Array.isArray(verval.fouten))
    throw new Error('Normverval mist volledig, brongebonden producentbewijs.');
  const toegewezen = (norm.notities || []).filter(n => n?.soort === 'schuld' &&
    ['p99Ms', 'eventLoopP99Ms'].includes(n.sleutel));
  if (toegewezen.length !== SCHULDEN.size || toegewezen.some(n => !SCHULDEN.has(schuldHash(n))) ||
      new Set(toegewezen.map(schuldHash)).size !== SCHULDEN.size)
    throw new Error('De drie beoordeelde schuldobjecten zijn gewijzigd of onvolledig.');
  const open = toegewezen.filter(n => n.vervalt < dag && norm.prestatie?.[n.sleutel] > n.van);
  if (new Set(open.map(schuldHash)).size !== open.length || open.some(n => !SCHULDEN.has(schuldHash(n))) ||
      verval.fouten.length !== open.length)
    throw new Error('Andere of onbekende normschuld blokkeert de producent.');
  return open.map(n => {
    const id = schuldHash(n), fouten = verval.fouten.filter(f => f.code === 'VERLOPEN_SCHULD' &&
      f.schuld && schuldHash(f.schuld.notitie) === id);
    const nu = norm.prestatie[n.sleutel];
    if (fouten.length !== 1 || fouten[0].schuld.richting !== 'omlaag' ||
        fouten[0].schuld.nu !== nu || !Number.isFinite(nu) || norm.meters?.[n.sleutel] !== undefined)
      throw new Error('Normschuld heeft geen exact passende producentafhankelijkheid.');
    return { id, sleutel: n.sleutel, van: n.van, nu, vervalt: n.vervalt, stand: 'ROOD_WACHT_OP_METING' };
  });
}

function producentUitkomst(root, map, dag, exitcode) {
  const bytes = fs.readFileSync(path.join(map, 'normverval.log.json'));
  const open = afhankelijkheden(JSON.parse(bytes), fs.readFileSync(path.join(root, 'NORM.json')), dag);
  if (exitcode !== (open.length ? 1 : 0)) throw new Error('Normverval-exit past niet bij alle bevindingen.');
  return { open, bewijsHash: hash(bytes), stand: open.length ? 'ROOD_WACHT_OP_METING' : 'GESLAAGD' };
}

function kandidaat(root, opties = {}) {
  let releaseBewijs;
  if (opties.release === true) {
    // De productie-eigenaar kent precies één getrackte bewijsuitzondering.
    // Ook die bytes blijven tijdens deze ronde onveranderlijk gebonden.
    require('./productie-vrijgave').eisSchoneReleasebron(root);
    const suite = path.join(root, 'SUITE.json');
    if (!fs.existsSync(suite) || !fs.lstatSync(suite).isFile())
      throw new Error('Releasevoorbereiding vereist een gewoon SUITE.json-bestand.');
    releaseBewijs = { 'SUITE.json': hash(fs.readFileSync(suite)) };
  } else if (git(root, ['status', '--porcelain', '--untracked-files=all'])) {
    throw new Error('Kandidaat is niet schoon; leg bron en registers eerst vast.');
  }
  let basis = null;
  try { basis = git(root, ['rev-parse', '--verify', 'refs/remotes/origin/main']); }
  catch (e) { /* Een lokale fixture kan zonder remote bestaan; null is expliciet. */ }
  const installatie = path.join(root, 'node_modules', '.package-lock.json');
  return { commit: git(root, ['rev-parse', 'HEAD']), boom: git(root, ['rev-parse', 'HEAD^{tree}']), basis,
    ...(releaseBewijs ? { releaseBewijs } : {}),
    node: process.version, platform: process.platform, arch: process.arch,
    meetdag: new Date().toISOString().slice(0, 10), tijdzone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    installatie: fs.existsSync(installatie) ? hash(fs.readFileSync(installatie)) : null,
    // Waarden kunnen geheimen bevatten: uitsluitend een hash opslaan.
    omgeving: hash(Object.fromEntries(Object.entries(process.env)
      .filter(([k]) => k !== slots.OMGEVING && /^(NODE_|RTG_|CI$|PATH$)/.test(k)).sort(([a], [b]) => a.localeCompare(b)))) };
}

function zelfde(root, verwacht) {
  if (hash(kandidaat(root, { release: !!verwacht.releaseBewijs })) !== hash(verwacht))
    throw new Error('Kandidaat veranderde tijdens de voorbereiding.');
}

function schrijf(pad, rapport) {
  const tmp = pad + '.' + crypto.randomUUID();
  fs.writeFileSync(tmp, JSON.stringify(rapport, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  fs.renameSync(tmp, pad);
}

function controleerInhoud(rapport, nu, stappen, map, planHash) {
  const { rapportHash, ...inhoud } = rapport;
  if (rapportHash !== hash(inhoud)) throw new Error('Voorbereidingsrapport is gewijzigd.');
  if (hash(rapport.kandidaat) !== hash(nu) || rapport.planHash !== planHash)
    throw new Error('Voorbereiding hoort bij een andere kandidaat, omgeving of controleset.');
  if (!stappen.length || rapport.stappen.length !== stappen.length || !/^[a-f0-9-]{36}$/.test(rapport.ronde))
    throw new Error('Voorbereiding mist verplichte controles.');
  stappen.forEach((s, i) => {
    const r = rapport.stappen[i], log = path.join(map, rapport.ronde, s.id + '.log');
    if (r.id !== s.id || hash(fs.readFileSync(log)) !== r.logHash)
      throw new Error('Uitvoer ontbreekt of is gewijzigd: ' + s.id);
  });
}
function geslaagd(r) { return r.stand === 'GESLAAGD' && r.exitcode === 0 && !r.signaal && !r.fout; }
function controleer(rapport, nu, stappen, map) {
  if (!rapport || rapport.formaat !== 'rtg-pr-voorbereiding-v1' || rapport.stand !== 'VOORBEREID' ||
      rapport.doel || rapport.producent || rapport.openAfhankelijkheden)
    throw new Error('Geen voltooide, geslaagde voorbereiding.');
  controleerInhoud(rapport, nu, stappen, map, hash(stappen));
  if (!rapport.stappen.every(geslaagd)) throw new Error('Controle ontbreekt of is niet geslaagd.');
  return rapport;
}
function controleerProducent(rapport, nu, stappen, map, normBytes) {
  if (!rapport || rapport.formaat !== 'rtg-pr-voorbereiding-v2' || rapport.stand !== 'PRODUCENT_GEREED' ||
      rapport.doel !== PRODUCENT.doel || hash(rapport.producent) !== hash(PRODUCENT) ||
      rapport.normHash !== hash(normBytes)) throw new Error('Geen geldige producentvoorbereiding.');
  controleerInhoud(rapport, nu, stappen, map, producentPlanHash(stappen));
  const vervalBytes = fs.readFileSync(path.join(map, rapport.ronde, 'normverval.log.json'));
  const open = afhankelijkheden(JSON.parse(vervalBytes), normBytes, nu.meetdag);
  if (hash(open) !== hash(rapport.openAfhankelijkheden)) throw new Error('Producentafhankelijkheden zijn gewijzigd.');
  for (const r of rapport.stappen) {
    if (r.id === 'normverval' && (r.bewijsHash !== hash(vervalBytes) ||
        (open.length ? r.stand !== 'ROOD_WACHT_OP_METING' || r.exitcode !== 1 || r.signaal || r.fout : !geslaagd(r))))
      throw new Error('Normverval is niet volledig beoordeeld.');
    if (r.id !== 'normverval' && !geslaagd(r)) throw new Error('Broncontrole blokkeert producent: ' + r.id);
  }
  return rapport;
}

function bewaard(root, stappen, bron, opnieuw) {
  if (opnieuw) return null;
  const map = path.join(root, '.release', 'pr-voorbereiding');
  for (const naam of ['rapport.json', 'bron-rapport.json']) {
    const pad = path.join(map, naam);
    if (!fs.existsSync(pad)) continue;
    const oud = JSON.parse(fs.readFileSync(pad, 'utf8'));
    if (hash(oud.kandidaat) !== hash(bron) || oud.planHash !== hash(stappen)) continue;
    if (oud.stand === 'BEZIG') throw new Error('Er is al een voorbereiding actief of onderbroken; inspecteer het bestaande rapport.');
    if (oud.stand !== 'VOORBEREID') throw new Error('Deze kandidaat is al onderzocht en niet gereed; herstel de oorzaak of kies bewust --opnieuw.');
    controleer(oud, bron, stappen, map);
    return { ...oud, hergebruikt: true, rapportPad: pad };
  }
  return null;
}

module.exports = { hash, git, kandidaat, zelfde, schrijf, controleer, bewaard, PRODUCENT,
  schuldHash, producentPlanHash, herkomst, afhankelijkheden, producentUitkomst, controleerProducent };
