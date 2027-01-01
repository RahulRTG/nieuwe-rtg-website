/* Browserdiagnose noemt uitsluitend meegeleverde publieke code en schermen.
   Een URL, uploadnaam of vrij pad is geen veilige diagnosecategorie. De
   inventaris leest alleen directorynamen, geen inhoud en geen symlinks. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const publiek = path.join(__dirname, '../../public');
const bronnen = new Set(), namen = new Set(), schermen = new Set(['/', '/index.html']);
function bezoek(rel) {
  const map = path.join(publiek, rel);
  if (!fs.existsSync(map) || !fs.lstatSync(map).isDirectory()) return;
  for (const e of fs.readdirSync(map, { withFileTypes: true })) {
    const p = rel + '/' + e.name;
    if (e.isDirectory()) bezoek(p);
    else if (e.isFile() && /\.(js|css|html)$/.test(e.name)) {
      bronnen.add('/' + p); namen.add(e.name);
      if (e.name.endsWith('.html')) schermen.add('/' + p);
    }
  }
}
for (const map of ['apps', 'shared', 'ds', 'site', 'dist']) bezoek(map);
if (fs.existsSync(path.join(publiek, 'sw.js'))) { bronnen.add('/sw.js'); namen.add('sw.js'); }
function lees(v) {
  if (typeof v !== 'string' || !v || v.length > 4096) return null;
  try {
    const url = new URL(v, 'https://rtg.invalid/');
    return ['https:', 'http:'].includes(url.protocol) ? url.pathname : null;
  } catch (_) { return null; }
}
function bestand(v) {
  const p = lees(v);
  if (!p) return '';
  const naam = path.posix.basename(p);
  const kaal = String(v).split(/[?#]/)[0];
  return bronnen.has(p) || (!kaal.includes('/') && namen.has(naam)) ? naam : '';
}
function scherm(v) {
  const p = lees(v);
  return p && schermen.has(p) ? p : '';
}
// Dezelfde gesloten diagnosevorm vóór loggen, opslag, groepering en uitvoer.
// Vrije fouttekst kan persoonsgegevens bevatten; geen tekstredactie op gok.
const soorten = new Set(['fout', 'belofte', 'leeg-scherm']);
const categorieen = new Set(['Error', 'TypeError', 'ReferenceError', 'RangeError', 'SyntaxError',
  'URIError', 'EvalError', 'AggregateError', 'leeg-scherm']);
function projecteer(b = {}) {
  b ||= {};
  const regel = Number(b.regel);
  return {
    soort: soorten.has(b.soort) ? b.soort : 'fout',
    melding: categorieen.has(b.melding) ? b.melding : 'Error',
    bestand: bestand(b.bestand),
    regel: Number.isSafeInteger(regel) && regel >= 0 ? regel : 0,
    pad: scherm(b.pad)
  };
}
module.exports = { bestand, scherm, projecteer };
