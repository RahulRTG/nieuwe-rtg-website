/* RTG School: de praktijkcasus -- een oefensituatie in een les. De leerling
   leest wat er speelt, kiest, en ziet het gevolg. Zuiver; het lesmateriaal zelf
   staat in school/lesmateriaal.js.

   1. DE LERAAR SCHRIJFT DE GEVOLGEN. Geen model en geen kans beslist of een
      keuze goed was, en geen getal dat niemand kan uitleggen.
   2. EEN VERKEERDE KEUZE IS OEFENEN. De leerling ziet wat er dan gebeurt en
      kiest opnieuw. Wij bewaren hem niet en de leraar ziet hem niet.
   3. WAT GOED IS, STAAT NIET IN DE LES. Het scherm krijgt een stap pas als de
      vorige af is, en nooit welke keuze de goede is voordat er gekozen is. */
'use strict';
const MAX_STAPPEN = 8;
const MIN_KEUZES = 2, MAX_KEUZES = 4;

/* De invoer van de leraar. Geeft { casus } of { error }. */
function leesCasus(x, schoon) {
  const stappen = [], ruw = x && Array.isArray(x.stappen) ? x.stappen : [];
  const begin = schoon(x && x.begin, 2000);
  if (!begin) return { error: 'Beschrijf eerst de situatie van de casus.' };
  if (!ruw.length || ruw.length > MAX_STAPPEN) return { error: 'Een casus heeft 1 tot ' + MAX_STAPPEN + ' stappen.' };
  for (const [i, s] of ruw.entries()) {
    const nr = 'Stap ' + (i + 1) + ': ', vraag = schoon(s && s.vraag, 600), rij = s && Array.isArray(s.keuzes) ? s.keuzes : [];
    if (!vraag) return { error: nr + 'schrijf op wat de leerling moet beslissen.' };
    if (rij.length < MIN_KEUZES || rij.length > MAX_KEUZES) return { error: nr + 'geef ' + MIN_KEUZES + ' tot ' + MAX_KEUZES + ' keuzes.' };
    const keuzes = rij.map(k => ({ tekst: schoon(k && k.tekst, 300), gevolg: schoon(k && k.gevolg, 600), goed: !!(k && k.goed === true) }));
    if (keuzes.some(k => !k.tekst || !k.gevolg)) return { error: nr + 'schrijf bij elke keuze ook wat er dan gebeurt.' };
    if (!keuzes.some(k => k.goed)) return { error: nr + 'geef aan met welke keuze de leerling verder mag.' };
    if (keuzes.every(k => k.goed)) return { error: nr + 'als elke keuze goed is, valt er niets te beslissen.' };
    stappen.push({ vraag, keuzes });
  }
  return { casus: { begin, stappen } };
}

const stapVoorLeerling = (casus, i) => ({ nr: i + 1, van: casus.stappen.length, vraag: casus.stappen[i].vraag, keuzes: casus.stappen[i].keuzes.map(k => k.tekst) });
const voorLeerling = (casus) => ({ begin: casus.begin, stap: stapVoorLeerling(casus, 0) });

/* `keuzes` is de weg tot nu toe, met de nieuwe keuze achteraan. De server houdt
   geen stand bij: wie de pagina sluit, begint gewoon opnieuw. */
function speel(casus, keuzes) {
  const weg = Array.isArray(keuzes) ? keuzes : [];
  if (!weg.length || weg.length > casus.stappen.length) return { error: 'Kies wat je doet.' };
  for (let i = 0; i < weg.length; i++) {
    const k = Number.isInteger(weg[i]) ? casus.stappen[i].keuzes[weg[i]] : null;
    if (!k) return { error: 'Deze keuze staat er niet bij. Begin de casus opnieuw.' };
    const laatste = i === weg.length - 1;
    if (!k.goed && !laatste) return { error: 'De casus is intussen veranderd. Begin hem opnieuw.' };
    if (!laatste) continue;
    const klaar = k.goed && weg.length === casus.stappen.length;
    return { goed: k.goed, gevolg: k.gevolg, klaar, volgende: k.goed && !klaar ? stapVoorLeerling(casus, i + 1) : null };
  }
}

module.exports = { leesCasus, voorLeerling, speel, MAX_STAPPEN, MAX_KEUZES };
