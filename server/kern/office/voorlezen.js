'use strict';
const { poort } = require('./uitgangspoort');
const { voorlezen } = require('../../lib/voorlezen-regels');
// Zelfde leesrecht als het scherm; geen extra deelrecht. Iedere pagina blijft
// onder de motorgrens, zonder de rest van het document stil weg te laten.
async function leesDocument(d, vraag) {
  if (d.soort !== 'tekst') return { status: 400, error: 'Deze voorlezer leest tekstdocumenten in het Nederlands.' };
  const tekst = String(d.inhoud.tekst || '').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const start = vraag && vraag.start !== undefined ? vraag.start : 0;
  if (!Number.isInteger(start) || start < 0 || start >= tekst.length)
    return { status: 400, error: 'Geen tekst om vanaf deze positie voor te lezen.' };
  let eind = Math.min(start + 1500, tekst.length);
  if (eind < tekst.length) {
    const spatie = tekst.lastIndexOf(' ', eind);
    if (spatie > start + 1000) eind = spatie + 1;
  }
  const { classificatie, label } = poort(d, 'lijst');
  const transcript = 'Classificatie: ' + label + '. ' + tekst.slice(start, eind);
  const r = await voorlezen(transcript);
  return { ...r, transcript: r.error ? undefined : transcript, classificatie, label, start, volgende: eind < tekst.length ? eind : null,
    totaal: tekst.length, gewijzigd: d.gewijzigd };
}
module.exports = { leesDocument };
