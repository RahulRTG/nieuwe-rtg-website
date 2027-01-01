/* RTG School Partner: een collega leest een lesmodule mee voordat de klas hem
   ziet. Drie plekken, een onderwerp:
   - SPart.meeleesModule: de stand en de knop bij een eigen module;
   - SPart.meelezen: wat collega's van deze school u vragen te lezen;
   - SPart.meelezenkeuze: de directie kiest of het moet. */
window.SPart = window.SPart || {};
(function () {
  'use strict';
  var P = window.SPart;
  var SOORT = { uitleg: 'Uitleg', link: 'Link', doel: 'Leerdoel', opdracht: 'Opdracht', toets: 'Toets', tekst: 'Tekst uit LibraryOS', casus: 'Praktijkcasus' };
  var LAATST = {};

  P.meeleesModule = {
    // de regel onder een module van uzelf
    regel: function (m) {
      var x = m.meelees, esc = P.esc;
      if (!x) return '';
      var tekst = x.stand === 'gevraagd' ? 'Wacht op een collega.'
        : x.stand === 'akkoord' ? 'Meegelezen en akkoord: ' + x.naam + '.'
        : x.stand === 'aanpassen' ? x.naam + ' vraagt om een aanpassing.'
        : 'Gewijzigd nadat ' + x.naam + ' meelas. Vraag het opnieuw.';
      return '<br><span class="stil">' + esc(tekst) + (x.opmerking ? ' Opmerking: ' + esc(x.opmerking) : '') + '</span>';
    },
    knop: function (m, school) {
      var kan = school && m.stukken.length && (!m.meelees || m.meelees.stand === 'verouderd');
      return kan ? '<button class="knop" data-meelees="' + P.esc(m.id) + '">Vraag een collega</button> ' : '';
    },
    bind: function (plek, klaar) {
      plek.querySelectorAll('[data-meelees]').forEach(function (b) {
        b.addEventListener('click', function () {
          P.kl('/school/module/meelees-vraag', { moduleId: b.dataset.meelees }).then(function (r) {
            P.meld(r.body.error || 'Collega\'s van uw school zien deze module nu staan om mee te lezen.');
            if (!r.body.error) klaar();
          });
        });
      });
    }
  };

  function stuk(s) {
    var esc = P.esc;
    return '<div class="item"><span><b>' + esc(s.titel || s.ref || SOORT[s.soort]) + '</b> <span class="stil">' + esc(SOORT[s.soort] || s.soort) +
      (s.gebruik ? ' &middot; van ' + esc(s.gebruik.houder) : '') + '</span>' +
      (s.tekst ? '<br><span class="ds-schooltekst">' + esc(s.tekst) + '</span>' : '') +
      window.SPart.herkomst.lezen(s) +
      (s.url ? '<br><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.url) + '</a>' : '') + '</span></div>';
  }

  function toon(vak, i) {
    var m = LAATST.modules[i], esc = P.esc;
    var plek = vak.querySelector('[data-mlplek="' + i + '"]');
    if (plek.innerHTML) { plek.innerHTML = ''; return; }
    plek.innerHTML = (m.intro ? '<p>' + esc(m.intro) + '</p>' : '') + m.stukken.map(stuk).join('') +
      '<label class="stil">Opmerking voor uw collega<textarea class="ds-schoolschrijf veld" rows="3" maxlength="1000"></textarea></label>' +
      '<div class="rij ds-inhoud-mt50"><button class="knop p" type="button" data-oordeel="ja">Akkoord</button>' +
      '<button class="knop" type="button" data-oordeel="nee">Eerst aanpassen</button></div>';
    plek.querySelectorAll('[data-oordeel]').forEach(function (b) {
      b.addEventListener('click', function () {
        var opm = plek.querySelector('textarea'), ja = b.dataset.oordeel === 'ja';
        if (!ja && !opm.value.trim()) { opm.focus(); return P.meld('Schrijf erbij wat er beter kan.'); }
        P.sk('/school/module/meelees-oordeel', { klasCode: m.klasCode, moduleId: m.moduleId, merk: m.merk, akkoord: ja, opmerking: opm.value.trim() }).then(function (r) {
          P.meld(r.body.error || (ja ? 'Uw akkoord staat erbij.' : 'Uw collega ziet uw opmerking.'));
          if (!r.body.error || r.status === 409 || r.status === 404) P.meelezen();
        });
      });
    });
  }

  P.meelezen = function () {
    var vak = document.getElementById('mlVak');
    if (!vak) return;
    P.sk('/school/module/meelees-lijst').then(function (r) {
      if (r.body.error) { vak.innerHTML = '<p class="stil">' + P.esc(r.body.error) + '</p>'; return; }
      LAATST = r.body;
      vak.innerHTML = r.body.modules.map(function (m, i) {
        return '<div class="item"><span><b>' + P.esc(m.titel) + '</b> <span class="stil">' + P.esc(m.klas) + ' &middot; gevraagd door ' + P.esc(m.gevraagdDoor) + '</span></span>' +
          '<button class="knop" type="button" data-ml="' + i + '">Lees mee</button></div><div data-mlplek="' + i + '"></div>';
      }).join('') || '<p class="stil">Er staat niets klaar om mee te lezen.</p>';
      vak.querySelectorAll('[data-ml]').forEach(function (b) {
        b.addEventListener('click', function () { toon(vak, Number(b.dataset.ml)); });
      });
    });
  };

  P.meelezenkeuze = function (vak, verplicht, stuur, meld) {
    vak.innerHTML = '<div class="kop">Meelezen met lessen</div>' +
      '<p class="stil">Een leraar kan een collega vragen een lesmodule te lezen. U kunt dat verplicht maken: de klas ziet een nieuwe of gewijzigde module dan pas na een akkoord. Wat nu zichtbaar is, blijft staan. Er zijn minstens twee actieve collega\'s voor nodig.</p>' +
      '<label class="ds-schoolkeuze"><input type="checkbox" id="dpMeelees"' + (verplicht ? ' checked' : '') + '> Meelezen is verplicht op onze school</label>';
    var v = vak.querySelector('#dpMeelees');
    v.addEventListener('change', function () {
      var wil = v.checked;
      stuur({ verplicht: wil }).then(function (r) {
        if (r.body.error) { v.checked = !wil; return meld(r.body.error); }
        meld(wil ? 'Meelezen is nu verplicht.' : 'Meelezen is nu een vrije keuze.');
      });
    });
  };
})();
