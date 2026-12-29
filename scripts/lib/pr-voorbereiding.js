'use strict';

// Uitvoering van de bestaande PR-voorpoort. Dit rapport is voorbereiding,
// geen vervanging van het server-authoritaire merge- of productiebewijs.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const R = require('./voorbereidingsrapport');
const { hash, git, kandidaat, zelfde, schrijf, controleer, bewaard } = R;
const slots = require('./voorbereidingsslot');

const STAPPEN = Object.freeze([
  { fase: 'bron', id: 'cure-inspectie', script: 'scripts/codearchitect.js', args: ['verify-candidate'] },
  { fase: 'bron', id: 'ci-contract', script: 'scripts/ci-keten.js' },
  { fase: 'bron', id: 'documentfitness', script: 'scripts/document-fitness.js' },
  { fase: 'bron', id: 'releaseketen', script: 'scripts/releaseketenwacht.js' },
  { fase: 'bron', id: 'credential-inventaris', script: 'scripts/codecredentials.js', args: ['--inventaris'] },
  { fase: 'bron', id: 'geheimen', script: 'scripts/geheimen.js' },
  { fase: 'bron', id: 'securityos-inventaris', script: 'scripts/securityos.js', args: ['--controle'] },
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
const PRODUCENT_STAPPEN = Object.freeze(STAPPEN.filter(s => s.fase === 'bron').map(s =>
  s.id === 'normverval' ? Object.freeze({ ...s, args: Object.freeze(['--rapport']) }) : s));

async function proces(root, stap, log, timeoutMs, signaal) {
  const fd = fs.openSync(log, 'wx', 0o600);
  try {
    const uit = await slots.proces(process.execPath, [stap.script, ...stap.args, ...(stap.id === 'normverval' && stap.args.includes('--rapport') ? [log + '.json'] : [])], {
      cwd: root, stdio: ['ignore', fd, fd], timeout: timeoutMs, signaal
    });
    return { exitcode: uit.status, signaal: uit.signal, fout: uit.error?.message || null,
      logHash: hash(fs.readFileSync(log)) };
  } finally { fs.closeSync(fd); }
}

async function bronpoort(root, opties = {}) {
  if (opties.doel && opties.doel !== 'voorbereiding') throw new Error('Bronpoort accepteert geen producentdoel.');
  const uit = await uitvoeren(root, { ...opties, stappen: (opties.stappen || STAPPEN).filter(s => s.fase === 'bron') });
  if (uit.stand !== 'VOORBEREID') throw new Error(uit.fout || 'Bronpoort is niet geslaagd: ' + uit.rapportPad);
  return uit;
}

function alGecontroleerd(rapport, script, args, omgeving = {}) {
  return rapport.stand === 'VOORBEREID' && !rapport.doel && !rapport.openAfhankelijkheden && Object.entries(omgeving).every(([k, v]) => process.env[k] === String(v)) &&
    STAPPEN.some(s => s.fase === 'bron' && s.script === script && hash(s.args) === hash(args) &&
      rapport.stappen.some(r => r.id === s.id && r.stand === 'GESLAAGD'));
}

async function uitvoeren(root, opties = {}) {
  const doel = opties.doel || 'voorbereiding', producent = doel === R.PRODUCENT.doel;
  if (!['voorbereiding', R.PRODUCENT.doel].includes(doel)) throw new Error('Onbekend voorbereidingsdoel.');
  const stappen = opties.stappen || (producent ? PRODUCENT_STAPPEN : STAPPEN);
  if (producent && (opties.release || hash(stappen) !== hash(PRODUCENT_STAPPEN)))
    throw new Error('Producent vereist de volledige vaste bronlijst.');
  const herkomst = producent ? R.herkomst() : null;
  if (!stappen.length || new Set(stappen.map(s => s.id)).size !== stappen.length ||
      stappen.some(s => !/^[a-z0-9-]+$/.test(s.id) || !Array.isArray(s.args) ||
        !['bron', 'uitvoering'].includes(s.fase)) ||
      stappen.some((s, i) => s.fase === 'bron' &&
        stappen.slice(0, i).some(v => v.fase === 'uitvoering')))
    throw new Error('Leeg of ongeldig voorbereidingsplan.');
  const bron = kandidaat(root, { release: opties.release === true });
  if (producent && !opties.opnieuw && fs.existsSync(path.join(root, '.release/pr-voorbereiding/rapport.json'))) {
    const oud = JSON.parse(fs.readFileSync(path.join(root, '.release/pr-voorbereiding/rapport.json')));
    if (oud.doel === doel && hash(oud.kandidaat) === hash(bron))
      throw new Error('Producentvoorbereiding is al onderzocht; inspecteer het rapport en kies bewust --opnieuw.');
  }
  const klaar = producent ? null : bewaard(root, stappen, bron, opties.opnieuw);
  if (klaar) return klaar; // bewijs lezen vraagt geen uitvoeringsslot
  return slots.metHost(root, async () => {
    const gemeenschappelijk = path.resolve(root, git(root, ['rev-parse', '--git-common-dir']));
    const vrijRepo = slots.neem(path.join(gemeenschappelijk, 'rtg-pr-voorbereiding.lock'), root);
    try {
      zelfde(root, bron);
      const map = path.join(root, '.release', 'pr-voorbereiding');
      fs.mkdirSync(map, { recursive: true, mode: 0o700 });
      const pad = path.join(map, 'rapport.json');
      const bronnen = stappen.filter(s => s.fase === 'bron');
      const eerder = !producent && bronnen.length && bronnen.length < stappen.length
        ? bewaard(root, bronnen, bron, opties.opnieuw) : null;
      const rapport = { formaat: 'rtg-pr-voorbereiding-v1', ronde: crypto.randomUUID(),
        kandidaat: bron, planHash: hash(stappen), stand: 'BEZIG',
        gestart: new Date().toISOString(), stappen: [] };
      if (producent) Object.assign(rapport, { formaat: 'rtg-pr-voorbereiding-v2', doel,
        producent: R.PRODUCENT, herkomst, normHash: hash(fs.readFileSync(path.join(root, 'NORM.json'))),
        planHash: R.producentPlanHash(stappen), openAfhankelijkheden: [] });
      const rondemap = path.join(map, rapport.ronde);
      fs.mkdirSync(rondemap, { mode: 0o700 });
      if (eerder) {
        for (const stap of eerder.stappen) {
          fs.copyFileSync(path.join(map, eerder.ronde, stap.id + '.log'), path.join(rondemap, stap.id + '.log'));
          rapport.stappen.push({ ...stap });
        }
      }
      const bewaren = () => {
        const { rapportHash: oud, ...inhoud } = rapport;
        rapport.rapportHash = hash(inhoud);
        schrijf(pad, rapport);
        if (!producent && bronnen.length && rapport.stand !== 'ONGELDIG' &&
            rapport.stappen.length >= bronnen.length && rapport.stappen.slice(0, bronnen.length).every(s => s.stand === 'GESLAAGD')) {
          const deel = { ...rapport, planHash: hash(bronnen), stand: 'VOORBEREID',
            stappen: rapport.stappen.slice(0, bronnen.length) };
          delete deel.rapportHash;
          delete deel.geblokkeerdVanaf;
          delete deel.fout;
          deel.rapportHash = hash(deel);
          schrijf(path.join(map, 'bron-rapport.json'), deel);
        }
      };
      bewaren();
      for (const stap of stappen.slice(rapport.stappen.length)) {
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
        if (producent && stap.id === 'normverval' && !uit.signaal && !uit.fout && [0, 1].includes(uit.exitcode)) {
          try {
            const { open, ...resultaat } = R.producentUitkomst(root, rondemap, bron.meetdag, uit.exitcode);
            rapport.openAfhankelijkheden = open;
            Object.assign(rapport.stappen.at(-1), resultaat);
          } catch (e) { rapport.stappen.at(-1).fout = e.message; rapport.stappen.at(-1).stand = 'GEZAKT'; }
        }
        try { zelfde(root, bron); }
        catch (e) { rapport.stand = 'ONGELDIG'; rapport.fout = e.message; }
        bewaren();
        if (opties.signaal?.aborted) rapport.stand = 'ONDERBROKEN';
        if (['ONGELDIG', 'ONDERBROKEN'].includes(rapport.stand)) break;
        // Onafhankelijke fouten verzamelen; geen herstart na de eerste fout.
      }
      if (rapport.stand === 'BEZIG') rapport.stand = rapport.stappen.every(s => s.stand === 'GESLAAGD' ||
        (producent && s.id === 'normverval' && s.stand === 'ROOD_WACHT_OP_METING'))
        ? (producent ? 'PRODUCENT_GEREED' : 'VOORBEREID') : 'GEZAKT';
      rapport.afgerond = new Date().toISOString();
      bewaren();
      if (!producent && bronnen.length === stappen.length) schrijf(path.join(map, 'bron-rapport.json'), rapport);
      return { ...rapport, hergebruikt: false, rapportPad: pad };
    } finally { vrijRepo(); }
  }, { hostslot: opties.hostslot });
}

module.exports = { STAPPEN, PRODUCENT_STAPPEN, kandidaat, controleer, uitvoeren, bronpoort, alGecontroleerd, zelfde, hash };
