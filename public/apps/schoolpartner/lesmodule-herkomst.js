/* RTG School Partner: waar lesmateriaal over gaat en van wie het is. Hoort bij
   lesmodules.js.

   Eigen uitleg en een link mogen een leerdoel noemen; dan tellen ze mee in het
   leerplan. Bij een link hoort dan ook op welke grond u hem gebruikt. Trekt u
   dat recht in, dan gaat het stuk na bewaren meteen dicht voor de klas. */
window.SPart = window.SPart || {};
window.SPart.herkomst = (function () {
  var q = function (id) { return document.getElementById(id); };
  var GROND = { 'open-licentie': 'Open licentie', licentie: 'Licentie van de school', 'eigen-werk': 'Eigen werk' };
  function esc(t) { return window.SPart.esc(t); }

  function velden(soort) {
    if (soort !== 'uitleg' && soort !== 'link') return '';
    return '<input class="veld h-mt50" id="stDoel" maxlength="80" placeholder="Leerdoel (mag leeg)" aria-label="Leerdoel van dit stuk">' +
      (soort === 'link' ? '<div class="rij h-mt50"><select class="veld" id="stGrond" aria-label="Op welke grond gebruikt u dit"><option value="">Gebruiksrecht nog niet vastgelegd</option>' +
        Object.keys(GROND).map(function (g) { return '<option value="' + g + '">' + GROND[g] + '</option>'; }).join('') + '</select>' +
        '<input class="veld" id="stHouder" maxlength="120" placeholder="Maker of uitgever" aria-label="Maker of uitgever">' +
        '<label class="stil">Mag tot en met <input class="veld" id="stTot" type="date"></label></div>' : '');
  }

  function lees(stuk) {
    if (q('stDoel') && q('stDoel').value.trim()) stuk.doel = q('stDoel').value.trim();
    if (q('stGrond') && q('stGrond').value) stuk.gebruik = { grond: q('stGrond').value, houder: q('stHouder').value.trim(), tot: q('stTot').value };
  }

  function regel(s) {
    var g = s.gebruik;
    return (s.doel ? ' · ' + esc(s.doel) : '') + (g ? ' · ' + GROND[g.grond] + ', ' + esc(g.houder) + (g.tot ? ' tot en met ' + esc(g.tot) : '') +
      (g.ingetrokken ? ' · recht ingetrokken' : '') : '');
  }

  function knop(s, i) {
    return s.gebruik ? '<button class="knop" data-recht="' + i + '">' + (s.gebruik.ingetrokken ? 'Mag weer gebruikt worden' : 'Trek het recht in') + '</button> ' : '';
  }

  function bind(vak, stukken, teken) {
    vak.querySelectorAll('[data-recht]').forEach(function (b) {
      b.addEventListener('click', function () {
        var g = stukken[Number(b.dataset.recht)].gebruik;
        g.ingetrokken = !g.ingetrokken; teken();
      });
    });
  }
  return { velden: velden, lees: lees, regel: regel, knop: knop, bind: bind };
})();
