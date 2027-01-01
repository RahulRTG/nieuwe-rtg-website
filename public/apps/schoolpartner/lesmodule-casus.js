/* RTG School Partner: een praktijkcasus schrijven. Hoort bij lesmodules.js.

   U beschrijft de situatie, en per stap wat de leerling kan doen en wat er dan
   gebeurt. Minstens een keuze laat de leerling verder gaan. Bij een andere keuze
   leest hij het gevolg en kiest hij opnieuw; dat ziet u niet terug. */
window.SPart = window.SPart || {};
window.SPart.lescasus = (function () {
  'use strict';
  var STAPPEN = [], BEGIN = '', BEZIG = null;
  var esc = function (t) { return window.SPart.esc(t); };
  var leeg = function () { return { tekst: '', gevolg: '', goed: false }; };
  var nieuw = function () { return { vraag: '', keuzes: [leeg(), leeg()] }; };

  function begin(s) { BEZIG = s || null; BEGIN = s ? s.casus.begin : ''; STAPPEN = s ? JSON.parse(JSON.stringify(s.casus.stappen)) : [nieuw()]; }

  function keuze(k, i, j) {
    var hier = 'data-stap="' + i + '" data-keuze="' + j + '"', n = 'stap ' + (i + 1) + ', keuze ' + (j + 1);
    return '<div class="item"><span class="ds-schoolveld"><input class="veld" ' + hier + ' data-veld="tekst" maxlength="300" placeholder="Keuze ' + (j + 1) + '" aria-label="Tekst van ' + n + '" value="' + esc(k.tekst) + '">' +
      '<input class="veld ds-inhoud-mt50" ' + hier + ' data-veld="gevolg" maxlength="600" placeholder="Wat gebeurt er dan?" aria-label="Gevolg van ' + n + '" value="' + esc(k.gevolg) + '">' +
      '<span class="rij ds-inhoud-mt50"><label class="stil ds-schoolkeuze"><input type="checkbox" ' + hier + ' data-veld="goed"' + (k.goed ? ' checked' : '') + '> Hiermee gaat de leerling verder</label>' +
      (STAPPEN[i].keuzes.length > 2 ? '<button class="knop" type="button" data-keuzeweg="' + i + '|' + j + '" aria-label="Haal ' + n + ' weg">Haal weg</button>' : '') + '</span></span></div>';
  }
  function velden() {
    return '<textarea class="ds-schoolschrijf veld" data-casusbegin rows="3" maxlength="2000" placeholder="De situatie. Bijvoorbeeld: je werkt achter de balie en een gast komt boos binnen." aria-label="De situatie">' + esc(BEGIN) + '</textarea>' +
      STAPPEN.map(function (s, i) {
        return '<div class="ds-inhoud-mt60"><div class="kop">Stap ' + (i + 1) + '</div><textarea class="ds-schoolschrijf veld" data-stap="' + i + '" data-veld="vraag" rows="2" maxlength="600" placeholder="Wat moet de leerling nu beslissen?" aria-label="Vraag van stap ' + (i + 1) + '">' + esc(s.vraag) + '</textarea>' +
          s.keuzes.map(function (k, j) { return keuze(k, i, j); }).join('') + '<div class="rij ds-inhoud-mt50">' +
          (s.keuzes.length < 4 ? '<button class="knop" type="button" data-keuzebij="' + i + '">Nog een keuze</button>' : '') +
          (STAPPEN.length > 1 ? '<button class="knop" type="button" data-stapweg="' + i + '">Haal stap ' + (i + 1) + ' weg</button>' : '') + '</div></div>';
      }).join('') +
      (STAPPEN.length < 8 ? '<div class="rij ds-inhoud-mt50"><button class="knop" type="button" data-stapbij>Nog een stap</button></div>' : '');
  }
  /* Tekent zichzelf in `plek`; wat u typt staat meteen in STAPPEN. */
  function teken(plek, richt) {
    plek.innerHTML = velden();
    plek.oninput = function (e) {
      var d = e.target.dataset, waarde = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if ('casusbegin' in d) { BEGIN = waarde; return; }
      if (!d.veld) return;
      var s = STAPPEN[d.stap]; if ('keuze' in d) s.keuzes[d.keuze][d.veld] = waarde; else s[d.veld] = waarde;
    };
    plek.onclick = function (e) {
      var k = e.target.closest('button'), d = k && k.dataset, p;
      if (!d) return;
      if ('stapbij' in d) { STAPPEN.push(nieuw()); p = '[data-stap="' + (STAPPEN.length - 1) + '"]'; }
      else if (d.keuzebij) { STAPPEN[d.keuzebij].keuzes.push(leeg()); p = '[data-stap="' + d.keuzebij + '"][data-keuze="' + (STAPPEN[d.keuzebij].keuzes.length - 1) + '"]'; }
      else if (d.stapweg) { STAPPEN.splice(Number(d.stapweg), 1); p = '[data-casusbegin]'; }
      else if (d.keuzeweg) { p = d.keuzeweg.split('|'); STAPPEN[p[0]].keuzes.splice(Number(p[1]), 1); p = '[data-stap="' + p[0] + '"]'; }
      else return;
      teken(plek, p);
    };
    if (richt) plek.querySelector(richt).focus();
  }

  /* Zelfde regels als kern/lescasus.js, zodat u het hier al leest; de server beslist. */
  function lees() {
    if (!BEGIN.trim()) return { fout: 'Beschrijf eerst de situatie van de casus.' };
    for (var i = 0; i < STAPPEN.length; i++) {
      var s = STAPPEN[i], goed = s.keuzes.filter(function (k) { return k.goed; }).length, nr = 'Stap ' + (i + 1) + ': ';
      if (!s.vraag.trim()) return { fout: nr + 'schrijf op wat de leerling moet beslissen.' };
      if (s.keuzes.some(function (k) { return !k.tekst.trim() || !k.gevolg.trim(); })) return { fout: nr + 'schrijf bij elke keuze ook wat er dan gebeurt.' };
      if (!goed) return { fout: nr + 'geef aan met welke keuze de leerling verder mag.' };
      if (goed === s.keuzes.length) return { fout: nr + 'als elke keuze goed is, valt er niets te beslissen.' };
    }
    return { casus: JSON.parse(JSON.stringify({ begin: BEGIN, stappen: STAPPEN })), bezig: BEZIG };
  }

  // nalezen: voor uzelf, voor een collega en in de leerlijn van de school
  function lezen(s) {
    return '<details class="ds-inhoud-my40"><summary>Lees de casus</summary><div class="ds-schooltekst">' + esc(s.casus.begin) + '</div>' + s.casus.stappen.map(function (x, i) {
      return '<p><b>' + (i + 1) + '. ' + esc(x.vraag) + '</b></p>' + x.keuzes.map(function (k) {
        return '<p class="stil">' + (k.goed ? '<b>Verder:</b> ' : 'Opnieuw: ') + esc(k.tekst) + '<br>' + esc(k.gevolg) + '</p>';
      }).join('');
    }).join('') + '</details>';
  }
  return { begin: begin, teken: teken, lees: lees, lezen: lezen };
})();
