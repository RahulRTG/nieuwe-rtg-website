/* De controleerbare taalhulp van de agenda. Deze regels kennen alleen
   expliciete datum- en tijdvormen; vrije duiding hoort nooit in de lokale
   uitkomst thuis. */
'use strict';

const tijdzone = require('./tijdzone');
const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];

function datumUit(q) {
  const vandaag = tijdzone.datumIn();
  const plus = n => tijdzone.plusDagen(vandaag, n);
  if (/\bvandaag\b/.test(q)) return plus(0);
  if (/\bovermorgen\b/.test(q)) return plus(2);
  if (/\bmorgen\b/.test(q)) return plus(1);
  for (let d = 0; d < 7; d++) if (new RegExp('\\b' + DAGEN[d] + '\\b').test(q)) {
    let add = (d - tijdzone.weekdagVan(vandaag) + 7) % 7;
    if (add === 0) add = 7;
    return plus(add);
  }
  const m = q.match(/\b(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?\b/);
  if (!m) return null;
  const dag = +m[1], maand = +m[2];
  let jaar = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : Number(vandaag.slice(0, 4));
  if (dag < 1 || dag > 31 || maand < 1 || maand > 12) return null;
  let datum = jaar + '-' + String(maand).padStart(2, '0') + '-' + String(dag).padStart(2, '0');
  if (!m[3] && datum < vandaag) datum = (jaar + 1) + '-' + String(maand).padStart(2, '0') + '-' + String(dag).padStart(2, '0');
  return datum;
}

function tijdUit(q) {
  let m = q.match(/\bom\s+(\d{1,2})[:.u](\d{2})/) || q.match(/\b(\d{1,2}):(\d{2})\b/);
  if (m) return String(Math.min(23, +m[1])).padStart(2, '0') + ':' + m[2];
  m = q.match(/\bom\s+(\d{1,2})\s*(?:u|uur)\b/);
  return m ? String(Math.min(23, +m[1])).padStart(2, '0') + ':00' : null;
}

function titelUit(q) {
  let m = q.match(/\b(?:over|voor|met|:)\s+(.{2,80})$/i);
  let titel = m ? m[1] : q;
  titel = titel
    .replace(/\b(vandaag|morgen|overmorgen|zondag|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag)\b/gi, '')
    .replace(/\bom\s+\d{1,2}([:.u]\d{2})?\s*(?:uur|u)?\b/gi, '')
    .replace(/\b\d{1,2}[:.]\d{2}\b/g, '')
    .replace(/\b\d{1,2}[-/]\d{1,2}([-/]\d{2,4})?\b/g, '')
    .replace(/\b(zet|plan|voeg|maak|herinner|me|aan|toe|een|de|het|afspraak|op|agenda|in)\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
  return titel || 'Afspraak';
}

module.exports = { datumUit, tijdUit, titelUit };
