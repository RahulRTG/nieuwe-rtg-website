/* RTF School, gezinskant: de lessen, in de volgorde die de leraar koos.

   Een dichte les laat zien DAT hij er is en waarom hij nog dicht is, niet wat
   erin staat. Wat je leest of bekijkt vink je zelf af; een opdracht of toets is
   vanzelf af zodra je hem hebt ingeleverd. Er wordt niet gemeten hoe lang je
   keek en er is geen percentage. */
(function () {
  'use strict';
  var esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var wortel = null, OPEN = {};
  var SOORT = { uitleg: 'Lezen', link: 'Bekijken', doel: 'Leerdoel', opdracht: 'Opdracht', toets: 'Toets', tekst: 'Lezen', casus: 'Praktijkcasus' };

  var CASUS = {};
  function stuk(x, m, s, ouder) {
    if (s.soort === 'casus') CASUS[s.id] = { casus: s.casus, af: s.af, wie: { klasCode: x.klas.code, moduleId: m.id, stukId: s.id } };
    var binnen = s.dicht ? '<div class="mini">' + esc(s.dicht) + ' Je hoeft hier niets mee.</div>'
      : s.soort === 'uitleg' ? '<div class="ds-schooltekst">' + esc(s.tekst) + '</div>'
      : s.soort === 'tekst' ? s.delen.map(function (d) { return '<div><b>' + esc(d.titel) + '</b></div><div class="ds-schooltekst">' + esc(d.tekst) + '</div>'; }).join('') + '<div class="mini">Bron: ' + esc(s.bron) + '</div>'
      : s.soort === 'link' ? '<div class="mini"><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">Open ' + esc(new URL(s.url).hostname) + '</a> (buiten RTG)</div>'
      : s.soort === 'doel' ? '<div class="ds-schooltekst">' + esc(s.tekst) + '</div>' + (s.uitleg || []).map(function (u) {
          return '<details class="mini"><summary>Leg het anders uit</summary><div class="ds-schooltekst">' + esc(u) + '</div></details>';
        }).join('')
      : s.soort === 'casus' ? (ouder ? '<div class="ds-schooltekst">' + esc(s.casus.begin) + '</div>' : '<div data-casus="' + esc(s.id) + '"></div>')
      : '<div class="mini">Je vindt hem hieronder bij ' + (s.soort === 'toets' ? 'Toetsen' : 'Opdrachten') + '.</div>';
    // wie iets overneemt, noemt de maker; ook voor de klas
    if (s.gebruik && !s.dicht) binnen += '<div class="mini">Bron: ' + esc(s.gebruik.houder) + '</div>';
    if (s.ai) binnen += '<div class="mini">Voorbereid met AI, nagekeken door je leraar.</div>';
    return '<div class="h-my40"><b>' + esc(s.titel) + '</b> <span class="mini">' + SOORT[s.soort] + (s.af && !s.dicht && s.soort !== 'tekst' ? ' · af' : '') + '</span>' + binnen +
      (s.zelfAf && !ouder && !s.dicht ? '<button class="knop grijs mini" data-stuk="' + esc(x.klas.code) + '|' + esc(m.id) + '|' + esc(s.id) + '|' + (s.af ? '0' : '1') + '">' +
        (s.af ? 'Zet weer open' : 'Dit heb ik gedaan') + '</button>' : '') + '</div>';
  }

  function les(x, m, ouder) {
    if (!m.open) return '<div class="h-my40"><b>' + esc(m.titel) + '</b><div class="mini">' + esc(m.waarom) + '</div></div>';
    var af = m.stukken.every(function (s) { return s.af; });
    return '<details class="h-my40" data-les="' + esc(m.id) + '"' + (OPEN[m.id] ? ' open' : '') + '><summary><b>' + esc(m.titel) + '</b>' + (af ? ' <span class="mini">af</span>' : '') + '</summary>' +
      (m.intro ? '<div class="mini">' + esc(m.intro) + '</div>' : '') +
      m.stukken.map(function (s) { return stuk(x, m, s, ouder); }).join('') + '</details>';
  }

  /* Een leerlijn van de school staat bij elkaar, blok voor blok; losse lessen
     staan eronder. Een blok zonder les laat zien wat er nog komt. */
  function lijnen(x, r, ouder) {
    var in1 = {};
    return (r.leerlijnen || []).map(function (l) {
      return '<div class="kaart blok"><b>' + esc(l.naam) + '</b>' + (l.eind ? '<div class="mini">' + esc(l.eind) + '</div>' : '') + l.blokken.map(function (y, i) {
        return '<div class="h-my40"><b>' + (i + 1) + '. ' + esc(y.titel) + '</b>' + (y.af ? ' <span class="mini">af</span>' : '') + (y.tekst ? '<div class="mini">' + esc(y.tekst) + '</div>' : '') +
          (y.leert.length ? '<details class="mini"><summary>Wat je hier leert</summary>' + y.leert.map(function (t) { return '<div>' + esc(t) + '</div>'; }).join('') + '</details>' : '') +
          (y.lessen.map(function (id) { in1[id] = true; return les(x, r.modules.find(function (m) { return m.id === id; }), ouder); }).join('') || '<div class="mini">Hier komt nog een les.</div>') + '</div>';
      }).join('') + '</div>';
    }).join('') + (function (los) { return los.length ? '<div class="kaart blok">' + los.map(function (m) { return les(x, m, ouder); }).join('') + '</div>' : ''; })(r.modules.filter(function (m) { return !in1[m.id]; }));
  }

  async function laad() {
    if (typeof gezinApi !== 'function' || !wortel) return;
    var d, uit = '';
    try { d = await gezinApi('/school/mijn'); } catch (e) { return; }
    var ouder = !!(d && d.ouder);
    for (var x of (d && d.school) || []) {
      var body = ouder ? { klasCode: x.klas.code, profielId: x.kind.profielId } : { klasCode: x.klas.code };
      try {
        var r = await gezinApi('/school/module/mijn', body);
        if (!r.modules.length) continue;
        uit += '<div class="sec">Lessen · ' + esc(x.kind.naam) + ' (' + esc(x.klas.naam) + ')</div>' + lijnen(x, r, ouder);
      } catch (e) { uit += '<div class="mini">De lessen van ' + esc(x.klas.naam) + ' laden nu niet: ' + esc(e.message) + '</div>'; }
    }
    wortel.innerHTML = uit;
    wortel.querySelectorAll('[data-les]').forEach(function (v) {
      v.addEventListener('toggle', function () { OPEN[v.dataset.les] = v.open; });
    });
    wortel.querySelectorAll('[data-casus]').forEach(function (v) { var c = CASUS[v.dataset.casus]; window.SchoolCasus.teken(v, c.casus, c.wie, c.af, laad); });
    wortel.querySelectorAll('[data-stuk]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var s = b.dataset.stuk.split('|');
        try { await gezinApi('/school/module/stuk-af', { klasCode: s[0], moduleId: s[1], stukId: s[2], af: s[3] === '1' }); await laad(); }
        catch (e) { b.insertAdjacentHTML('afterend', '<div class="mini" role="status">' + esc(e.message) + '</div>'); }
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var lijst = document.querySelector('#schoolLijst');
    if (!lijst) return;
    wortel = document.createElement('div');
    wortel.id = 'schoolLessen';
    lijst.parentNode.insertBefore(wortel, lijst.nextSibling);
    setTimeout(laad, 1000);
  });
})();
