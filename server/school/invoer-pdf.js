/* School (deelmodule): de tekst van een pdf, geknipt op de koppen. Hoort bij
   ./invoer-lezer.js.

   Een pdf is een afdruk en geen document: volgorde, alinea's en koppen zijn
   afgeleid uit de opmaak (./pdf-opmaak.js). Een scan zonder tekst wordt
   geweigerd met uitleg; er wordt niets geraden uit een plaatje. */
'use strict';
const { fout } = require('./invoer-xml');
const { open } = require('./pdf-objecten');
const { lezer } = require('./pdf-pagina');
const { volgorde, zonderRand, alineas, midden, onleesbaar } = require('./pdf-opmaak');
const { knipOpKoppen } = require('./invoer-word');

function leesPdf(buf, mist) {
  const doc = open(buf), lees = lezer(doc), bladen = [];
  let leeg = 0, tekens = 0, kwijt = 0, bijzaak = 0;
  for (const p of doc.paginas) {
    const b = lees(p);
    for (let i = 0; i < b.beelden; i++) mist.bij('Afbeeldingen');
    bijzaak += b.bijzaak;
    if (!b.stukjes.length) { leeg++; if (b.beelden) mist.bij('Pagina\'s zonder leesbare tekst (een scan of alleen beeld)', 'pagina ' + (doc.paginas.indexOf(p) + 1)); continue; }
    const maat = midden(b.stukjes.map(s => s.maat));
    bladen.push({ hoog: b.hoog, blokken: volgorde(b.stukjes, maat) });
    for (const s of b.stukjes) { tekens += s.t.length; kwijt += onleesbaar(s.t); }
  }
  if (!bladen.length) throw fout('In deze pdf staat geen tekst, alleen beeld. Dat is meestal een scan. Gebruik het originele bestand, of een pdf waarin u de tekst kunt selecteren.');
  if (kwijt > 0.2 * tekens) throw fout('De letters in deze pdf zijn niet terug te lezen als tekst. Gebruik het originele bestand, bijvoorbeeld Word of PowerPoint.');
  const rand = zonderRand(bladen) + bijzaak;
  for (let i = 0; i < rand; i++) mist.bij('Kop- en voetregels en paginanummers');
  for (let i = 0; i < kwijt; i++) mist.bij('Tekens die wij niet konden lezen (staan er als \uFFFD)');
  const uit = knipOpKoppen(alineas(bladen));
  if (!uit.length) throw fout('In deze pdf staat geen tekst die wij kunnen overnemen.');
  return uit;
}

module.exports = { leesPdf };
