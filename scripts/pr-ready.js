#!/usr/bin/env node
'use strict';

/* LOKALE VOORPOORT VOOR EEN ENKELE, SCHONE PUSH.

   Dit is bewust geen lokale vervanging van het mergebewijs. De voorpoort
   vangt goedkope contractdrift en draait de aantoonbaar geraakte toetsen voor
   de commit voordat een cloudronde wordt gestart. Is de impact onbegrensd of
   te breed, dan zegt hij eerlijk CI_FULL_REQUIRED en laat hij de volledige,
   schone CI beslissen. Zo voorkomt hij herstelpushes zonder een laptop tot
   bewijsautoriteit te verheffen. */
const { execFileSync } = require('child_process');
const path = require('path');
const { performance } = require('node:perf_hooks');
const planner = require('./plan');
const slots = require('./lib/voorbereidingsslot');
const voorbereiding = require('./lib/pr-voorbereiding');

const WORTEL = path.join(__dirname, '..');
const LIMIET = Number(process.env.RTG_PR_READY_LIMIT || 80);

function geraakteSelectie(plan) {
  const gekozen = plan.toetsen.filter((t) => t.geraakt > 0 || t.status === 'UNKNOWN');
  return {
    unit: gekozen.filter((t) => t.toets.endsWith('.test.js')).map((t) => path.basename(t.toets)),
    e2e: gekozen.filter((t) => t.toets.endsWith('.e2e.js')).map((t) => path.basename(t.toets)),
    totaal: gekozen.length
  };
}

function trackedWerkboomSchoon() {
  try {
    return execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], {
      cwd: WORTEL, encoding: 'utf8' }).trim() === '';
  } catch (e) { return false; }
}

async function draai(naam, script, args, bron) {
  voorbereiding.zelfde(WORTEL, bron);
  process.stdout.write('\n[pr:ready] ' + naam + '\n');
  const r = await slots.proces(process.execPath, [path.join(WORTEL, script), ...(args || [])], {
    cwd: WORTEL, stdio: 'inherit', env: process.env
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(naam + ' zakte met exitcode ' + r.status);
  voorbereiding.zelfde(WORTEL, bron);
}

// De CLI begrenst de hele voorbereidingsaanroep, inclusief bewijshergebruik.
// De bestaande uitvoerder blijft eigenaar van controles, procesgroepen en logs.
function controleerTotaalBudget(ms) {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > 2147483647)
    throw new Error('Ongeldig totaalbudget; gebruik gehele milliseconden van 0 tot 2147483647.');
  return ms;
}
function leesTotaalBudget(args) {
  const waarden = args.filter(a => a.startsWith('--budget-ms'));
  if (!waarden.length) return undefined;
  const m = waarden[0].match(/^--budget-ms=([0-9]+)$/);
  if (waarden.length !== 1 || !m || !args.includes('--voorbereiding') || args.includes('--dry-run'))
    throw new Error('Ongeldig totaalbudget; gebruik eenmaal --budget-ms=N met --voorbereiding.');
  return controleerTotaalBudget(Number(m[1]));
}
async function voorbereiden(root, opties = {}) {
  if (opties.totaalMs === undefined) return voorbereiding.uitvoeren(root, opties);
  const totaalMs = controleerTotaalBudget(opties.totaalMs), start = performance.now();
  const controller = new AbortController();
  const signaal = opties.signaal ? AbortSignal.any([opties.signaal, controller.signal]) : controller.signal;
  const timer = setTimeout(() => controller.abort(), totaalMs);
  let uit, fout;
  try {
    if (totaalMs === 0) throw new Error('Totaalbudget uitgeput; geen voorbereiding gestart.');
    uit = await voorbereiding.uitvoeren(root, { ...opties, signaal });
  } catch (e) { fout = e; }
  finally { clearTimeout(timer); }
  const verbruiktMs = performance.now() - start;
  const budget = { formaat: 'rtg-voorbereiding-tijdbudget-v1', totaalMs, verbruiktMs,
    uitgeput: controller.signal.aborted || verbruiktMs >= totaalMs, rapportHash: uit?.rapportHash || null,
    rapportStand: uit?.stand || null, hergebruikt: uit?.hergebruikt ?? null };
  if (opties.meldBudget) opties.meldBudget(budget);
  if (fout) throw fout;
  return { ...uit, budget, stand: uit.stand === 'ONGELDIG' ? uit.stand
    : budget.uitgeput ? 'BUDGET_UITGEPUT' : signaal.aborted ? 'ONDERBROKEN' : uit.stand };
}

async function main(onderSlot = false) {
  const args = process.argv.slice(2);
  const droog = args.includes('--dry-run');
  const totaalMs = leesTotaalBudget(args);
  const doelen = args.filter(a => a.startsWith('--doel='));
  const doel = doelen.length ? doelen[0].slice(7) : 'voorbereiding';
  if (doelen.length > 1 || !['voorbereiding', 'prestatiebewijs'].includes(doel) ||
      (doel === 'prestatiebewijs' && (!args.includes('--voorbereiding') || !args.includes('--bron') || droog)))
    throw new Error('Producentdoel vereist uitsluitend --voorbereiding --bron --doel=prestatiebewijs.');
  if (args.includes('--bron') && !args.includes('--voorbereiding'))
    throw new Error('--bron is uitsluitend een deelvoorbereiding, gebruik ook --voorbereiding.');
  if (args.includes('--dirty-ok') && !droog) throw new Error('--dirty-ok mag alleen samen met --dry-run.');
  if (!droog && !args.includes('--voorbereiding') && !onderSlot) return slots.metHost(WORTEL, () => main(true));
  if (!trackedWerkboomSchoon() && !(droog && args.includes('--dirty-ok'))) {
    throw new Error('de gevolgmeting leest commits; commit eerst alle gevolgde wijzigingen ' +
      '(of gebruik alleen voor ontwikkeling --dirty-ok)');
  }

  let bron;
  if (!droog) {
    const controller = new AbortController();
    const onderbreek = () => controller.abort();
    process.once('SIGINT', onderbreek);
    process.once('SIGTERM', onderbreek);
    let uit;
    try {
      uit = await voorbereiden(WORTEL, {
        totaalMs, meldBudget: r => console.log('[pr:ready] tijdbudget ' + JSON.stringify(r)),
        doel, stappen: doel === 'prestatiebewijs' ? voorbereiding.PRODUCENT_STAPPEN :
          args.includes('--bron') ? voorbereiding.STAPPEN.filter(s => s.fase === 'bron') : voorbereiding.STAPPEN,
        opnieuw: args.includes('--opnieuw'), signaal: controller.signal,
        meld: naam => console.log('[pr:ready] ' + naam)
      });
    } finally {
      process.removeListener('SIGINT', onderbreek);
      process.removeListener('SIGTERM', onderbreek);
    }
    for (const stap of uit.stappen) console.log('[pr:ready] ' + stap.id + ': ' + stap.stand);
    console.log('[pr:ready] ' + uit.stand + (uit.hergebruikt ? ' (dezelfde ongewijzigde kandidaat)' : '') +
      ' · ' + uit.rapportPad);
    if (args.includes('--bron')) console.log('[pr:ready] Alleen bronregels; uitvoerende voorbereiding en kwalificatie blijven vereist.');
    if (doel === 'prestatiebewijs') {
      if (uit.stand !== 'PRODUCENT_GEREED') throw new Error(uit.fout || 'Producentvoorbereiding is geblokkeerd.');
      console.log('[pr:ready] Alleen performance-debt mag meten; open schuld en algemene kwalificatie blijven rood.');
      return;
    }
    if (uit.stand !== 'VOORBEREID') throw new Error(uit.fout || 'herstel eerst de bevindingen in het voorbereidingsrapport');
    bron = uit.kandidaat;
    if (args.includes('--voorbereiding')) return;
  }

  const plan = planner.plan();
  const selectie = geraakteSelectie(plan);
  const teBreed = !plan.impact.volledig || plan.bewijsMachineGewijzigd || selectie.totaal > LIMIET;

  console.log('\n[pr:ready] ' + plan.baan.toUpperCase() + ' · ' + plan.besluit.code);
  console.log('[pr:ready] geraakt: ' + selectie.unit.length + ' unit · ' +
    selectie.e2e.length + ' browser · limiet ' + LIMIET);

  if (droog) {
    console.log('[pr:ready] ALLEEN PLAN: er zijn geen controles uitgevoerd.');
    return;
  }

  if (teBreed) {
    console.log('[pr:ready] CI_FULL_REQUIRED: ' + (!plan.impact.volledig
      ? 'de impact is niet begrensd'
      : plan.bewijsMachineGewijzigd
        ? 'de bewijsmachine is zelf gewijzigd'
        : 'de geraakte set is groter dan de lokale snelheidsgrens'));
    console.log('[pr:ready] de goedkope poorten zijn groen; alleen de schone CI mag dit mergebewijs afgeven');
    return;
  }

  if (selectie.unit.length) {
    await draai('geraakte unittests', 'scripts/test-runner.js', ['--bestanden=' + selectie.unit.join(',')], bron);
  }
  if (selectie.e2e.length) {
    await draai('browser uit de lockfile', 'scripts/browserinstall.js', [], bron);
    await draai('geraakte browsertests', 'scripts/e2e.js', ['--bestanden=' + selectie.e2e.join(',')], bron);
  }
  console.log('\n[pr:ready] LOKALE VOORPOORT GROEN: het mergebewijs blijft server-authoritair in CI');
}

if (require.main === module) {
  main().catch(e => { console.error('[pr:ready] ' + e.message); process.exitCode = 1; });
}

module.exports = { geraakteSelectie, trackedWerkboomSchoon, leesTotaalBudget, voorbereiden, LIMIET };
