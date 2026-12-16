'use strict';

// Het bron- en loggebonden rapportcontract. Geen controle-uitvoering of slotverwerving.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const slots = require('./voorbereidingsslot');

const hash = waarde => crypto.createHash('sha256').update(
  Buffer.isBuffer(waarde) ? waarde : JSON.stringify(waarde)).digest('hex');
const git = (root, args) => execFileSync('git', args, {
  cwd: root, encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe']
}).trim();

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
      .filter(([k]) => k !== slots.OMGEVING && /^(NODE_|RTG_|CI$)/.test(k)).sort(([a], [b]) => a.localeCompare(b)))) };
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

function controleer(rapport, nu, stappen, map) {
  if (!rapport || rapport.formaat !== 'rtg-pr-voorbereiding-v1' || rapport.stand !== 'VOORBEREID')
    throw new Error('Geen voltooide, geslaagde voorbereiding.');
  const { rapportHash, ...inhoud } = rapport;
  if (rapportHash !== hash(inhoud)) throw new Error('Voorbereidingsrapport is gewijzigd.');
  if (hash(rapport.kandidaat) !== hash(nu) || rapport.planHash !== hash(stappen))
    throw new Error('Voorbereiding hoort bij een andere kandidaat, omgeving of controleset.');
  if (!stappen.length || rapport.stappen.length !== stappen.length)
    throw new Error('Voorbereiding mist verplichte controles.');
  stappen.forEach((s, i) => {
    const r = rapport.stappen[i];
    if (r.id !== s.id || r.stand !== 'GESLAAGD' || r.exitcode !== 0 || r.signaal || r.fout)
      throw new Error('Controle ontbreekt of is niet geslaagd: ' + s.id);
    const log = path.join(map, rapport.ronde, s.id + '.log');
    if (!/^[a-f0-9-]{36}$/.test(rapport.ronde) || hash(fs.readFileSync(log)) !== r.logHash)
      throw new Error('Uitvoer ontbreekt of is gewijzigd: ' + s.id);
  });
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

module.exports = { hash, git, kandidaat, zelfde, schrijf, controleer, bewaard };
