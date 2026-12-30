/* RTG School Partner: de leerlijnen en cursussen van de school.
   - SPart.leerlijnen: de lijst, voor leraren en de directie. Samenstellen doet
     ./leerlijn-bouw.js;
   - SPart.leerlijnKlas: een vastgestelde leerlijn in deze klas zetten, en zien
     welke lessen er al staan. */
window.SPart = window.SPart || {};
(function () {
  'use strict';
  var P = window.SPart;
  var STAND = { concept: 'concept', vastgesteld: 'vastgesteld', gewijzigd: 'vastgesteld, met een nieuw concept', gesloten: 'gesloten' };
  var aantal = function (n, een, meer) { return n + ' ' + (n === 1 ? een : meer); };

  /* `stuur(pad, lijf)` zet de juiste sleutel erbij; `klasLessen` is er alleen
     voor een leraar met een klas open. */
  P.leerlijnen = function (vak, stuur, klasLessen, esc, meld) {
    if (!vak) return;
    // staat er een leerlijn open, dan blijft die staan als de rest ververst
    if (vak.querySelector('[data-bouw]') && vak.querySelector('[data-bouw]').innerHTML) return;
    var lijstPlek, bouwPlek, D = null;
    vak.innerHTML = '<div data-lijst></div><div data-bouw></div>';
    lijstPlek = vak.querySelector('[data-lijst]'); bouwPlek = vak.querySelector('[data-bouw]');

    function bouw(lijn) {
      P.leerlijnBouw({ vak: bouwPlek, lijn: lijn, doelen: D.doelen, directie: D.directie, klasLessen: klasLessen, stuur: stuur, esc: esc, meld: meld,
        veranderd: haal, dicht: function () { bouwPlek.innerHTML = ''; var n = lijstPlek.querySelector('[data-nieuw]'); if (n) n.focus(); } });
      // in het midden: bovenaan zou het veld achter de vaste kop vallen
      var n = bouwPlek.querySelector('[data-l="naam"]'); n.scrollIntoView({ block: 'center' }); n.focus({ preventScroll: true });
    }
    // een open formulier gaat niet stil dicht
    function vrij() { var s = bouwPlek.querySelector('[data-vuil]'); return !s || !s.textContent || window.confirm('Er staat een leerlijn open die nog niet bewaard is. Toch verder?'); }

    function haal() {
      return stuur('/school/leerlijn/lijst').then(function (r) {
        if (r.body.error) { lijstPlek.innerHTML = '<p class="stil">' + esc(r.body.error) + '</p>'; return; }
        D = r.body;
        lijstPlek.innerHTML = (D.leerlijnen.map(function (x) {
          return '<div class="item"><span><b>' + esc(x.naam) + '</b> <span class="stil">' + x.soort + (x.voor ? ' voor ' + esc(x.voor) : '') + ' &middot; ' + STAND[x.stand] + (x.versie ? ', versie ' + x.versie : '') + '</span><br><span class="stil">' +
            aantal(x.blokken, 'blok', 'blokken') + ', ' + aantal(x.lessen, 'les', 'lessen') + (x.versie ? ', in ' + aantal(x.klassen, 'klas', 'klassen') : '') + ' &middot; begonnen door ' + esc(x.door) + '</span></span>' +
            '<button class="knop" type="button" data-open="' + esc(x.id) + '">Open</button></div>';
        }).join('') || '<p class="stil">Uw school heeft nog geen eigen leerlijn of cursus.</p>') +
          '<div class="rij ds-inhoud-mt50"><button class="knop" type="button" data-nieuw>Begin een nieuwe</button></div>';
        lijstPlek.querySelector('[data-nieuw]').addEventListener('click', function () { if (vrij()) bouw(null); });
        lijstPlek.querySelectorAll('[data-open]').forEach(function (b) {
          b.addEventListener('click', function () {
            if (!vrij()) return;
            stuur('/school/leerlijn/open', { leerlijnId: b.dataset.open }).then(function (r2) { if (r2.body.error) return meld(r2.body.error); bouw(r2.body.leerlijn); });
          });
        });
      });
    }
    haal();
  };

  // ./lesmodules.js meldt hier dat er iets aan de lessen van de klas veranderde
  P.leerlijnVers = function (modules) {
    P.leerlijnKlas();
    if (P.leerlijnLessen) P.leerlijnLessen(modules);
  };

  P.leerlijnMaak = function () {
    P.leerlijnen(document.getElementById('llMaak'), P.sk, function () {
      return P.kl('/school/module/lijst').then(function (r) { return r.body.modules || []; });
    }, P.esc, P.meld);
  };

  P.leerlijnKlas = function () {
    var vak = document.getElementById('llKlas'), esc = P.esc;
    if (!vak) return;
    P.kl('/school/leerlijn/klas').then(function (r) {
      if (r.body.error) { vak.innerHTML = '<p class="stil">' + esc(r.body.error) + '</p>'; return; }
      var ll = r.body.leerlingen;
      vak.innerHTML = r.body.leerlijnen.map(function (x) {
        var bezig = !!x.gestart;
        return '<div class="ds-inhoud-mt50" data-lijn="' + esc(x.id) + '"><b>' + esc(x.naam) + '</b> <span class="stil">' + x.soort + (x.voor ? ' voor ' + esc(x.voor) : '') + ', versie ' + x.versie + (x.gesloten ? ', gesloten' : '') + '</span>' +
          (x.eind ? '<p class="stil">' + esc(x.eind) + '</p>' : '') +
          x.blokken.map(function (y) {
            return '<div class="item"><span>' + esc(y.titel) + ' <span class="stil">' + aantal(y.lessen, 'les', 'lessen') + (y.weken ? ', ' + aantal(y.weken, 'week', 'weken') : '') + '</span>' +
              y.inKlas.map(function (m) { return '<br><span class="stil">' + esc(m.titel) + ': ' + (m.zichtbaar ? m.af + ' van ' + ll + ' klaar' : 'concept') + (m.eerdere ? ', eerdere versie' : '') + '</span>'; }).join('') + '</span></div>';
          }).join('') +
          (x.gesloten ? '' : x.nieuw || !bezig || x.gestart.versie < x.versie
            ? (bezig ? '<p class="stil">' + (x.nieuw ? aantal(x.nieuw, 'les staat', 'lessen staan') + ' nog niet in deze klas.' : 'De school heeft de indeling gewijzigd.') + '</p>' : '') +
              '<div class="rij"><select class="veld vol" data-deel aria-label="Welk deel"><option value="">De hele ' + x.soort + '</option>' + x.blokken.map(function (y) { return '<option value="' + esc(y.id) + '">Alleen: ' + esc(y.titel) + '</option>'; }).join('') + '</select>' +
              '<label class="stil">Eerste dag <input class="veld" type="date" data-start></label></div>' +
              '<label class="ds-schoolkeuze"><input type="checkbox" data-volgorde checked> Een les gaat pas open als de vorige af is</label>' +
              '<div class="rij ds-inhoud-mt50"><button class="knop p" type="button" data-zet>' + (bezig ? 'Zet de rest in de klas' : 'Zet in deze klas') + '</button></div>'
            : '<p class="stil">Alle lessen staan in de klas.</p>') + '</div>';
      }).join('') || '<p class="stil">' + esc(r.body.uitleg || 'Er is nog geen leerlijn vastgesteld door de directie.') + '</p>';
      vak.querySelectorAll('[data-zet]').forEach(function (b) {
        b.addEventListener('click', function () {
          var el = b.closest('[data-lijn]');
          P.kl('/school/leerlijn/start', { leerlijnId: el.dataset.lijn, blokId: el.querySelector('[data-deel]').value, start: el.querySelector('[data-start]').value, volgorde: el.querySelector('[data-volgorde]').checked }).then(function (r2) {
            P.meld(r2.body.error || r2.body.uitleg);
            if (!r2.body.error) P.lesmodules();
          });
        });
      });
    });
  };
})();
