(function () {
  'use strict';
  var K = window.RTGWerk;
  function $(id) { return document.getElementById(id); }

  function herhaalsleutel() {
    return window.RTGId('werkos');
  }

  /* De lijst zelf staat in ./handelingen.js; hier staat hoe een rij een formulier wordt. */
  var HANDELINGEN = window.RTGWerkHandelingen;

  function veld(h, v) {
    if (v[2].indexOf('vast:') === 0) return ''; // een vaste waarde, geen invoer
    var id = 'a_' + h + '_' + v[0];

    if (v[2] === 'vink') return '<label class="stil"><input type="checkbox" id="' + id + '"> ' + K.esc(v[1]) + '</label>';
    if (v[2].indexOf('kies:') === 0) return window.RTGWerkKiezers.veld(id, v);
    if (v[2] === 'lang') return '<textarea class="veld" id="' + id + '" rows="2" maxlength="4000" placeholder="' + K.esc(v[1]) + '" aria-label="' + K.esc(v[1]) + '"></textarea>';
    if (v[2].indexOf('keuze:') === 0) {
      return '<select class="veld" id="' + id + '" aria-label="' + K.esc(v[1]) + '">' +
        v[2].slice(6).split(',').map(function (o) {
          var p = o.split('=');
          return '<option value="' + K.esc(p[0]) + '">' + K.esc(p[1] || p[0] || v[1]) + '</option>';
        }).join('') + '</select>';
    }
    return '<input class="veld" id="' + id + '"' + (v[2] === 'getal' ? ' type="number" step="0.01"' : v[2] === 'datum' ? ' type="date" title="' + K.esc(v[1]) + '"' : ' maxlength="200"') +
      ' placeholder="' + K.esc(v[1]) + '" aria-label="' + K.esc(v[1]) + '">';
  }

  function lees(h, velden) {
    var body = {};
    velden.forEach(function (v) {
      if (v[2].indexOf('vast:') === 0) { body[v[0]] = v[2].slice(5); return; }
      var el = document.getElementById('a_' + h + '_' + v[0]);
      if (!el) return;
      if (v[2] === 'vink') { if (el.checked) body[v[0]] = true; return; }
      var w = String(el.value || '').trim();
      if (!w) return;
      body[v[0]] = v[2] === 'getal' ? Number(w) : w;
    });
    if (body.toetsenGedraaid != null || body.toetsenGezakt != null) {
      body.toetsen = { gedraaid: body.toetsenGedraaid || 0, gezakt: body.toetsenGezakt || 0 };
      delete body.toetsenGedraaid; delete body.toetsenGezakt;
    }
    if (body.aanIn) { body.standen = {}; body.standen[body.aanIn] = true; delete body.aanIn; }
    return body;
  }

  function toon(module) {
    var actueel = window.RTGWerkModuleContext.binding();
    var lijst = HANDELINGEN[module] || [];
    var el = $('mActie');
    el.innerHTML = lijst.map(function (h, i) {
      var naam = 'h' + i;
      return '<div class="kaart"><div class="kop">' + K.esc(h[0]) + '</div>' + K.knop('Invullen', { bereid: i, 'ds-actie': h[0] + ' voorbereiden' }) + '<div class="rij">' +
        h[2].map(function (v) { return veld(naam, v); }).join('') +
        '<button class="knop' + (i ? '' : ' p') + '" type="button" id="' + window.RTGWerkHandelingId(h[1]) + '" data-doe="' + i + '" data-idem="' + herhaalsleutel() + '">' + K.esc(h[0]) + '</button>' + '</div>' +
        (h[3] ? '<div data-antwoord aria-live="polite"></div>' : '') + '</div>';
    }).join('');
    K.bind(el, 'bereid', function (b) {
      if (!actueel() || !b.isConnected) return;
      b.closest('.kaart').querySelector('input,textarea,select')?.focus();
    });
    window.RTGWerkKiezers.vul(el, actueel);
    K.bind(el, 'doe', function (b) {
      if (!actueel() || !b.isConnected) return;
      var h = lijst[Number(b.dataset.doe)];
      var body = lees('h' + b.dataset.doe, h[2]);
      if (['/api/bedrijf/taak/maak', '/uitgave/maak'].includes(h[1])) body.idem = b.dataset.idem;
      var uitvoering = h[1] === '/contract/teken'
        ? bevestigContract(body, function () { return actueel() && b.isConnected; })
        : window.RTGWerkLeren.maakt[h[1]] ? window.RTGWerkLeren.doe(h[1], body, b.dataset.idem) : K.api(h[1], body);
      uitvoering.then(function (r) {
        if (!r) return;
        if (!actueel() || !b.isConnected) return;
        if (r.body.error) return K.meld(r.body.error);
        if (!r.body.herhaald) b.dataset.idem = herhaalsleutel();
        if (h[3]) { b.closest('.kaart').querySelector('[data-antwoord]').innerHTML = window.RTGWerkAntwoorden[h[3]](r.body); return; }
        K.meld(r.body.let || (h[0] + ': gelukt.'));
        window.RTGWerkModules.laad();
      });
    });
  }

  function bevestigContract(body, geldig) {
    return K.api('/contracten', {}).then(function (r) {
      if (!geldig()) return null;
      if (r.body.error) return r;
      var c = (r.body.contracten || []).find(function (x) { return x.id === body.contractId; });
      if (!c) return { body: { error: 'Dat contract staat niet in deze werkruimte.' } };
      var v = c.voorwaarden;
      if (!v || !c.voorwaardenVersie) return { body: { error: 'De contractvoorwaarden ontbreken. Vernieuw de pagina.' } };
      var tekst = 'Ondertekening vastleggen voor ' + body.naam + ' namens ' + body.partij + '.\n\n' +
        Object.keys(v).map(function (k) {
          return k + ': ' + (Array.isArray(v[k]) ? v[k].join('; ') : v[k] == null ? 'Niet ingevuld' : String(v[k]));
        }).join('\n') + '\n\nDit registreert een verklaring; het valideert geen juridische handtekening. Vastleggen?';
      if (!window.confirm(tekst) || !geldig()) return null;
      body.voorwaardenVersie = c.voorwaardenVersie;
      return K.api('/contract/teken', body);
    });
  }

  window.RTGWerkActies = { toon: toon, HANDELINGEN: HANDELINGEN };
})();
