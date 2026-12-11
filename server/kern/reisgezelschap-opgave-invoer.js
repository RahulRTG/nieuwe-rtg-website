/* Vorm en validatie van de eigen reisopgave. Bewaren, deelnemersrechten en
   groepsprojectie blijven bij de opgave-eigenaar; de grenzen veranderen niet. */
'use strict';
const VOORKEUREN = Object.freeze([
  'strand', 'stad', 'natuur', 'bergen', 'cultuur', 'eten', 'rust', 'actief',
  'nachtleven', 'kindvriendelijk', 'toegankelijk', 'korte-reistijd'
]);

const MAX_PERIODES = 6;

const MAX_PLAFOND = 10000000;

const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const geldigeDatum = s => DATUM.test(s) && Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;

function keur(invoer) {
  const i = invoer || {};
  const uit = { plafond: null, data: [], voorkeuren: [], nietGraag: [] };
  if (i.plafond != null && i.plafond !== '') {
    const p = Number(i.plafond);
    if (!Number.isInteger(p) || p <= 0 || p > MAX_PLAFOND) {
      return { fout: 'Geef uw plafond op als een heel aantal centen per persoon, groter dan nul en hoogstens ' + MAX_PLAFOND + '.' };
    }
    uit.plafond = p;
  }
  if (i.data != null) {
    if (!Array.isArray(i.data) || i.data.length > MAX_PERIODES) {
      return { fout: 'Geef hoogstens ' + MAX_PERIODES + ' periodes op.' };
    }
    for (const d of i.data) {
      const van = String((d || {}).van || ''), tot = String((d || {}).tot || '');
      if (!geldigeDatum(van) || !geldigeDatum(tot)) {
        return { fout: 'Een periode heeft een begin- en einddatum als JJJJ-MM-DD.' };
      }
      if (tot < van) return { fout: 'Een periode eindigt niet voor ze begint (' + van + ' tot ' + tot + ').' };
      uit.data.push({ van, tot });
    }
  }
  for (const veld of ['voorkeuren', 'nietGraag']) {
    if (i[veld] == null) continue;
    if (!Array.isArray(i[veld])) return { fout: 'Kies ' + veld + ' uit de lijst.' };
    for (const v of i[veld]) {
      if (!VOORKEUREN.includes(v)) return { fout: '"' + String(v).slice(0, 40) + '" staat niet in de lijst. Kies uit: ' + VOORKEUREN.join(', ') + '.' };
      if (!uit[veld].includes(v)) uit[veld].push(v);
    }
  }
  const dubbel = uit.voorkeuren.find(v => uit.nietGraag.includes(v));
  if (dubbel) return { fout: '"' + dubbel + '" kan niet tegelijk graag en liever niet zijn.' };
  return { invoer: uit };
}
module.exports = { VOORKEUREN, MAX_PERIODES, MAX_PLAFOND, DATUM, geldigeDatum, keur };
