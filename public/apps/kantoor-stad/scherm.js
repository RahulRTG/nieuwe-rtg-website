/* STAD BEHEREN: het overzicht, de keuzelijsten en de tweede handtekening. De formulieren
   komen uit ./handelingen.js via ../../shared/kantoorscherm/lijst.js. */
(function (w, d) {
  'use strict';
  var K = w.RTGKantoorScherm, $ = K.$, esc = w.RTGKantoorLijst.esc, plekken = {};
  var stad = function (route, body) { return K.api('/api/office/weefsel' + (route ? '/' + route : ''), body || {}); };
  function rijen(lijst, naam) { return (lijst || []).map(function (x) { return { id: x.id, naam: naam(x) }; }); }
  function uit(route, veld, naam, body) { return function () { return stad(route, body).then(function (r) { return rijen(r[veld], naam); }); }; }
  function gebied(niveau) {
    return function () {
      return stad('gebieden', niveau ? { niveau: niveau } : {}).then(function (r) {
        return rijen(r.gebieden, function (g) { plekken[g.id] = g.centrum; return g.label || g.naam; });
      });
    };
  }
  function orgaan(beslist) {
    return function () {
      return stad('organen').then(function (r) { return rijen(r.organen.filter(function (o) { return r.soorten[o.soort].besluit === beslist; }), function (o) { return o.naam; }); });
    };
  }
  function besluit(status) { return uit('besluiten', 'besluiten', function (b) { return b.ref + ' · ' + b.titel; }, status ? { status: status } : {}); }
  /* Waar een keuzelijst vandaan komt. Steeds de gewone leesroute; er is geen tweede lijst. */
  var BRON = {
    gebied: gebied(), wijk: gebied('wijk'), straat: gebied('straatsegment'),
    object: uit('objecten', 'objecten', function (o) { return o.naam + ' · ' + o.soortLabel; }),
    pand: uit('objecten', 'objecten', function (o) { return o.naam; }, { soort: 'pand' }),
    relatie: uit('relaties', 'relaties', function (r) { return r.vanNaam + ' → ' + r.naarNaam; }),
    zaak: uit('zaken', 'zaken', function (z) { return z.ref + ' · ' + z.omschrijving; }),
    werk: uit('werk', 'werkorders', function (o) { return o.omschrijving + ' · ' + o.status; }),
    contract: uit('contracten', 'contracten', function (c) { return c.partij; }),
    raadpleging: uit('raadplegingen', 'raadplegingen', function (r) { return r.vraag; }),
    voorziening: uit('voorzieningen', 'voorzieningen', function (v) { return v.naam; }),
    energie: uit('energie', 'opdrachten', function (o) { return o.maatregel + ' · ' + o.gebiedNaam; }),
    indicator: uit('indicatoren', 'indicatoren', function (i) { return i.label; }),
    besluit: besluit(), voorstel: besluit('ingediend'), beslisorgaan: orgaan(true), adviesorgaan: orgaan(false),
    doel: uit('begroting', 'doelen', function (x) { return x.naam + ' (' + x.jaar + ')'; }),
    project: function () {
      return stad('begroting').then(function (r) { return rijen([].concat.apply([], r.doelen.map(function (x) { return x.projecten; })), function (p) { return p.naam; }); });
    },
    maatregel: function () {
      return stad('energie/advies').then(function (r) { return Object.keys(r.maatregelen).map(function (m) { return { id: m, naam: r.maatregelen[m].effect }; }); });
    },
    plan: function () {
      return stad('onderhoud/plan', { max: 100 }).then(function (r) {
        return r.voorstellen.map(function (v) { return { id: v.objectId, naam: v.naam + ' · ' + v.redenen.join(', ') + (v.vierOgen ? ' · vraagt een tweede persoon' : '') }; });
      });
    }
  };
  w.RTGKantoorPlek = function (id) { return plekken[id] || null; };

  function beeld() {
    stad().then(function (r) {
      function regel(naam, tekst) { return '<li class="ds-lijst__rij"><span><span class="ds-lijst__titel">' + esc(naam) + '</span><span class="ds-lijst__tekst">' + esc(tekst) + '</span></span></li>'; }
      $('beeld').innerHTML = '<ul class="ds-lijst ds-lijst--tekst">' +
        regel('Open zaken', r.zaken.open + (r.zaken.urgent ? ', waarvan ' + r.zaken.urgent + ' urgent' : '')) +
        regel('Open werkorders', r.werk.open) +
        regel('Objecten', r.objecten.totaal + (r.objecten.storing ? ', waarvan ' + r.objecten.storing + ' in storing' : ', geen in storing')) +
        regel('Onderhoud nodig', r.onderhoud.teDoen + (r.onderhoud.teDoen === 1 ? ' object' : ' objecten')) + '</ul>';
    }, function (fout) { $('beeld').innerHTML = '<p class="ds-meta">' + esc(fout.message) + '</p>'; });
    tekenlijst();
  }
  function tekenlijst() {
    return K.api('bank/handtekening/open', {}).then(function (r) {
      var open = r.aanvragen.filter(function (a) { return a.actie.indexOf('stad.') === 0; });
      $('handtekeningen').hidden = !open.length;
      $('handLijst').innerHTML = open.map(function (a) {
        return '<li class="ds-lijst__rij"><span><span class="ds-lijst__titel">' + esc(a.wat.charAt(0).toUpperCase() + a.wat.slice(1)) + '</span><span class="ds-lijst__tekst">' + esc(a.onderwerp || '') +
          ' · nog ' + Math.ceil(a.verlooptOverMs / 60000) + ' minuten</span></span><button class="ds-knop ds-knop--klein" type="button" data-teken="' + esc(a.id) + '">Bevestigen</button></li>';
      }).join('');
    }).catch(function (fout) { $('handUit').textContent = fout.message; });
  }
  $('handLijst').addEventListener('click', function (e) {
    var knop = e.target.closest('[data-teken]');
    if (!knop || knop.disabled) return;
    knop.disabled = true; $('handUit').textContent = 'Een ogenblik.';
    K.metVinger('bank/handtekening/bevestig', { id: knop.dataset.teken }, 'bank/handtekening/opties', { id: knop.dataset.teken })
      .then(function () { $('handUit').textContent = 'Bevestigd en uitgevoerd.'; beeld(); }, function (fout) { knop.disabled = false; $('handUit').textContent = fout.message; });
  });

  w.RTGKantoorLijst.maak($('handelingen'), w.RTGKantoorHandelingen, function (naam) { return BRON[naam](); }, stad, beeld);
  d.addEventListener('kantoorscherm:open', beeld);
})(window, document);
