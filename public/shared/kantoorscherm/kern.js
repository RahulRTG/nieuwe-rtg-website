/* EEN KANTOORSCHERM OP NAAM, de gedeelde laag van Geldherstel en Stad beheren:
   praten met de server, een passkey geven, de deur, en een formulier dat zijn
   uitslag altijd zegt. Waarom er een eigen inlog nodig is, zegt het scherm zelf in
   data-uitleg op #poortTekst.

   Het scherm rekent niets en beslist niets. Elke weigering komt van de server en
   staat woordelijk onder het formulier waar hij bij hoort. */
(function (w, d) {
  'use strict';
  var token = '';
  try { token = localStorage.getItem('rtg_office_token') || ''; } catch (e) {}
  var euro = function (c) { return new Intl.NumberFormat(document.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' }).format((Number(c) || 0) / 100); };
  var $ = function (id) { return d.getElementById(id); };

  function kaal(pad, body) {
    var o = { headers: { Authorization: 'Bearer ' + token } };
    if (body) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(pad.charAt(0) === '/' ? pad : '/api/office/' + pad, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) { return { status: r.status, body: b }; });
    });
  }
  function goed(r) {
    if (r.status < 400) return r.body;
    if ((r.status === 401 && !r.body.bevestigingNodig) || r.body.watNu === 'inloggen-op-naam') poort(r.body.error);
    throw Object.assign(new Error(r.body.error || 'Er ging iets mis. Probeer het opnieuw.'), { code: r.body.code, tegoed: r.body.tegoed });
  }
  var api = function (pad, body) { return kaal(pad, body).then(goed); };
  /* Een zware handeling: `loket` geeft de uitdaging voor precies deze handeling. */
  function metVinger(pad, body, loket, vraag) {
    return w.RTGZwaar.metVinger(
      function (extra) { return kaal(pad, Object.assign({}, body, extra)); },
      function (actie) { return kaal(loket, vraag || { actie: actie }).then(function (x) { return x.body; }); }
    ).then(goed);
  }
  function poort(reden) {
    $('werk').hidden = true; $('poort').hidden = false;
    $('poortTekst').textContent = reden || $('poortTekst').dataset.uitleg;
  }
  /* Een formulier: een keer tegelijk, en de uitslag blijft staan. */
  function formulier(id, uitId, doe) {
    var f = $(id), uit = $(uitId), bezig = false;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (bezig) return;
      bezig = true; uit.textContent = 'Een ogenblik.';
      var knop = f.querySelector('[type=submit]'); knop.disabled = true;
      var v = {}; new FormData(f).forEach(function (x, k) { v[k] = String(x).trim(); });
      Promise.resolve().then(function () { return doe(v, f); })
        .then(function (tekst) { uit.textContent = tekst || ''; }, function (fout) { uit.textContent = fout.message; })
        .then(function () { bezig = false; knop.disabled = false; });
    });
  }
  w.RTGKantoorScherm = { kaal: kaal, goed: goed, $: $, api: api, metVinger: metVinger, formulier: formulier, euro: euro, poort: poort };

  /* De deur: pas als de server deze mens op naam kent, gaat het werk open. */
  if (!token) return poort();
  api('/api/office/doe/kaart', {}).then(function () {
    $('werk').hidden = false;
    d.dispatchEvent(new CustomEvent('kantoorscherm:open'));
    var doel = /^#[a-z]+$/.test(w.location.hash) && d.querySelector(w.location.hash);
    for (var x = doel; x; x = x.parentElement) if (x.tagName === 'DETAILS') x.open = true;
    if (doel) doel.scrollIntoView();
  }, function (fout) { if ($('poort').hidden) poort(fout.message); });
})(window, document);
