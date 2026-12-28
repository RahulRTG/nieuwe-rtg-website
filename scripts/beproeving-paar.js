#!/usr/bin/env node
'use strict';
/* DE TWEEDE EN DERDE METING VAN DE WEEKRONDE: main, en daarna nog eens de kandidaat, op
   de machine waar de Beproeving van de kandidaat net liep. Het oordeel en de reden staan in
   scripts/lib/machinepaar.js. Elke meting draait in een eigen werkboom buiten deze map, met
   de eigen Beproeving en de eigen pakketten van die commit.

   Draai na `npm run beproeving`, op een schone boom: node scripts/beproeving-paar.js
   Dit duurt ongeveer twee keer een Beproeving. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { maakGit } = require('./lib/basis');
const P = require('./lib/machinepaar');

const WORTEL = path.join(__dirname, '..');
const WEEK = 7 * 86400000;

/* Main zoals hij nu is. Staat de kandidaat zelf al op main (de wekelijkse ronde), dan main
   van minstens een week eerder: tegen zichzelf valt niets te vergelijken. */
function kiesBasis(git, nu = Date.now()) {
  const kandidaat = git(['rev-parse', 'HEAD']), main = git.stil(['rev-parse', '--verify', 'origin/main^{commit}']);
  if (!main) return { kandidaat, fout: 'origin/main ontbreekt in deze kloon (fetch-depth: 0)' };
  if (git.stil(['merge-base', '--is-ancestor', kandidaat, main]) === null) return { kandidaat, basis: main, hoe: 'main' };
  const eerder = git.stil(['rev-list', '-1', '--first-parent', '--before=' + new Date(nu - WEEK).toISOString(), kandidaat]);
  return eerder ? { kandidaat, basis: eerder, hoe: 'main van minstens een week eerder' }
    : { kandidaat, fout: 'er is geen versie van main van minstens een week eerder' };
}

function meet(commit, naam) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-paar-')), boom = path.join(map, 'bron');
  const draai = (wat, args) => spawnSync(wat, args, { cwd: boom, stdio: 'inherit' }).status;
  console.log('\n=== ' + naam + ': ' + commit + ' ===');
  try {
    execFileSync('git', ['worktree', 'add', '--detach', boom, commit], { cwd: WORTEL, stdio: 'inherit' });
    // de ingecheckte meting van die commit mag nooit voor de nieuwe doorgaan
    const uit = path.join(boom, 'LAATSTE_METING.json');
    const oud = fs.existsSync(uit) ? JSON.parse(fs.readFileSync(uit, 'utf8')).gedraaid : null;
    if (draai('npm', ['ci']) !== 0) return null;
    draai(process.execPath, ['scripts/beproeving.js']);
    const nieuw = JSON.parse(fs.readFileSync(uit, 'utf8'));
    return nieuw.gedraaid === oud ? null : nieuw;
  } catch (e) { console.error(naam + ': ' + e.message); return null; }
  finally {
    spawnSync('git', ['worktree', 'remove', '--force', boom], { cwd: WORTEL, stdio: 'inherit' });
    fs.rmSync(map, { recursive: true, force: true });
  }
}

function hoofd() {
  fs.rmSync(P.BESTAND, { force: true });
  const keuze = kiesBasis(maakGit(WORTEL)), eerste = P.lees(path.join(WORTEL, 'LAATSTE_METING.json'));
  let paar;
  if (keuze.fout) paar = { schema: P.SCHEMA, kandidaat: keuze.kandidaat, basis: null, fouten: [keuze.fout], resultaten: {} };
  else {
    const basis = meet(keuze.basis, keuze.hoe), tweede = meet(keuze.kandidaat, 'kandidaat, tweede meting');
    paar = P.vergelijk({ eerste, basis, tweede, kandidaatCommit: keuze.kandidaat, basisCommit: keuze.basis });
    paar.hoe = keuze.hoe;
  }
  fs.mkdirSync(path.dirname(P.BESTAND), { recursive: true });
  fs.writeFileSync(P.BESTAND, JSON.stringify(paar, null, 2) + '\n');
  console.log('\nSNELHEID OP DEZELFDE MACHINE (tegen ' + (keuze.hoe || 'main') + ', marge ' + Math.round((P.MARGE - 1) * 100) + '%)');
  for (const [k, r] of Object.entries(paar.resultaten)) console.log((r.trager ? 'TRAGER ' : 'GOED   ') + P.zin(k, r));
  for (const f of paar.fouten) console.error('FOUT: ' + f);
  return paar.fouten.length ? 1 : 0; // of trager rood is, zegt de prestatiecontrole hierna
}

if (require.main === module) process.exitCode = hoofd();
module.exports = { kiesBasis };
