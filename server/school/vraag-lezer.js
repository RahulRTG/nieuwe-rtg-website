/* School (deelmodule): toetsvragen uit een ander systeem lezen -- van een
   bestand naar een VOORSTEL voor de vragenbank. Hoort bij ./vragenbank.js.
   Dit bestand schrijft niets.

   Leest QTI 1.2 (ook binnen Common Cartridge), QTI 2.x en 3, en Moodle XML.

   LIEVER EEN VRAAG MINDER DAN EEN FOUTE VRAAG. Alleen vragen met precies een
   goed antwoord, of een kort antwoord met goedgekeurde schrijfwijzen, komen mee.
   Leunt een vraag op een afbeelding, een formule, een foutmarge of een deelscore,
   dan zou hij zonder dat iets anders meten. Zo'n vraag staat in het verslag. */
'use strict';
const { lees } = require('../kern/office/zip');
const { fout, alsTekst, boom, tekstVan } = require('./invoer-xml');
const { plat, knopen, kind, alle, Over, over, uitHtml } = require('./vraag-boom');
const { qti1, qti2 } = require('./vraag-qti');

const GRENS = { perBestand: 4 * 1024 * 1024, totaal: 12 * 1024 * 1024, aantal: 3000 };
const MAX_VRAGEN = 200, MAX_OPTIES = 10, MAX_OOK = 10;
const MOODLE = 'Dit is een reservekopie van Moodle. Daar kunnen gegevens van leerlingen in zitten. Exporteer in Moodle de vragenbank als Moodle XML.';

function moodle(q) {
  const soort = String(q.attr.type || '');
  const tekst = (k) => /^(plain_text|moodle_auto_format)$/.test((k && k.attr.format) || '') ? tekstVan(kind(k, 'text')).trim() : uitHtml(tekstVan(kind(k, 'text')));
  if (soort === 'essay') over('Open vragen die een mens nakijkt');
  if (!['multichoice', 'truefalse', 'shortanswer', 'numerical'].includes(soort)) over('Vragen met meer goede antwoorden, koppelen of ordenen');
  const antwoorden = knopen(q).filter(x => plat(x.naam) === 'answer').map(x => ({ deel: Number(x.attr.fraction), tekst: tekst(x), marge: Number(tekstVan(kind(x, 'tolerance'))) || 0 }));
  if (antwoorden.some(a => a.deel > 0 && a.deel < 100)) over(soort === 'multichoice' && tekstVan(kind(q, 'single')).trim() === 'false' ? 'Vragen met meer goede antwoorden, koppelen of ordenen' : 'Vragen met een eigen puntentelling');
  if (antwoorden.some(a => a.marge)) over('Vragen met een foutmarge');
  const goed = antwoorden.filter(a => a.deel === 100).map(a => a.tekst);
  if (soort === 'shortanswer' && goed.some(g => g.includes('*'))) over('Vragen met een eigen puntentelling'); // een ster is bij Moodle "alles mag"
  if (soort === 'multichoice' && tekstVan(kind(q, 'single')).trim() === 'false') over('Vragen met meer goede antwoorden, koppelen of ordenen');
  const vraag = tekst(kind(q, 'questiontext'));
  if (soort === 'truefalse') {
    const nl = { true: 'Waar', false: 'Niet waar' };
    return { vraag, opties: ['Waar', 'Niet waar'], goed: goed.map(g => nl[g.toLowerCase()] || over('Vragen met een beschadigd antwoord')) };
  }
  return { vraag, opties: soort === 'multichoice' ? antwoorden.map(a => a.tekst) : null, goed };
}

/* Dezelfde eisen als de vragenbank stelt, hier als reden in het verslag. */
function vorm(v) {
  if (!v.vraag) over('Vragen zonder leesbare inhoud');
  if (v.vraag.length > 1000) over('Vragen met te veel tekst');
  const goed = [...new Set(v.goed.filter(Boolean))];
  if (v.opties) {
    if (goed.length !== 1) over('Vragen met meer goede antwoorden, koppelen of ordenen');
    if (v.opties.length < 2 || v.opties.length > MAX_OPTIES || v.opties.some(o => !o || o.length > 200) || new Set(v.opties).size !== v.opties.length) over('Vragen met onbruikbare keuzes');
    return { vraag: v.vraag, opties: v.opties, antwoord: goed[0], ook: [] };
  }
  if (!goed.length || goed.length > MAX_OOK + 1 || goed.some(g => g.length > 200)) over('Vragen met een beschadigd antwoord');
  return { vraag: v.vraag, opties: null, antwoord: goed[0], ook: goed.slice(1) };
}

const LEZERS = { item: qti1, assessmentitem: qti2, question: moodle };

/* Geeft { vragen, nietMee }, of gooit een fout met `invoerFout`. */
function leesVragen(buf) {
  let teksten;
  if (buf.length > 1 && buf[0] === 0x1F && buf[1] === 0x8B) throw fout(MOODLE);
  if (buf.length > 3 && buf.readUInt32LE(0) === 0x04034B50) {
    let delen;
    try { delen = lees(buf, GRENS); } catch (e) { if (e.zipFout) throw fout(e.message.replace('RTG Office', 'RTG School')); throw e; }
    if (Object.keys(delen).some(k => /(^|\/)moodle_backup\.xml$/i.test(k))) throw fout(MOODLE);
    teksten = Object.keys(delen).filter(k => /\.xml$/i.test(k) && !/(^|\/)imsmanifest\.xml$/i.test(k)).sort().map(k => alsTekst(delen[k]));
  } else teksten = [alsTekst(buf)];

  const vragen = [], mist = new Map();
  let gezien = 0, stuk = 0;
  for (const t of teksten) {
    let top;
    try { top = knopen(boom(t))[0]; } catch (e) { if (!e.invoerFout) throw e; if (teksten.length === 1) throw e; stuk++; continue; }
    if (!top) continue;
    const wortel = plat(top.naam);
    if (/^assessmentresult$|^qtiresultreport$/.test(wortel)) throw fout('In dit bestand zitten uitslagen van leerlingen. Exporteer alleen de vragen.');
    const rij = wortel === 'questestinterop' ? alle(top, 'item') : wortel === 'assessmentitem' ? [top]
      : wortel === 'quiz' ? knopen(top).filter(x => plat(x.naam) === 'question' && x.attr.type !== 'category') : [];
    for (const x of rij) {
      gezien++;
      try { vragen.push(vorm(LEZERS[plat(x.naam)](x))); }
      catch (e) {
        if (!(e instanceof Over)) throw e;
        mist.set(e.message, (mist.get(e.message) || 0) + 1);
      }
    }
  }
  if (stuk) mist.set('Beschadigde bestanden in het pakket', stuk);
  if (!gezien) throw fout('In dit bestand staan geen toetsvragen die wij kennen. Kies bij het exporteren voor QTI of Moodle XML.');
  if (vragen.length > MAX_VRAGEN) throw fout('Dit zijn ' + vragen.length + ' vragen. Voer er hooguit ' + MAX_VRAGEN + ' per keer in.');
  return { vragen, nietMee: [...mist].map(([wat, aantal]) => ({ wat, aantal })) };
}

module.exports = { leesVragen, MAX_VRAGEN, MAX_OPTIES, MAX_OOK };
