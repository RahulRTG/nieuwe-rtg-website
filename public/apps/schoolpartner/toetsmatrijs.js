/* RTG School Partner: de toetsmatrijs. Onder de aangevinkte leerdoelen staat
   hoeveel vragen elk doel krijgt en welk deel van de toets dat is. "Kijk na"
   vraagt de toetskeuring wat deze verdeling meet; u beslist zelf.

   app-03.js leest hier de aantallen uit als u de toets klaarzet. */
window.SPart = window.SPart || {};
window.SPart.toetsmatrijs = (function () {
  'use strict';
  var bewaard = {};
  var q = function (id) { return document.getElementById(id); };
  function gekozen() { return Array.prototype.slice.call(document.querySelectorAll('#tDoelen input:checked')); }

  function toon() {
    var P = window.SPart, vak = q('tMatrijs'), rij = gekozen();
    if (!vak) return;
    if (!rij.length) { vak.innerHTML = ''; return; }
    vak.innerHTML = '<div class="kop ds-inhoud-mt50">Toetsmatrijs</div>' + rij.map(function (b) {
      var naam = b.dataset.naam || b.value;
      return '<div class="item"><span>' + P.esc(naam) + ' <span class="stil" data-tmdeel="' + P.esc(b.value) + '"></span></span>' +
        '<input class="veld ds-inhoud-kolom9" type="number" min="1" max="10" value="' + (bewaard[b.value] || Number(b.dataset.vragen) || 3) + '" data-tmaantal="' + P.esc(b.value) + '" aria-label="Aantal vragen over ' + P.esc(naam) + '"></div>';
    }).join('') + '<div class="rij ds-inhoud-mt50"><span class="stil" id="tmTotaal" role="status"></span><button class="knop" id="tmKijk" type="button">Kijk na wat dit meet</button></div><div class="stil" id="tmUit"></div>';
    vak.querySelectorAll('[data-tmaantal]').forEach(function (v) { v.addEventListener('input', tel); });
    q('tmKijk').addEventListener('click', kijk);
    tel();
  }
  function lees() {
    var uit = {};
    document.querySelectorAll('#tMatrijs [data-tmaantal]').forEach(function (v) {
      uit[v.dataset.tmaantal] = Math.min(10, Math.max(1, Math.round(Number(v.value)) || 1));
    });
    return uit;
  }
  function tel() {
    var a = lees(), totaal = Object.keys(a).reduce(function (n, d) { return n + a[d]; }, 0);
    Object.assign(bewaard, a);
    document.querySelectorAll('#tMatrijs [data-tmdeel]').forEach(function (s) { s.textContent = Math.round(a[s.dataset.tmdeel] / totaal * 100) + '% van de toets'; });
    q('tmTotaal').textContent = totaal + (totaal === 1 ? ' vraag' : ' vragen') + ' in totaal';
    q('tmUit').textContent = '';
  }
  function kijk() {
    var P = window.SPart, a = lees();
    P.kl('/school/toets/keuring', { doelen: Object.keys(a), aantallen: a, bron: q('tBron').value }).then(function (r) {
      if (!q('tmUit')) return;
      if (r.body.error) return P.meld(r.body.error);
      q('tmUit').innerHTML = '<p>Naar schatting ' + r.body.minuten + ' minuten. ' + P.esc(r.body.oordeel) + '</p>' +
        r.body.opmerkingen.map(function (x) { return '<p>' + P.esc(x.wat) + ' ' + P.esc(x.wat_nu) + '</p>'; }).join('');
    });
  }
  document.addEventListener('change', function (e) { if (e.target.closest && e.target.closest('#tDoelen')) toon(); });
  return { toon: toon, lees: lees };
})();
