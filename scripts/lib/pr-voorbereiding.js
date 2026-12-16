'use strict';

// Uitvoering van de bestaande PR-voorpoort. Dit rapport is voorbereiding,
// geen vervanging van het server-authoritaire merge- of productiebewijs.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync, spawn } = require('node:child_process');
const slots = require('./voorbereidingsslot');

const STAPPEN = Object.freeze([
  { fase: 'bron', id: 'ci-contract', script: 'scripts/ci-keten.js' },
  { fase: 'bron', id: 'documentfitness', script: 'scripts/document-fitness.js' },
  { fase: 'bron', id: 'releaseketen', script: 'scripts/releaseketenwacht.js' },
  { fase: 'bron', id: 'credential-inventaris', script: 'scripts/codecredentials.js', args: ['--inventaris'] },
  { fase: 'bron', id: 'geheimen', script: 'scripts/geheimen.js' },
  { fase: 'bron', id: 'normbasis', script: 'scripts/normbasis.js', args: ['--tegen', 'origin/main'] },
  { fase: 'bron', id: 'normverval', script: 'scripts/normverval.js' },
  { fase: 'bron', id: 'delta', script: 'scripts/deltapoort.js', args: ['--toon'] },
  { fase: 'bron', id: 'ast', script: 'scripts/ast-scan.js' },
  { fase: 'bron', id: 'wetten-bron', script: 'scripts/wetten.js', args: ['--broncontrole'] },
  { fase: 'bron', id: 'gezag', script: 'scripts/gezag.js' },
  { fase: 'bron', id: 'envelopvelden', script: 'scripts/envelopvelden.js' },
  { fase: 'bron', id: 'overleving-ijking', script: 'scripts/overleving.js', args: ['--zelfijking'] },
  { fase: 'bron', id: 'overleving', script: 'scripts/overleving.js', args: ['--controle'] },
  { fase: 'bron', id: 'schermfunctie', script: 'scripts/schermfunctie.js', args: ['--controle'] },
  { fase: 'bron', id: 'ontwerpsysteem', script: 'scripts/ontwerpsysteem.js', args: ['--controle'] },
  { fase: 'bron', id: 'huisregels', script: 'scripts/check.js' },
  { id: 'registers', script: 'scripts/registerklopt.js', fase: 'uitvoering' }
].map(s => Object.freeze({ ...s, args: Object.freeze(s.args || []) })));
const hash = waarde => crypto.createHash('sha256').update(
  Buffer.isBuffer(waarde) ? waarde : JSON.stringify(waarde)).digest('hex');
const git = (root, args) => execFileSync('git', args, {
  cwd: root, encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe']
}).trim();

function kandidaat(root) {
  if (git(root, ['status', '--porcelain', '--untracked-files=all'])) {
    throw new Error('Kandidaat is niet schoon; leg bron en registers eerst vast.');
  }
  let basis = null;
  try { basis = git(root, ['rev-parse', '--verify', 'refs/remotes/origin/main']); }
  catch (e) { /* Een lokale fixture kan zonder remote bestaan; null is expliciet. */ }
  const installatie = path.join(root, 'node_modules', '.package-lock.json');
  return { commit: git(root, ['rev-parse', 'HEAD']), boom: git(root, ['rev-parse', 'HEAD^{tree}']), basis,
    node: process.version, platform: process.platform, arch: process.arch,
    meetdag: new Date().toISOString().slice(0, 10), tijdzone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    installatie: fs.existsSync(installatie) ? hash(fs.readFileSync(installatie)) : null,
    // Waarden kunnen geheimen bevatten: uitsluitend een hash opslaan.
    omgeving: hash(Object.fromEntries(Object.entries(process.env)
      .filter(([k]) => /^(NODE_|RTG_|CI$)/.test(k)).sort(([a], [b]) => a.localeCompare(b)))) };
}

function zelfde(root, verwacht) {
  if (hash(kandidaat(root)) !== hash(verwacht)) throw new Error('Kandidaat veranderde tijdens de voorbereiding.');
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

function proces(root, stap, log, timeoutMs, signaal) {
  return new Promise(resolve => {
    const fd = fs.openSync(log, 'wx', 0o600);
    let kind, fout = null, verlopen = false;
    const stop = () => {
      verlopen = true;
      try {
        if (process.platform !== 'win32') process.kill(-kind.pid, 'SIGKILL');
        else kind.kill('SIGKILL');
      } catch (e) { if (e.code !== 'ESRCH') fout = e.message; }
    };
    const tijdgrens = AbortSignal.timeout(timeoutMs);
    const grens = signaal ? AbortSignal.any([tijdgrens, signaal]) : tijdgrens;
    if (grens.aborted) {
      fs.closeSync(fd);
      resolve({ exitcode: null, signaal: null, fout: 'voorbereiding onderbroken', logHash: hash(fs.readFileSync(log)) });
      return;
    }
    try {
      kind = spawn(process.execPath, [stap.script, ...stap.args], {
        cwd: root, env: process.env, detached: process.platform !== 'win32',
        stdio: ['ignore', fd, fd]
      });
      grens.addEventListener('abort', stop, { once: true });
      kind.on('error', e => { fout = e.message; });
      kind.on('close', (exitcode, signaal) => {
        grens.removeEventListener('abort', stop);
        fs.closeSync(fd);
        resolve({ exitcode, signaal, fout: verlopen ? (tijdgrens.aborted
          ? 'controle overschreed haar tijdsgrens' : 'voorbereiding onderbroken') : fout,
          logHash: hash(fs.readFileSync(log)) });
      });
    } catch (e) {
      fs.closeSync(fd);
      resolve({ exitcode: null, signaal: null, fout: e.message, logHash: hash(fs.readFileSync(log)) });
    }
  });
}

async function uitvoeren(root, opties = {}) {
  const stappen = opties.stappen || STAPPEN;
  if (!stappen.length || new Set(stappen.map(s => s.id)).size !== stappen.length ||
      stappen.some(s => !/^[a-z0-9-]+$/.test(s.id) || !Array.isArray(s.args) ||
        !['bron', 'uitvoering'].includes(s.fase)) ||
      stappen.some((s, i) => s.fase === 'bron' &&
        stappen.slice(0, i).some(v => v.fase === 'uitvoering')))
    throw new Error('Leeg of ongeldig voorbereidingsplan.');
  const gemeenschappelijk = path.resolve(root, git(root, ['rev-parse', '--git-common-dir']));
  const slot = path.join(gemeenschappelijk, 'rtg-pr-voorbereiding.lock');
  const vrijRepo = slots.neem(slot, root);
  let vrijHost;
  try {
    const bron = kandidaat(root);
    const map = path.join(root, '.release', 'pr-voorbereiding');
    fs.mkdirSync(map, { recursive: true, mode: 0o700 });
    const pad = path.join(map, 'rapport.json');
    if (!opties.opnieuw && fs.existsSync(pad)) {
      const oud = JSON.parse(fs.readFileSync(pad, 'utf8'));
      if (hash(oud.kandidaat) === hash(bron) && oud.planHash === hash(stappen)) {
        if (oud.stand !== 'VOORBEREID') throw new Error('Deze kandidaat is al onderzocht en niet gereed; herstel de oorzaak of kies bewust --opnieuw.');
        controleer(oud, bron, stappen, map);
        return { ...oud, hergebruikt: true, rapportPad: pad };
      }
    }
    // Alleen uitvoering kost het hostslot; geldig hergebruik blijft goedkoop.
    // De expliciete padoptie is voor geïsoleerde fixtures; de CLI gebruikt hostpad().
    vrijHost = slots.neem(opties.hostslot || slots.hostpad(), root);
    const rapport = { formaat: 'rtg-pr-voorbereiding-v1', ronde: crypto.randomUUID(),
      kandidaat: bron, planHash: hash(stappen), stand: 'BEZIG',
      gestart: new Date().toISOString(), stappen: [] };
    const rondemap = path.join(map, rapport.ronde);
    fs.mkdirSync(rondemap, { mode: 0o700 });
    const bewaren = () => {
      const { rapportHash: oud, ...inhoud } = rapport;
      rapport.rapportHash = hash(inhoud);
      schrijf(pad, rapport);
    };
    bewaren();
    for (const stap of stappen) {
      if (opties.signaal?.aborted) { rapport.stand = 'ONDERBROKEN'; break; }
      // Verzamel alle onafhankelijke bronfouten, maar start nooit uitvoerende
      // proeven op een bron waarvan een vooraf controleerbare regel al faalt.
      if (stap.fase === 'uitvoering' && rapport.stappen.some(s => s.stand !== 'GESLAAGD')) {
        rapport.stand = 'GEZAKT';
        rapport.geblokkeerdVanaf = stap.id;
        break;
      }
      try { zelfde(root, bron); }
      catch (e) { rapport.stand = 'ONGELDIG'; rapport.fout = e.message; break; }
      if (opties.meld) opties.meld(stap.id);
      const gestart = Date.now();
      const uit = await proces(root, stap, path.join(rondemap, stap.id + '.log'),
        opties.timeoutMs || 20 * 60 * 1000, opties.signaal);
      rapport.stappen.push({ id: stap.id, ...uit, duurMs: Date.now() - gestart,
        stand: uit.exitcode === 0 && !uit.signaal && !uit.fout ? 'GESLAAGD' : 'GEZAKT' });
      try { zelfde(root, bron); }
      catch (e) { rapport.stand = 'ONGELDIG'; rapport.fout = e.message; }
      bewaren();
      if (opties.signaal?.aborted) rapport.stand = 'ONDERBROKEN';
      if (['ONGELDIG', 'ONDERBROKEN'].includes(rapport.stand)) break;
      // Onafhankelijke fouten verzamelen; geen herstart na de eerste fout.
    }
    if (rapport.stand === 'BEZIG') rapport.stand = rapport.stappen.every(s => s.stand === 'GESLAAGD')
      ? 'VOORBEREID' : 'GEZAKT';
    rapport.afgerond = new Date().toISOString();
    bewaren();
    return { ...rapport, hergebruikt: false, rapportPad: pad };
  } finally {
    try { if (vrijHost) vrijHost(); }
    finally { vrijRepo(); }
  }
}

module.exports = { STAPPEN, kandidaat, controleer, uitvoeren, hash };
