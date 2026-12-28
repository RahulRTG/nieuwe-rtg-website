/* RTG School: hoe een kerndoel en een les eruitzien voor wie ze nakijkt
   (./nakijken.js). Alles wat een leerling of leraar van ons krijgt staat erbij,
   met de antwoorden: een vakspecialist kan niet keuren wat hij niet ziet. */
(function () {
  'use strict';
  var SOORT = { stap: 'Stap voor stap', visueel: 'Met een beeld', analogie: 'Met een vergelijking', praktijk: 'In de praktijk', eenvoudig: 'Eenvoudiger', verhaal: 'Met een verhaal' };
  var alinea = function (t) { return '<p class="leeg">' + esc(t) + '</p>'; };
  function lesBeeld(d) {
    var deel = function (kop, lijf) { return lijf ? '<div class="vakkop">' + kop + '</div>' + lijf : ''; };
    var punten = function (l) { return l.length ? '<ul class="leeg">' + l.map(function (x) { return '<li>' + esc(typeof x === 'string' ? x : (SOORT[x.soort] || x.soort) + ': ' + x.tekst) + '</li>'; }).join('') + '</ul>' : ''; };
    return '<h3>' + esc(d.naam) + '</h3>' + alinea('Groep ' + d.groep + (d.vereist.length ? '. Bouwt voort op: ' + d.vereist.join(', ') : '')) +
      deel('De les', alinea(d.les)) + deel('Andere uitleg', punten(d.uitleg)) + deel('Vragen in deze les', punten(d.vormen)) +
      deel('Voorbeelden, met het goede antwoord', d.voorbeelden.map(function (v) {
        return '<div class="doel"><span>' + esc(v.vraag) + (v.opties ? '<br><span class="school-doel-reden">Keuzes: ' + v.opties.map(esc).join(' · ') + '</span>' : '') + '</span><b>' + esc(v.antwoord) + '</b></div>'; }).join('')) +
      (d.maken ? deel('De opdracht', alinea(d.maken.opdracht) + punten(d.maken.punten || []) + (d.maken.let ? alinea('Voor de leraar: ' + d.maken.let) : '')) : '');
  }
  function eisBeeld(e) {
    return '<h3>' + esc(e.code) + ' · ' + esc(e.kort) + '</h3>' + alinea(e.tekst) + (e.gaatOm.length ? '<div class="vakkop">Hierbij gaat het om</div><ul class="leeg">' + e.gaatOm.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
      '<div class="vakkop">Onze leerdoelen hierbij</div>' + (e.doelen.length ? '<ul class="leeg">' + e.doelen.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : alinea('Geen. Wij denken dat dit iets van de school vraagt en niet van een les.'));
  }
  window.RTGNakijkBeeld = { alinea: alinea, les: lesBeeld, eis: eisBeeld };
})();
