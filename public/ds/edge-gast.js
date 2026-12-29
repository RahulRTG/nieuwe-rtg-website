/* RTG Design System: de Edge als GAST in de leden-app (EDGE.md par. 15.2).

   /apps/app.html is nog geen DS-scherm, maar heeft wel dezelfde Edge. Dit
   bestand is het verschil: waar de Edge hangt, wat Home en Menu daar doen en
   naar welk document "Dit scherm" kijkt. Vorm, standen en modi blijven die
   van /ds/edge*.js. De werktafel (shared/command.js) bezit de bladen, de
   functiegids (RTGEdgeDirectory) de toegang en app-main de gesprekken; hier
   wordt alleen hun publieke functie aangeroepen. */
(function (w, d) {
  'use strict';
  if (w.RTGEdgeGast) return;
  function C() { return w.RTGCommand; }
  function R() { return w.RTGDs; }
  function klik(id) { var n = d.getElementById(id); if (n) n.click(); return !!n; }

  /* Het blad dat op het grote scherm staat; null op het beginscherm. */
  function kader() { return d.querySelector('#rtgCommand .ds-command-main-selected iframe'); }
  function doc() {
    var f = kader();
    try { if (f && f.contentDocument && f.contentDocument.body) return f.contentDocument; } catch (e) {}
    return d;
  }
  /* Op het beginscherm staan oude vlakken van de app verborgen in het
     document; die zijn geen inhoud van dit moment. */
  function begin() {
    if (doc() !== d) return null;
    return { deel: null, titel: 'Uw RTG', sub: 'Kies een wereld, of open een functie in de Edge.',
      nodig: [], hoofd: null, status: '', acties: extra() };
  }
  /* De lippen staan los op het blad. Heeft het blad onder die plek bediening die
     niet weg te scrollen is, dan krijgt het daar ruimte; een blad dat wel
     scrolt krijgt een staart, zodat zijn laatste regel vrijkomt. */
  function onderrand() {
    var vlak = d.querySelector('.ds-command-main'), x = w.innerWidth / 2, nodig = false;
    if (!vlak) return;
    Array.prototype.forEach.call(vlak.querySelectorAll('.ds-command-main-selected iframe'), function (f) {
      var r = f.getBoundingClientRect(), k, v, n, wortel, scrolt, e, s;
      if (x <= r.left || x >= r.right) return;
      try { k = f.contentDocument; v = f.contentWindow; n = k.elementFromPoint(x - r.left, v.innerHeight - 24); } catch (fout) { return; }
      if (!n) return;
      wortel = k.documentElement; scrolt = wortel.scrollHeight > v.innerHeight + 80;
      if (scrolt) wortel.classList.add('rtg-command-lippen');
      for (e = n; e && e !== wortel; e = e.parentElement) {
        s = v.getComputedStyle(e);
        if (/fixed|sticky/.test(s.position) && e.offsetHeight < v.innerHeight / 2) nodig = true;
        if (/auto|scroll/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1) scrolt = true;
      }
      if (!scrolt && n.closest('button,a,input,textarea,select,[role="button"]')) nodig = true;
    });
    if (nodig !== vlak.hasAttribute('data-ds-onderrand')) vlak.toggleAttribute('data-ds-onderrand', nodig);
  }
  function staat() { return C().getSurfaceState(); }
  function vlak() {
    var s = staat(), uit = [];
    if (s.main && !s.edge) uit.push({ label: 'Zet dit blad in het tweede vlak', doe: function () { R().edgeScherm.sluit(); C().pinCurrent(); } });
    return uit;
  }
  function ruimte() {
    /* Uit de open Edge gaat de focus eerst naar de lippen, zodat sluiten van
       Uw ruimte daar weer uitkomt. */
    var open = R().edgeScherm.stand() === 'open';
    R().edgeScherm.sluit();
    if (open) R().edge.delen.balk().parentNode.querySelector('.ds-edge__mond').focus();
    var host = d.getElementById('rtgCommand'), eigenaar = host && host.__rtgSecondScreen;
    if (eigenaar) eigenaar.setState('panel');
  }
  function extra() { return [{ label: 'Uw ruimte', doe: ruimte }]; }
  function open(url, titel) { return function () { groot(url, titel); }; }
  function groot(url, titel) {
    R().edgeScherm.sluit();
    C().open(url, titel);
  }
  /* De handelingen van het blad bezit het blad zelf: eerst zijn eigen
     DS-Edge, anders zijn appmenu. */
  function acties() {
    var uit = [], f = kader();
    if (f) try {
      var k = f.contentWindow, delen = k.RTGDs && k.RTGDs.edge && k.RTGDs.edge.delen;
      if (delen && delen.schermActies) uit = delen.schermActies();
    } catch (e) {}
    return uit.concat(vlak(), extra());
  }

  function navigatie() {
    var r = R(), D = r.edge.delen, svg = r.hulp.svg, I = r.hulp.ICONEN, balk = D.balk();
    var home = D.knop('home', 'Home', svg(I.home));
    home.addEventListener('click', function () { r.edgeScherm.sluit(); C().thuis(); });
    balk.appendChild(home);
    balk.appendChild(D.bladKnop('werelden', 'Werelden', svg(I.werelden), 'Uw werelden', function () {
      return D.lijst(werelden().map(function (x) { return { label: x.name, doe: function () { kies(x); } }; }));
    }));
    balk.appendChild(D.rahulKnop());
    /* Acties houdt zijn bestaande laag: die weegt een zware handeling en zegt
       waarom iets niet kan (EDGE.md par. 11). */
    var a = D.knop('acties', 'Acties', svg(I.acties));
    a.addEventListener('click', function () {
      r.edgeScherm.zet('balk');
      if (w.RTGAdaptiveEdge) return w.RTGAdaptiveEdge.openView('now');
      D.openBlad('Acties', a, D.lijst(acties()));
    });
    balk.appendChild(a);
    balk.appendChild(D.bladKnop('menu', 'Menu', svg(I.menu), 'Menu', function () {
      return D.lijst([
        { label: 'Zoek alle functies', doe: function () { r.edgeApp.zoek(''); } },
        { label: 'Uw ruimte', doe: ruimte },
        { label: 'Berichten', icoon: I.bericht, doe: open('/apps/comm.html', 'Berichten') },
        { label: 'RTG Media', doe: open('/apps/media.html', 'RTG Media') },
        { label: 'Uw account', doe: open('/apps/ik.html', 'Uw account') },
        { label: 'Privacy en veiligheid', doe: open('/apps/veilig.html', 'Privacy en veiligheid') }
      ].concat(vlak(), [{ label: 'Instellingen', doe: function () { if (!klik('osCcBtn')) r.edgeApp.zoek('instellingen'); } }]));
    }));
  }

  /* De gids is accountgebonden en leest de sessie bij elke vraag opnieuw. */
  function gids(q) { return w.RTGEdgeDirectory ? w.RTGEdgeDirectory.search(q) : []; }
  function werelden() {
    var deuren = Array.prototype.map.call(d.querySelectorAll('#rtgCommand .cmd-nav [data-url]'), function (n) { return n.dataset.url; });
    return gids('').filter(function (x) { return x.kind === 'world' && deuren.indexOf(x.url) >= 0; });
  }
  function kies(x, q) {
    var uit = w.RTGEdgeDirectory.open(x.id, 'main', q || '');
    if (uit && uit.ok === false) return uit.reason || 'Dit onderdeel kon niet worden geopend.';
    R().edgeScherm.sluit();
    return '';
  }
  var HUIS = /^\/apps\/(?:app|index|bureau)\.html(?:[?#]|$)/;

  w.RTGEdgeGast = {
    modi: { navigatie: navigatie },
    host: function () { return d.querySelector('.ds-edge-command'); },
    /* De vlakken die de weergave van de Edge volgen. De bovenbalk en Uw ruimte
       houden hun eigen bouw en krijgen alleen hun naam in het ontwerpsysteem. */
    vlakken: function () {
      [['.rtg-v4-header', 'ds-appkop'], ['#rtgCommand .cmd-bank', 'ds-ruimte']].forEach(function (x) {
        var n = d.querySelector(x[0]); if (n) n.classList.add(x[1]);
      });
      return Array.prototype.slice.call(d.querySelectorAll('.ds-edge-command, .ds-command-main, .ds-edge--gast, .ds-begin, .ds-appkop, .ds-ruimte'));
    },
    onderrand: onderrand, doc: doc, begin: begin, acties: acties, groot: groot,
    /* Een lopend gesprek of een tweede vlak heeft zijn bediening in de balk. */
    vast: function () { return !!staat().edge || !!d.querySelector('.ds-edge-call:not([hidden])'); },
    klaar: function () { return w.RTGEdgeDirectory && w.RTGEdgeDirectory.ready ? w.RTGEdgeDirectory.ready() : Promise.resolve(); },
    /* Een wereld, een instelling en een tab van de app zelf openen op het
       grote scherm; al het andere kan in de Edge. */
    zoek: function (q) {
      return gids(q).filter(function (x) { return q || x.kind !== 'world'; }).map(function (x) {
        return { id: x.id, titel: x.name, klein: x.world, pad: x.url,
          doe: x.kind === 'world' || !x.url || HUIS.test(x.url) ? function () { return kies(x, q); } : null };
      });
    },
    werelden: function () {
      return werelden().map(function (x) {
        var teken = d.querySelector('#rtgCommand .cmd-nav [data-url="' + x.url + '"] .cmd-glyf');
        return { id: x.id, url: x.url, titel: x.name, teken: teken && teken.cloneNode(true), doe: function () { return kies(x); } };
      });
    },
    /* Open bladen leven door in de werktafel; teruggaan kost dus geen invoer. */
    bezig: function () {
      var nu = staat().main;
      return C().bladen().filter(function (x) { return !nu || x.url !== nu.url; })
        .map(function (x) { return { titel: x.titel, klein: 'Staat nog open', doe: function () { groot(x.url, x.titel); } }; });
    },
    rahul: function (q) {
      R().edgeScherm.sluit();
      var vorm = q && d.querySelector('#rtgCommand .cmd-vraagvorm'), veld = vorm && vorm.querySelector('input');
      if (!veld) return w.RTGAdaptiveEdge ? w.RTGAdaptiveEdge.openView('rahul') : C().rahul();
      C().rahul(); veld.value = q; vorm.requestSubmit();
    }
  };
}(window, document));
