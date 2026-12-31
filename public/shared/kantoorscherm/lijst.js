/* EEN KANTOORSCHERM UIT EEN LIJST: elke rij wordt een dicht deel met een formulier.

   De rijen staan in het scherm zelf (bijvoorbeeld apps/kantoor-stad/handelingen.js) en
   de keuzelijsten komen van de server zodra een deel opengaat, dus altijd de stand van
   nu. Rahul en de Edge openen een deel op zijn vaste naam; de knop drukt de mens in. */
(function (w, d) {
  'use strict';
  var FILTER_VANAF = 40, TOON_MAX = 200;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function opties(tekst) { return tekst.split(',').map(function (o) { var p = o.split('='); return { id: p[0], naam: p[1] || p[0] }; }); }
  function mag(v) { return /optioneel\)/.test(v[1]); }

  function vinkjes(v, rijen) {
    return rijen.length ? rijen.map(function (o) {
      return '<label class="ds-vink"><input type="checkbox" name="' + v[0] + '" value="' + esc(o.id) + '"> <span>' + esc(o.naam) + '</span></label>';
    }).join('') : '<p class="ds-meta">Er valt nu niets te kiezen.</p>';
  }
  function keuzes(v, rijen) {
    return (mag(v) || rijen.length !== 1 ? '<option value="">' + (rijen.length ? 'Maak een keuze' : 'Er valt nu niets te kiezen') + '</option>' : '') +
      rijen.slice(0, TOON_MAX).map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.naam) + '</option>'; }).join('') +
      (rijen.length > TOON_MAX ? '<option disabled>Nog ' + (rijen.length - TOON_MAX) + ' meer; zoek op naam</option>' : '');
  }
  function veld(v) {
    var s = v[2], eis = mag(v) ? '' : ' required data-ds-edge-nodig="' + esc(v[1]) + '"', basis = 'class="ds-invoer" name="' + v[0] + '"' + eis;
    if (s === 'vink' || s === 'akkoord') return '<label class="ds-vink"><input type="checkbox" name="' + v[0] + '" value="ja"' + (s === 'akkoord' ? ' required' : '') + '> <span>' + esc(v[1]) + '</span></label>';
    if (s.indexOf('meer:') === 0) return '<fieldset class="ds-veldgroep"><legend class="ds-veldlabel">' + esc(v[1]) + '</legend><div data-meer="' + (s.indexOf('=') < 0 ? s.slice(5) : '') + '" data-veld="' + v[0] + '">' +
      (s.indexOf('=') < 0 ? '' : vinkjes(v, opties(s.slice(5)))) + '</div></fieldset>';
    var kies = s.indexOf('kies:') === 0 ? s.slice(5) : s === 'plek' || s === 'punt' ? 'gebied' : '';
    return '<label class="ds-veldlabel">' + esc(v[1]) +
      (kies ? '<select ' + basis + ' data-kies="' + kies + '"><option value="">Laden…</option></select>'
        : s.indexOf('keuze:') === 0 ? '<select ' + basis + '>' + keuzes(v, opties(s.slice(6))) + '</select>'
          : s === 'lang' || s === 'regels' ? '<textarea ' + basis.replace('ds-invoer"', 'ds-invoer ds-invoer--tekst"') + ' maxlength="2000"></textarea>'
            : '<input ' + basis + (s === 'getal' ? ' type="number" step="any" inputmode="decimal"' : s === 'dag' ? ' type="date"' : s === 'maand' ? ' type="month"' : ' maxlength="200" autocomplete="off"') + '>') + '</label>';
  }

  function maak(el, lijst, bronnen, doe, daarna) {
    el.innerHTML = Object.keys(lijst).map(function (groep) {
      return '<details class="ds-sectie"><summary class="ds-titel">' + esc(groep) + '</summary>' + lijst[groep].map(function (h, i) {
        return '<details class="ds-sectie" data-groep="' + esc(groep) + '" data-nr="' + i + '" data-ds-edge-context="' + esc(h[0]) + '"><summary>' + esc(h[0]) + '</summary>' +
          '<form class="ds-velden">' + h[2].map(veld).join('') +
          '<button class="ds-knop ds-knop--primair" type="submit" data-hoofdactie data-ds-actie="' + esc(h[0]) + '" id="' + w.RTGKantoorHandelingId(h[1]) + '">' + esc(h[0]) + '</button></form>' +
          '<div data-antwoord role="status"></div></details>';
      }).join('') + '</details>';
    }).join('');

    function laad(deel, h) {
      deel.querySelectorAll('[data-kies],[data-meer]').forEach(function (s) {
        var naam = s.dataset.kies || s.dataset.meer, v = h[2].find(function (x) { return x[0] === (s.name || s.dataset.veld); });
        if (!naam) return;
        bronnen(naam).then(function (rijen) {
          if (s.dataset.meer) { s.innerHTML = vinkjes(v, rijen); return; }
          var was = s.value;
          s.innerHTML = keuzes(v, rijen); s.value = was; if (s.selectedIndex < 0) s.selectedIndex = 0;
          if (rijen.length < FILTER_VANAF || s.dataset.zoek) return;
          s.dataset.zoek = '1';
          var z = d.createElement('input');
          z.className = 'ds-invoer'; z.type = 'search'; z.placeholder = 'Zoek op naam'; z.setAttribute('aria-label', 'Zoek in ' + v[1]);
          z.addEventListener('input', function () {
            var t = z.value.trim().toLowerCase();
            s.innerHTML = keuzes(v, rijen.filter(function (o) { return o.naam.toLowerCase().indexOf(t) >= 0; }));
          });
          s.before(z);
        }, function (fout) { s.innerHTML = s.dataset.meer ? '<p class="ds-meta">' + esc(fout.message) + '</p>' : '<option value="">' + esc(fout.message) + '</option>'; });
      });
    }
    function lees(form, h) {
      var uit = {};
      h[2].forEach(function (v) {
        var s = v[2], x = form.elements[v[0]], waarde;
        if (s === 'akkoord') return;
        if (s === 'vink') { if (x.checked) uit[v[0]] = true; return; }
        if (s.indexOf('meer:') === 0) { uit[v[0]] = Array.prototype.map.call(form.querySelectorAll('[name="' + v[0] + '"]:checked'), function (n) { return n.value; }); return; }
        waarde = String(x.value || '').trim();
        if (!waarde) return;
        if (s === 'plek' || s === 'punt') {
          var p = w.RTGKantoorPlek(waarde); if (!p) return;
          if (s === 'punt') uit[v[0]] = [p]; else { uit.lat = p.lat; uit.lng = p.lng; }
        } else uit[v[0]] = s === 'getal' ? Number(waarde) : s === 'dag' ? new Date(waarde + 'T23:59:59').getTime()
          : s === 'regels' ? waarde.split('\n').map(function (r) { return r.trim(); }).filter(Boolean)
            : /^keuze:ja=/.test(s) ? waarde === 'ja' : waarde;
      });
      return uit;
    }
    el.querySelectorAll('[data-groep]').forEach(function (deel) {
      var h = lijst[deel.dataset.groep][Number(deel.dataset.nr)], form = deel.querySelector('form'), uit = deel.querySelector('[data-antwoord]'), bezig = false;
      deel.addEventListener('toggle', function () { if (deel.open) laad(deel, h); });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (bezig) return;
        bezig = true; var knop = form.querySelector('[type=submit]'); knop.disabled = true;
        uit.innerHTML = '<p class="ds-meta">Een ogenblik.</p>';
        doe(h[1], lees(form, h)).then(function (r) {
          if (h[3] || r.needsAuth) uit.innerHTML = r.needsAuth ? '<p>' + esc(r.zegTegenDeGebruiker) + '</p>' : w.RTGKantoorAntwoord.toon(r);
          else { uit.innerHTML = '<p>Vastgelegd.</p>' + w.RTGKantoorAntwoord.toon(r); form.reset(); laad(deel, h); }
          if (!h[3]) daarna();
        }, function (fout) { uit.innerHTML = '<p>' + esc(fout.message) + '</p>'; }).then(function () { bezig = false; knop.disabled = false; });
      });
    });
  }
  w.RTGKantoorLijst = { maak: maak, esc: esc };
})(window, document);
