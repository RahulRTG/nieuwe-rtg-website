/* RTG School Partner: een pdf lichter maken voordat hij weg gaat. Hoort bij
   invoer.js.

   Bijna alles in een pdf is beeld en lettertype. Dat wordt niet overgenomen, dus
   het verlaat deze computer niet: de browser laat de plek staan en haalt de
   inhoud eruit. De tekst lezen en het bestand keuren doet de server. */
window.SPart = window.SPart || {};
window.SPart.invoerPdf = (function () {
  'use strict';
  var MAX = 5.5 * 1024 * 1024, GROOT = 150 * 1024 * 1024;
  var WEG = /\/Subtype\s*\/(?:Image|Type1C|CIDFontType0C|OpenType|XML)\b|\/Length1\b|\/FunctionType\b|\/Type\s*\/EmbeddedFile\b/;

  async function is(file) { return new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer()).indexOf('%PDF-') >= 0; }

  async function licht(file) {
    if (file.size > GROOT) throw new Error('Deze pdf is groter dan 150 MB. Voer hem in delen in.');
    var s = new TextDecoder('latin1').decode(await file.arrayBuffer()), delen = [], van = 0, p = 0, maat = 0;
    function houd(a, b) { if (b > a) { delen.push(file.slice(a, b)); maat += b - a; } }
    for (;;) {
      var i = s.indexOf('stream', p); if (i < 0) break;
      p = i + 6;
      if (!/>>\s*$/.test(s.slice(Math.max(0, i - 12), i))) continue;
      var kop = s.slice(Math.max(0, i - 4000), i); kop = kop.slice(kop.lastIndexOf(' obj') + 1);
      var begin = i + 6; if (s[begin] === '\r') begin++; if (s[begin] === '\n') begin++;
      var n = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(kop), eind = n ? begin + Number(n[1]) : -1;
      if (eind < 0 || !/^\s{0,4}endstream/.test(s.slice(eind, eind + 14))) eind = s.indexOf('endstream', begin);
      if (eind < 0) break;
      if (WEG.test(kop)) { houd(van, begin); van = eind; }
      p = eind + 9;
    }
    houd(van, file.size);
    if (maat > MAX) throw new Error('Deze pdf is ook zonder beeld te groot. Voer hem in delen in.');
    return new Blob(delen, { type: 'application/pdf' });
  }
  return { is: is, licht: licht };
})();
