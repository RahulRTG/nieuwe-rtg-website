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

  // waaruit de docent kiest; een mondelinge toets kan niet in een les
  var LIJST = { opdracht: ['/school/opdracht/lijst', 'opdrachten'], toets: ['/school/toets/lijst', 'toetsen'], tekst: ['/school/tekst/lijst', 'teksten'] };
  function keuzes(s) {
    return window.SPart.kl(LIJST[s][0]).then(function (r) { return (r.body[LIJST[s][1]] || []).filter(function (t) { return t.soort !== 'mo'; }); });
  }

  // een tekst uit LibraryOS: de maker biedt hem aan, de docent leest hem eerst
  function lezen(s) {
    if (s.soort === 'casus') return window.SPart.lescasus.lezen(s);
    if (s.soort !== 'tekst') return '';
    if (s.dicht) return '<p class="stil">' + esc(s.dicht) + ' De klas ziet deze tekst niet.</p>';
    if (!s.delen) return '<p class="stil">Bewaar de module als concept om de tekst hier te lezen voordat de klas hem ziet.</p>';
    return '<details class="ds-inhoud-my40"><summary>Lees de tekst</summary>' + s.delen.map(function (d) {
      return '<b>' + esc(d.titel) + '</b><div class="ds-schooltekst">' + esc(d.tekst) + '</div>';
    }).join('') + '<p class="stil">Bron: ' + esc(s.bron) + '</p></details>';
  }

  // de tekst zelf blijft bij LibraryOS en gaat dus niet mee terug
  function kaal(s) { return s.soort === 'tekst' ? { id: s.id, soort: s.soort, titel: s.titel, ref: s.ref } : s; }

  function velden(soort, teksten) {
    if (soort === 'tekst') return '<p class="stil">' + (teksten.length ? teksten.map(function (t) { return esc(t.titel) + ' van ' + esc(t.van); }).join('; ') + '. RTG heeft deze teksten niet nagekeken.'
      : 'Er is nog geen tekst vrijgegeven voor uw school. Een maker doet dat in LibraryOS met uw schoolcode.') + '</p>';
    if (['uitleg', 'link', 'casus'].indexOf(soort) < 0) return '';
    return '<input class="veld ds-inhoud-mt50" id="stDoel" maxlength="80" placeholder="Leerdoel (mag leeg)" aria-label="Leerdoel van dit stuk">' +
      (soort === 'link' ? '<div class="rij ds-inhoud-mt50"><select class="veld" id="stGrond" aria-label="Op welke grond gebruikt u dit"><option value="">Gebruiksrecht nog niet vastgelegd</option>' +
        Object.keys(GROND).map(function (g) { return '<option value="' + g + '">' + GROND[g] + '</option>'; }).join('') + '</select>' +
        '<input class="veld" id="stHouder" maxlength="120" placeholder="Maker of uitgever" aria-label="Maker of uitgever">' +
        '<label class="stil">Mag tot en met <input class="veld" id="stTot" type="date"></label></div>' : '');
  }

  function lees(stuk) {
    if (q('stDoel') && q('stDoel').value.trim()) stuk.doel = q('stDoel').value.trim();
    if (q('stGrond') && q('stGrond').value) stuk.gebruik = { grond: q('stGrond').value, houder: q('stHouder').value.trim(), tot: q('stTot').value };
  }

  function doel(s) { q('stDoel').value = s.doel || ''; }

  function regel(s) {
    var g = s.gebruik;
    return (s.doel ? ' · ' + esc(s.doel) : '') + (g ? ' · ' + GROND[g.grond] + ', ' + esc(g.houder) + (g.tot ? ' tot en met ' + esc(g.tot) : '') +
      (g.ingetrokken ? ' · recht ingetrokken' : '') : '');
  }

  function knop(s, i) {
    return s.soort === 'casus' ? '<button class="knop" data-casus="' + i + '">Pas aan</button> ' : s.gebruik ? '<button class="knop" data-recht="' + i + '">' + (s.gebruik.ingetrokken ? 'Mag weer gebruikt worden' : 'Trek het recht in') + '</button> ' : '';
  }

  function bind(vak, stukken, teken) {
    vak.querySelectorAll('[data-recht]').forEach(function (b) {
      b.addEventListener('click', function () {
        var g = stukken[Number(b.dataset.recht)].gebruik;
        g.ingetrokken = !g.ingetrokken; teken();
      });
    });
  }
  return { velden: velden, lezen: lezen, keuzes: keuzes, kaal: kaal, lees: lees, doel: doel, regel: regel, knop: knop, bind: bind };
})();
