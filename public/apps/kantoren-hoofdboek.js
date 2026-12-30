/* Het hoofdboek in de kamer RTG Rekening: één optelling over RTG Pay en RTG Rekening heen,
   met klantgeld en geld van RTG uit elkaar (server/kern/bank/hoofdboek.js). Alleen lezen. */
(function () {
  'use strict';
  var euro = function (c) { return new Intl.NumberFormat(document.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' }).format((c || 0) / 100); };
  function teken(h) {
    var vak = document.getElementById('bankHoofdboek'); if (!vak || !h) return;
    vak.textContent = '';
    var p = function (t, vet) { var e = document.createElement('p'), b = vet ? e.appendChild(document.createElement('b')) : e; b.textContent = t; vak.appendChild(e); };
    p(h.klopt ? 'Het hoofdboek sluit.' : 'Het hoofdboek sluit niet. Zoek dit uit voordat er nieuw geld beweegt.', true);
    [['Van klanten', h.klantCenten], ['Uitgeleend aan klanten', h.kredietCenten], ['Van RTG', h.eigenCenten], ['Voor derden', h.derdenCenten],
      ['Hoort bij de betaalpartner te staan', h.buitenCenten]].forEach(function (r) { p(r[0] + ': ' + euro(r[1])); });
    if (h.nietGedektCenten) p('Klantgeld dat niet door geld bij de partner is gedekt: ' + euro(h.nietGedektCenten) + '.', true);
    if (h.deelboeken.pay) p('RTG Pay sluit niet: verschil ' + euro(h.deelboeken.pay) + '.');
    if (h.deelboeken.bank) p('RTG Rekening sluit niet: verschil ' + euro(h.deelboeken.bank) + '.');
    if (h.brugCenten) p('Tussen de twee deelboeken staat nog ' + euro(h.brugCenten) + '.');
    h.openOvergangen.forEach(function (o) { p('Halve overgang ' + o.ref + ': ' + euro(o.bedragCenten) + ', alleen in ' + o.boeken.map(function (b) { return b === 'pay' ? 'RTG Pay' : 'RTG Rekening'; }).join(' en ') + ' of met verschil.'); });
    h.onbekend.forEach(function (o) { p('Niet ingedeelde rekening ' + o.rekening + ': ' + euro(o.centen) + '.'); });
  }
  window.RTGHoofdboek = { teken: teken };
})();
