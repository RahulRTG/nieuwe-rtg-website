/* RTG School Partner: een cursusexport lichter maken voordat hij weg gaat.
   Hoort bij invoer.js.

   Een cursus is al snel honderden MB's, en bijna alles daarvan is beeld en
   geluid dat niet wordt overgenomen. Daarom leest de browser alleen de
   inhoudsopgave van de zip en pakt hij de tekstdelen eruit. De rest verlaat
   deze computer niet. Uitpakken en keuren doet de server. */
window.SPart = window.SPart || {};
window.SPart.invoerPakket = (function () {
  'use strict';
  var TEKST = /\.(xml|rels|x?html?)$/i, STUK = 'Dit bestand is geen leesbare Word, PowerPoint, pdf of cursusexport.', MAX = 4 * 1024 * 1024;
  function fout(t) { return new Error(t); }
  async function kijk(file, van, tot) { return new DataView(await file.slice(van, tot).arrayBuffer()); }

  async function licht(file) {
    var staartVan = Math.max(0, file.size - 65557), st = await kijk(file, staartVan, file.size), e = -1, i;
    if (st.byteLength > 1 && staartVan === 0 && st.getUint16(0, true) === 0x8b1f) throw fout('Dit lijkt een reservekopie van Moodle. Kies in Moodle voor IMS Common Cartridge.');
    for (i = st.byteLength - 22; i >= 0; i--) if (st.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw fout(STUK);
    var aantal = st.getUint16(e + 10, true), lang = st.getUint32(e + 12, true), start = st.getUint32(e + 16, true);
    if (aantal === 0xffff || start === 0xffffffff || start + lang > file.size) throw fout('Dit pakket is te groot om in een keer te lezen. Exporteer de cursus in delen.');
    var map = await kijk(file, start, start + lang), p = 0, delen = [], kaart = [], plek = 0, n = 0;
    for (i = 0; i < aantal; i++) {
      if (p + 46 > map.byteLength || map.getUint32(p, true) !== 0x02014b50) throw fout(STUK);
      var nl = map.getUint16(p + 28, true), groot = map.getUint32(p + 20, true), lok = map.getUint32(p + 42, true);
      var eind = p + 46 + nl + map.getUint16(p + 30, true) + map.getUint16(p + 32, true);
      if (eind > map.byteLength) throw fout(STUK);
      if (TEKST.test(new TextDecoder().decode(new Uint8Array(map.buffer, p + 46, nl)))) {
        var kop = await kijk(file, lok, lok + 30);
        if (kop.byteLength < 30 || kop.getUint32(0, true) !== 0x04034b50) throw fout(STUK);
        var heel = 30 + kop.getUint16(26, true) + kop.getUint16(28, true) + groot;
        if (plek + heel > MAX) throw fout('De tekst in dit bestand is samen groter dan 4 MB. Voer het in delen in.');
        var regel = new Uint8Array(map.buffer.slice(p, eind));
        new DataView(regel.buffer).setUint32(42, plek, true);
        delen.push(file.slice(lok, lok + heel)); kaart.push(regel); plek += heel; n++;
      }
      p = eind;
    }
    var maat = kaart.reduce(function (s, r) { return s + r.length; }, 0), slot = new DataView(new ArrayBuffer(22));
    slot.setUint32(0, 0x06054b50, true); slot.setUint16(8, n, true); slot.setUint16(10, n, true);
    slot.setUint32(12, maat, true); slot.setUint32(16, plek, true);
    return new Blob(delen.concat(kaart, [slot.buffer]), { type: 'application/zip' });
  }
  function dataUrl(blob) {
    return new Promise(function (ok, mis) {
      var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { mis(fout('Dit bestand kan niet worden gelezen.')); };
      r.readAsDataURL(blob);
    });
  }
  return { licht: licht, dataUrl: dataUrl };
})();
