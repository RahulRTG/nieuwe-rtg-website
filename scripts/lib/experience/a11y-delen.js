'use strict';

/* DE A11Y-DELEN VAN EEN ANDERE MACHINE, EN WANNEER ZE MEETELLEN.

   De Experience-scan draaide zijn drie delen op een machine. Op een trage runner
   liep hij daardoor in zijn eigen 58 minuten vast zonder dat er een gebrek was
   (PR #836, 30 december 2026). De delen mogen nu op eigen machines meten.

   Een deel krijgt daarvoor een envelop: van welke commit, welke bronhash, welk
   deel en welke CI-ronde het is. De lezer hieronder geeft alleen metingen terug
   als ALLE delen er precies een keer zijn en elke envelop klopt met de
   kandidaat die nu bewezen wordt. Anders zakt de proef; hij valt nooit terug op
   zelf meten, want dan zou een kapotte aanlevering onzichtbaar worden.

   Dit bestand oordeelt niet over schermen. Dat blijft scripts/a11y-oordeel.js. */
const fs = require('node:fs');
const path = require('node:path');

const SOORT = 'experience-a11y-deel';
const ronde = (env = process.env) => String(env.GITHUB_RUN_ID || 'lokaal');

function schrijf(bestand, { nummer, delen, commit, sourceHash, run = ronde(), meting }) {
  fs.mkdirSync(path.dirname(path.resolve(bestand)), { recursive: true });
  const tijdelijk = bestand + '.tmp-' + process.pid;
  fs.writeFileSync(tijdelijk, JSON.stringify({ soort: SOORT, versie: 1, nummer, delen, commit, sourceHash, run, meting }) + '\n');
  fs.renameSync(tijdelijk, bestand);
}

function bestanden(map) {
  return fs.readdirSync(map, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(d => d.isDirectory() ? bestanden(path.join(map, d.name))
      : d.name.endsWith('.json') ? [path.join(map, d.name)] : []);
}

function lees(map, { delen, commit, sourceHash, run = ronde() }) {
  if (!/^[a-f0-9]{40}$/.test(commit || '') || !/^[a-f0-9]{64}$/.test(sourceHash || '')) {
    throw new Error('A11Y_DELEN_KANDIDAAT_ONBEKEND');
  }
  if (!fs.existsSync(map)) throw new Error('A11Y_DELEN_ONTBREKEN: ' + map);
  const gezien = new Map();
  for (const bestand of bestanden(map)) {
    let e;
    try { e = JSON.parse(fs.readFileSync(bestand, 'utf8')); }
    catch (fout) { throw new Error('A11Y_DEEL_ONLEESBAAR: ' + path.basename(bestand) + ' (' + fout.message + ')'); }
    const naam = path.basename(bestand);
    if (e?.soort !== SOORT || e.versie !== 1) throw new Error('A11Y_DEEL_ONBEKEND: ' + naam);
    if (e.commit !== commit) throw new Error('A11Y_DEEL_ANDERE_COMMIT: ' + naam);
    if (e.sourceHash !== sourceHash) throw new Error('A11Y_DEEL_ANDERE_BRON: ' + naam);
    if (e.run !== run) throw new Error('A11Y_DEEL_ANDERE_RONDE: ' + naam);
    if (e.delen !== delen || !Number.isInteger(e.nummer) || e.nummer < 1 || e.nummer > delen ||
      e.meting?.deel !== e.nummer + '/' + delen) throw new Error('A11Y_DEEL_NUMMER_ONGELDIG: ' + naam);
    if (gezien.has(e.nummer)) throw new Error('A11Y_DEEL_DUBBEL: ' + e.nummer + '/' + delen);
    gezien.set(e.nummer, e.meting);
  }
  for (let n = 1; n <= delen; n++) if (!gezien.has(n)) throw new Error('A11Y_DEEL_ONTBREEKT: ' + n + '/' + delen);
  return Array.from({ length: delen }, (_, i) => ({ nummer: i + 1, meting: gezien.get(i + 1) }));
}

module.exports = { schrijf, lees, ronde };
