/* WAARTEGEN ZETTEN WE DEZE WIJZIGING AF.

   Twee poorten stellen dezelfde vraag. scripts/deltapoort.js vergelijkt de
   BESTANDEN met hun vorige versie; scripts/normverval.js vergelijkt NORM.json
   met zijn vorige versie om te zien of er een lat met de hand is verlaagd.
   Zouden ze elk hun eigen antwoord zoeken, dan kan de een tegen het aftakpunt
   keuren en de ander tegen de vorige commit -- en dan is een verlaging die de
   ene poort tegenhoudt voor de andere onzichtbaar (LAT.md regel 4).

   HET AFTAKPUNT EN NIET DE VORIGE COMMIT. Een tak van tien commits hoort in zijn
   geheel beoordeeld te worden. Wie tegen HEAD~1 keurt, laat alles door zolang je
   het maar over twee commits verdeelt. */
'use strict';
const path = require('path');
const cp = require('child_process');

function maakGit(wortel) {
  const git = (args) => cp.execFileSync('git', args, { cwd: wortel, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trimEnd();
  git.stil = (args) => { try { return git(args); } catch (e) { return null; } };
  return git;
}

/* Geeft { ref, hoe } of { fout }. Nooit een stil null: een poort die zijn
   vergelijkingspunt niet vindt, hoort dat te ZEGGEN en te zakken. */
function bepaalBasis(wortel, gevraagd) {
  const git = maakGit(wortel);
  if (gevraagd) {
    if (git.stil(['rev-parse', '--verify', gevraagd + '^{commit}']) === null)
      return { fout: 'de meegegeven basis "' + gevraagd + '" bestaat niet in deze kloon' };
    return { ref: gevraagd, hoe: 'meegegeven' };
  }
  for (const kandidaat of ['origin/main', 'origin/master', 'main', 'master']) {
    if (git.stil(['rev-parse', '--verify', kandidaat + '^{commit}']) === null) continue;
    const punt = git.stil(['merge-base', 'HEAD', kandidaat]);
    if (punt) return { ref: punt, hoe: 'aftakpunt van ' + kandidaat };
  }
  return { fout: 'geen hoofdlijn gevonden om tegen af te zetten (origin/main, origin/master, main, master). ' +
    'In CI komt dat bijna altijd door een ondiepe kloon: zet fetch-depth: 0 bij de checkout.' };
}

/* De inhoud van een bestand zoals het bij de basis was, of null als het toen
   nog niet bestond. Dat onderscheid draagt in beide poorten een beslissing, dus
   het mag geen lege string worden. */
function versieBij(wortel, ref, pad) {
  if (!pad) return null;
  try { return cp.execFileSync('git', ['show', ref + ':' + pad], { cwd: wortel, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); }
  catch (e) { return null; }
}

/* Git-paden zijn gegevens, geen regels tekst. -z voorkomt C-quoting en houdt
   tabs, nieuwe regels en Unicode intact. Beide poorten delen dit protocol;
   hun oordeel over hernoeming of verwijdering blijft bij de aanroeper. */
function leesGitPaden(wortel, args) {
  // Onvertaalbare padbytes zijn onbekend, nooit een vervangteken dat een
  // andere bestandsidentiteit kan opleveren. De gewone Git-tekstlezer blijft
  // ongewijzigd voor zijn bestaande afnemers.
  return new TextDecoder('utf-8', { fatal: true }).decode(
    cp.execFileSync('git', ['--no-replace-objects', ...args], { cwd: wortel, maxBuffer: 64 * 1024 * 1024,
      timeout: 30000, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))) }));
}

// Indexpaden voor bestaande scanners; scopes zijn letterlijk, geen pathspecs.
function gevolgdePaden(wortel, scope = []) {
  if (!Array.isArray(scope) || [...scope].some(p => typeof p !== 'string' || !p || p.includes('\0')))
    throw new Error('Ongeldige Git-padscope.');
  const velden = leesGitPaden(wortel, ['ls-files', '-z', '--', ...scope.map(p => ':(literal)' + p)]).split('\0');
  if (velden.pop() !== '' || velden.some(p => !p)) throw new Error('Onvolledige Git-paduitvoer.');
  return velden;
}

function gewijzigdePaden(wortel, van, tegen = 'werkboom', opties = {}) {
  for (const ref of [van, tegen]) {
    if (typeof ref !== 'string' || !ref || ref.startsWith('-') || ref.includes('\0'))
      throw new Error('Ongeldige Git-referentie.');
  }
  const git = args => leesGitPaden(wortel, args);
  const args = ['diff', '--no-ext-diff', '--no-textconv', '--name-status', '-z',
    opties.hernoemingen === false ? '--no-renames' : '-M', van];
  if (tegen !== 'werkboom') args.push(tegen);
  args.push('--');
  const velden = git(args).split('\0');
  if (velden.pop() !== '') throw new Error('Onvolledige Git-paduitvoer.');
  const uit = [];
  for (let i = 0; i < velden.length;) {
    const soort = velden[i++];
    if (!/^(?:[AMDT]|[RC]\d{1,3})$/.test(soort))
      throw new Error('Onbekende of onopgeloste Git-wijziging: ' + soort);
    const status = soort[0], oud = velden[i++];
    const pad = status === 'R' || status === 'C' ? velden[i++] : oud;
    if (!oud || !pad) throw new Error('Onvolledig Git-padrecord.');
    uit.push({ status, oudPad: status === 'A' ? null : oud, pad });
  }
  if (opties.ongevolgd) {
    if (tegen !== 'werkboom') throw new Error('Ongevolgde paden horen uitsluitend bij de werkboom.');
    const gezien = new Set(uit.map(b => b.pad));
    for (const pad of git(['ls-files', '-z', '--others', '--exclude-standard']).split('\0')) {
      if (pad && !gezien.has(pad)) uit.push({ status: 'A', oudPad: null, pad });
    }
  }
  return uit;
}

module.exports = { bepaalBasis, versieBij, maakGit, gewijzigdePaden, gevolgdePaden };
