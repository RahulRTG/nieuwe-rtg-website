/* Een verplaatsbaar HTML-blok herkennen en dezelfde index terugzoeken.
   Padtoets, vingerafdruk en soortbeleid blijven gedeeld met de uitlevering. */
'use strict';
module.exports = ({ soort, TAG, goedePagina, DREMPEL, codeer, vinger }) => {
  /* ---- de pagina-kant: blok eruit, verwijzing ervoor in de plaats ---- */
  function herschrijfHtml(html, paginaPad) {
    if (!soort.aan) return html;
    if (!goedePagina(String(paginaPad || ''))) return html;
    const open = '<' + soort.naam;
    if (html.indexOf(open) === -1 && html.indexOf(open.toUpperCase()) === -1) return html;
    let index = -1;
    TAG.lastIndex = 0;
    return html.replace(TAG, (heel, attrs, inhoud) => {
      index++;
      if (String(attrs || '').trim() !== '') return heel;   // niet kaal: laten staan
      if (inhoud.length < DREMPEL) return heel;
      if (!soort.magVerhuizen(inhoud)) return heel;
      return soort.verwijzing(soort.PAD + '?f=' + codeer(paginaPad) + '&i=' + index +
        '&v=' + vinger(inhoud));
    });
  }

  /* ---- de uitleverkant: het blok terugzoeken in de bron ---- */
  function blokUit(html, index) {
    let i = -1, gevonden = null;
    TAG.lastIndex = 0;
    html.replace(TAG, (heel, attrs, inhoud) => {
      i++;
      if (i === index) gevonden = { attrs: String(attrs || '').trim(), inhoud };
      return heel;
    });
    return gevonden;
  }

  return { herschrijfHtml, blokUit };
};
