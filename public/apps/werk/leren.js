/* RTG Werk OS (scherm): LEREN VAN STORINGEN. Hier krijgt een ingevuld formulier uit
   ./handelingen-leren.js de vorm die de leerlus vraagt, en komen de keuzelijsten vandaan. Hoe een
   antwoord eruitziet, staat in ./antwoorden-leren.js.

   De lus wijst alles aan met een versie erbij: een besluit geldt voor DE tekst die u las. Die
   verwijzingen komen uit wat de server zelf terugzegt, nooit uit iets wat iemand overtypt.
   Ontbreekt er een, dan gaat er niets weg. Rahul brengt u hierheen; besluiten doet u. */
(function () {
  'use strict';
  var K = window.RTGWerk, C = window.RTGWerkModuleContext, esc = K.esc;
  var DOEL = 'leren-van-storingen';
  var inbox = [];
  function $(id) { return document.getElementById(id); }
  function code() { return (K.sessie() || {}).werkruimte; }
  function dag(t) { return t ? new Date(t).toLocaleDateString(document.documentElement.lang || 'nl') : ''; }
  function fout(r) { return r.status === 401 ? 'Log in met het RTG-account dat aan deze werkruimte gekoppeld is.' : r.body.error; }
  function stop(tekst) { throw new Error(tekst); }

  function lessen() {
    return K.api('/api/loop/observation/inbox', { workspaceCode: code() }).then(function (r) { if (r.body.ok) inbox = r.body.items; return r; });
  }
  /* Het bewijs draagt alleen verwijzingen, geen tekst. De namen komen uit de kennisbank en de
     besluiten van dit lid; wie er een niet mag zien, leest gewoon de datum. */
  function metNamen(r) {
    if (!r.body.ok) return r;
    return Promise.all([artikelen(true), K.api('/api/bedrijf/besluiten', {})]).then(function (x) {
      var art = {}, bes = {};
      x[0].forEach(function (a) { art[a.id] = a.titel; }); (x[1].body.besluiten || []).forEach(function (b) { bes[b.id] = b.titel; });
      r.body.changes.forEach(function (c) {
        var o = c.receipt;
        c.titel = (art[o.newRef.id] || 'Artikel') + ', versie ' + o.newRef.version; c.sub = bes[o.decisionRef.id] || dag(o.appliedAt);
      });
      return r;
    });
  }
  function bewijs() { return K.api('/api/loop/proof', { workspaceCode: code() }).then(metNamen); }
  function artikelen(ook) { return K.api('/kennis/zoek', { ookVervallen: ook === true }).then(function (r) { return r.body.artikelen || []; }); }
  function refVan(a) { return { domain: 'workos', type: a.soort === 'runbook' ? 'runbook' : 'procedure', id: a.id, version: a.versie }; }
  function artikelRef(id) {
    return artikelen().then(function (rij) {
      var a = rij.find(function (x) { return x.id === id; });
      return a ? refVan(a) : stop('Kies een artikel dat nu geldt.');
    });
  }

  /* De keuzelijsten die alleen de lus kent (./kiezers.js). */
  var E = window.RTGWerkKiezers.eigen;
  function keuzes(belofte, maak) {
    return belofte().then(function (r) { return { body: r.body.ok ? { keuzes: maak(r.body) } : { waarom: fout(r) } }; });
  }
  E.les = function () {
    return keuzes(lessen, function (d) { return d.items.filter(function (x) { return x.observationRef.domain === 'workos'; })
      .map(function (x) { return { id: x.observationRef.id, titel: x.title, sub: dag(x.occurredAt) }; }); });
  };
  E.wijziging = function () {
    return keuzes(bewijs, function (d) { return d.changes.map(function (x) { return { id: x.receipt.receiptId, titel: x.titel, sub: x.sub }; }); });
  };
  E.draaiboek = function () {
    return artikelen().then(function (rij) { return { body: { keuzes: rij.filter(function (a) { return a.soort === 'runbook'; }).map(function (a) { return { id: a.id, titel: a.titel, sub: 'versie ' + a.versie }; }) } }; });
  };
  function besluiten(type) {
    return function () {
      return keuzes(function () { return K.api('/api/bedrijf/besluiten', { status: 'aangenomen' }); }, function (d) {
        return d.besluiten.filter(function (b) { return b.wijzigt && b.wijzigt.type === type; }).map(function (b) { return { id: b.id, titel: b.titel }; });
      });
    };
  }
  E['besluit-procedure'] = besluiten('procedure'); E['besluit-runbook'] = besluiten('runbook');

  /* Van formulier naar lus. */
  function wijzig(veld) {
    return function (v, op) {
      if (!v.decisionId) stop('Kies eerst een aangenomen besluit. Een voorstel doet u bij "Lessen bekijken".');
      return K.api('/api/bedrijf/besluiten', { status: 'aangenomen' }).then(function (r) {
        var b = (r.body.besluiten || []).find(function (x) { return x.id === v.decisionId; }), uit = { operationId: op, decisionId: v.decisionId };
        if (!b) stop('Dat besluit is niet meer aangenomen.');
        uit[veld] = b.wijzigt; uit.data = { title: v.title || '', text: v.text || '', validUntil: v.validUntil || null };
        return uit;
      });
    };
  }
  var maakt = {
    '/api/bedrijf/loop/incident/observe': function (v, op) {
      if (!v.dag) stop('Wanneer zag u dit?');
      var uit = { operationId: op, incidentId: v.incidentId, title: v.title || '', text: v.text || '', purpose: DOEL,
        occurredAt: new Date(Math.min(Date.now(), new Date(v.dag + 'T12:00:00').getTime())).toISOString() };
      if (v.bewijs) { uit.verificationOf = { domain: 'workos', type: 'change-receipt', id: v.bewijs, version: 1 }; if (v.assessment) uit.assessment = v.assessment; }
      return v.draaiboek ? artikelRef(v.draaiboek).then(function (ref) { uit.runbookRef = ref; return uit; }) : uit;
    },
    '/api/bedrijf/loop/incident/lifecycle': function (v, op) {
      return lessen().then(function () {
        var x = inbox.find(function (y) { return y.observationRef.id === v.les; });
        return x ? { operationId: op, observationRef: x.observationRef, status: v.status, reason: v.reason || '' } : stop('Kies een les.');
      });
    },
    '/api/bedrijf/loop/procedure/change': wijzig('procedureRef'), '/api/bedrijf/loop/runbook/change': wijzig('changeTargetRef'),
    '/api/loop/observation/inbox': function () { return { workspaceCode: code() }; },
    '/api/loop/proof': function () { return { workspaceCode: code() }; },
    '/api/loop/recall/present': function (v, op) {
      return artikelRef(v.artikel).then(function (ref) {
        return { operationId: op, context: { workspaceCode: code(), scopeRefs: [ref], action: 'werkwijze-lezen', purpose: DOEL } };
      });
    }
  };
  function doe(route, velden, op) {
    return Promise.resolve().then(function () { return maakt[route](velden, op); }).then(function (lijf) { return K.api(route, lijf); })
      .then(function (r) { if (r.body.error) r.body.error = fout(r); else if (route.indexOf('/inbox') > 0) inbox = r.body.items;
        if (r.body.error) return r;
        if (route === '/api/loop/proof') return metNamen(r);
        return r.body.recall ? bewijs().then(function (b) { r.body.namen = b.body.changes || []; return r; }) : r; },
        function (e) { return { status: 0, body: { error: e.message } }; });
  }

  function laad() {
    var geldig = C.binding();
    lessen().then(function (r) {
      if (!geldig()) return;
      K.lijst($('mLijst'), (r.body.items || []).map(function (x) { return K.rij('<b>' + esc(x.title) + '</b>', esc(dag(x.occurredAt))); }), r.body.ok ? 'Nog geen lessen vastgelegd.' : fout(r));
    });
    bewijs().then(function (r) {
      if (!geldig()) return;
      K.lijst($('mExtra'), (r.body.changes || []).map(function (x) { return K.rij(esc(x.titel), esc(x.sub)); }), 'Geen wijzigingen om op terug te kijken.');
    });
    $('mLet').textContent = 'Een les verandert niets vanzelf. U stelt een wijziging voor, uw collega\'s besluiten, en pas daarna krijgt het artikel een nieuwe versie.';
  }
  window.RTGWerkModules.MODULES.leren = { titel: 'Leren van storingen', laad: laad };
  window.RTGWerkLeren = { maakt: maakt, doe: doe, fout: fout, dag: dag, artikelen: artikelen, artikelRef: artikelRef, les: function (i) { return inbox[i]; } };
})();
