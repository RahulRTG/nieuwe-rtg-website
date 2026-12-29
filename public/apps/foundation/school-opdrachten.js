/* RTF School, gezinskant: opdrachten inleveren, het oordeel lezen, en feedback
   geven op het werk van een klasgenoot.

   Vier dingen die dit scherm van de server overneemt:

   1. JE ZIET VOORAF WAAROP WORDT GELET. De rubric staat bij de opdracht en niet
      pas onder het cijfer.
   2. INLEVEREN DOE JE ZELF. Een ouder kijkt mee en ziet de stand.
   3. TE LAAT INLEVEREN KAN. De dag staat er zoals de leraar hem zette, zonder
      aftelklok en zonder rode kleur.
   4. FEEDBACK HEEFT GEEN NAAM, en gaat eerst langs de leraar.

   Wat je typt blijft op dit toestel in het vak staan tot je inlevert; het wordt
   nergens stilletjes bewaard. Vandaar de waarschuwing bij het sluiten. */
(function () {
  'use strict';
  var esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var wortel = null, GEWIJZIGD = false, OUDER = {}, BIJ = window.SchoolBijlage;
  var STAND = { 'nog-niet': 'Nog niet ingeleverd', ingeleverd: 'Ingeleverd, je leraar kijkt ernaar', terug: 'Terug van je leraar', beoordeeld: 'Beoordeeld' };

  function rubric(o) {
    if (!o.rubric.length) return '';
    var s = (o.beoordeling && o.beoordeling.scores) || {};
    return '<details class="mini h-my40"' + (o.beoordeling ? ' open' : '') + '><summary>Hier let je leraar op</summary>' + o.rubric.map(function (c) {
      return '<div class="h-my35"><b>' + esc(c.naam) + '</b><br>' + c.niveaus.map(function (n, i) {
        return s[c.id] === i ? '<b>' + esc(n.naam) + ' (dit is het bij jou)</b>' : esc(n.naam);
      }).join(' · ') + '</div>';
    }).join('') + '</details>';
  }

  function blok(x, o, ouder) {
    var sleutel = esc(x.klas.code) + '|' + esc(o.id);
    return '<div class="h-my40"><b>' + esc(o.titel) + '</b> <span class="mini">' + esc(o.vak) + (o.deadline ? ' · voor ' + esc(o.deadline) : '') + '</span>' +
      '<div class="mini">' + STAND[o.stand] + (o.groep.length ? ' · samen met ' + o.groep.map(esc).join(', ') : '') + '</div>' +
      (o.uitleg ? '<div class="ds-schooltekst">' + esc(o.uitleg) + '</div>' : '') + rubric(o) +
      (o.terug ? '<div class="mini"><b>Je leraar schreef:</b><div class="ds-schooltekst">' + esc(o.terug) + '</div></div>' : '') +
      (o.beoordeling ? '<div class="mini">' + (o.beoordeling.cijfer ? '<b>Cijfer: ' + o.beoordeling.cijfer + '</b>' : '') +
        (o.beoordeling.feedback ? '<div class="ds-schooltekst">' + esc(o.beoordeling.feedback) + '</div>' : '') + '</div>' : '') +
      BIJ.gesproken(sleutel, o) +
      o.vanKlasgenoten.map(function (f) {
        return '<div class="mini h-my35"><b>Een klasgenoot vond sterk:</b> ' + esc(f.sterk) + '<br><b>Tip:</b> ' + esc(f.tip) + '</div>';
      }).join('') +
      BIJ.vak(sleutel, o, ouder) +
      (ouder ? (o.kanInleveren ? '<div class="mini">' + esc(x.kind.naam) + ' levert zelf in, op het eigen profiel.</div>' : '')
        : o.kanInleveren
          ? '<textarea class="ds-schoolschrijf veld h-mt50" rows="8" maxlength="20000" data-werk="' + sleutel + '" aria-label="Jouw werk voor ' + esc(o.titel) + '" placeholder="Schrijf hier je werk">' + esc(o.tekst) + '</textarea>' +
            '<button class="knop mini" data-inleveren="' + sleutel + '">' + (o.versies ? 'Lever een nieuwe versie in' : 'Lever in') + '</button>'
          : (o.tekst ? '<details class="mini"><summary>Jouw werk</summary><div class="ds-schooltekst">' + esc(o.tekst) + '</div></details>' : '<div class="mini">' + esc(o.waaromNiet || '') + '</div>')) +
      (ouder ? '' : o.teLezen.map(function (p) {
        return '<div class="kaart blok h-mt50"><b>Lees het werk van een klasgenoot</b>' +
          '<div class="ds-schooltekst">' + esc(p.tekst) + '</div>' +
          '<input class="veld" maxlength="600" data-sterk="' + esc(p.id) + '" placeholder="Wat is er sterk?" aria-label="Wat is er sterk?">' +
          '<input class="veld" maxlength="600" data-tip="' + esc(p.id) + '" placeholder="Eén tip" aria-label="Eén tip">' +
          '<button class="knop mini" data-geef="' + sleutel + '|' + esc(p.id) + '">Geef feedback</button>' +
          '<div class="mini">Je leraar leest het eerst. Je klasgenoot ziet niet van wie het komt.</div></div>';
      }).join('')) +
      window.SchoolReactie.vak(sleutel, o, ouder, x.kind.naam) +
      '<div class="mini" role="status" data-meld="' + sleutel + '"></div></div>';
  }

  async function laad() {
    if (typeof gezinApi !== 'function' || !wortel) return;
    var d, uit = '';
    try { d = await gezinApi('/school/mijn'); } catch (e) { return; }
    var ouder = !!(d && d.ouder);
    for (var x of (d && d.school) || []) {
      if (ouder) OUDER[x.klas.code] = { profielId: x.kind.profielId };
      var body = ouder ? { klasCode: x.klas.code, profielId: x.kind.profielId } : { klasCode: x.klas.code };
      try {
        var r = await gezinApi('/school/opdracht/mijn', body);
        if (r.opdrachten.length) uit += '<div class="sec">Opdrachten · ' + esc(x.kind.naam) + ' (' + esc(x.klas.naam) + ')</div><div class="kaart blok">' +
          r.opdrachten.map(function (o) { return blok(x, o, ouder); }).join('') + '</div>';
      } catch (e) { uit += '<div class="mini">De opdrachten van ' + esc(x.klas.naam) + ' laden nu niet: ' + esc(e.message) + '</div>'; }
    }
    GEWIJZIGD = false;
    wortel.innerHTML = uit;
    bind();
  }

  function meldBij(sleutel, tekst) {
    var vak = wortel.querySelector('[data-meld="' + sleutel + '"]');
    if (vak) vak.textContent = tekst;
  }

  /* Een bijlage erbij tekent alles opnieuw; wat er getypt stond, komt terug. */
  async function opnieuw(s, tekst) {
    var getypt = {}, was = GEWIJZIGD;
    var velden = function (doe) { wortel.querySelectorAll('[data-werk],[data-reactie]').forEach(function (t) { doe(t, t.dataset.werk || 'r' + t.dataset.reactie); }); };
    velden(function (t, id) { getypt[id] = t.value; });
    await laad();
    velden(function (t, id) { if (id in getypt) t.value = getypt[id]; });
    GEWIJZIGD = was;
    meldBij(s, tekst);
  }

  function bind() {
    BIJ.bind(wortel, function (klas) { return OUDER[klas] || {}; }, meldBij, opnieuw);
    window.SchoolReactie.bind(wortel, meldBij, opnieuw);
    wortel.querySelectorAll('[data-werk]').forEach(function (t) { t.addEventListener('input', function () { GEWIJZIGD = true; }); });
    wortel.querySelectorAll('[data-inleveren]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var s = b.dataset.inleveren, d = s.split('|');
        b.disabled = true;
        try {
          var r = await gezinApi('/school/opdracht/inleveren', { klasCode: d[0], opdrachtId: d[1], tekst: wortel.querySelector('[data-werk="' + s + '"]').value, bijlagen: BIJ.mee(s) });
          await laad();
          meldBij(s, r.ongewijzigd ? 'Deze versie had je al ingeleverd.' : 'Ingeleverd.');
        } catch (e) { b.disabled = false; meldBij(s, e.message); }
      });
    });
    wortel.querySelectorAll('[data-geef]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var d = b.dataset.geef.split('|'), s = d[0] + '|' + d[1];
        if (GEWIJZIGD && !window.confirm('Je hebt nog werk getypt dat niet is ingeleverd. Dat verdwijnt als je nu doorgaat. Doorgaan?')) return;
        try {
          var r = await gezinApi('/school/opdracht/peer-geef', { klasCode: d[0], opdrachtId: d[1], peerId: d[2],
            sterk: wortel.querySelector('[data-sterk="' + d[2] + '"]').value, tip: wortel.querySelector('[data-tip="' + d[2] + '"]').value });
          await laad(); meldBij(s, r.uitleg);
        } catch (e) { meldBij(s, e.message); }
      });
    });
  }

  window.addEventListener('beforeunload', function (e) { if (GEWIJZIGD) e.preventDefault(); });
  document.addEventListener('DOMContentLoaded', function () {
    var lijst = document.querySelector('#schoolLijst');
    if (!lijst) return;
    wortel = document.createElement('div');
    wortel.id = 'schoolOpdrachten';
    lijst.parentNode.insertBefore(wortel, lijst.nextSibling);
    setTimeout(laad, 1000); // na laadGezin en school-extra
  });
})();
