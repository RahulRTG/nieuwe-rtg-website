/* RTG Design System: de twee pagina's naast "Dit scherm" in de open Edge.

   Bezig     waar u vandaan kwam (RTGDs.bezig(): pad en titel per tabblad).
   Hele app  elke functie uit shared/sprongindex.json, dezelfde lijst als de
             sprong; er komt geen tweede register bij.

   Beide openen een scherm IN de Edge, als kader met ?embed=1. Dat is de
   bestaande ingebedde stand (shell.js): het kind tekent geen eigen kop of
   Edge en houdt zijn eigen sessie, rechten en server. Zo bedient u een ander
   deel van de app terwijl het grote scherm blijft staan. "Op het grote
   scherm" is een gewone link. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R || !R.edgeScherm || R.edgeApp) return;
  var el = R.hulp.el, index = null;

  /* embed=1 hoort in de query, dus voor een eventueel #anker. */
  function ingebed(pad) {
    var i = pad.indexOf('#'), voor = i < 0 ? pad : pad.slice(0, i);
    return voor + (voor.indexOf('?') < 0 ? '?' : '&') + 'embed=1' + (i < 0 ? '' : pad.slice(i));
  }
  /* Dezelfde grens als de sprong: alleen een interne app-route. Een tab of
     os-app woont in de leden-app en opent daar met zijn stand in de hash. */
  var ROUTE = /^\/apps\/(?!\.{1,2}(?:\/|[?#]|$))(?!.*\/\.{1,2}(?:\/|[?#]|$))[A-Za-z0-9_.\/-]+(?:[?#][^\s]*)?$/;
  function veilig(x) {
    var pad = x.url || (x.sleutel ? '/apps/app.html#' + (x.soort === 'tab' ? 'tab=' : 'os=') + encodeURIComponent(x.sleutel) : '');
    return ROUTE.test(pad) ? pad : null;
  }
  function kader(p, pad, titel, terug) {
    p.textContent = '';
    var kop = el('div', 'ds-edge__kaderkop'), t = el('h2', 'ds-edge__titel');
    t.textContent = titel; kop.appendChild(t);
    var groot = el('a', '', { href: pad }); groot.textContent = 'Op het grote scherm'; kop.appendChild(groot);
    p.appendChild(kop);
    if (terug) {
      var b = el('div', 'ds-edge__kaderkop'), k = el('button', '', { type: 'button' });
      k.textContent = terug.label; k.addEventListener('click', terug.doe); b.appendChild(k); p.appendChild(b);
    }
    p.appendChild(el('iframe', 'ds-edge__kader', { src: ingebed(pad), title: titel, loading: 'lazy' }));
  }
  function rijen(p, items, bij) {
    var ul = el('ul', 'ds-edge__rijen');
    items.forEach(function (x) {
      var li = el('li'), b = el('button', 'ds-edge__rij', { type: 'button' });
      b.appendChild(d.createTextNode(x.titel));
      if (x.klein) { var s = el('small'); s.textContent = x.klein; b.appendChild(s); }
      b.addEventListener('click', function () { bij(x); });
      li.appendChild(b); ul.appendChild(li);
    });
    p.appendChild(ul);
    return ul;
  }
  function leeg(p, titel, tekst) {
    p.textContent = '';
    var t = el('h2', 'ds-edge__titel'); t.textContent = titel; p.appendChild(t);
    var s = el('p', 'ds-edge__sub'); s.textContent = tekst; p.appendChild(s);
  }

  /* Bezig: het vorige scherm staat meteen klaar; oudere staan eronder. */
  var bezigGevuld = false;
  function bezig(p) {
    if (bezigGevuld) return;
    bezigGevuld = true;
    var eerder = R.bezig().filter(function (x) { return x.pad !== w.location.pathname; });
    if (!eerder.length) return leeg(p, 'Nog niets eerder', 'Zodra u van een ander scherm komt, staat het hier klaar om mee verder te gaan.');
    function toon(x) {
      kader(p, x.pad, x.titel);
      var rest = eerder.filter(function (y) { return y !== x; });
      if (!rest.length) return;
      var g = el('p', 'ds-edge__groep'); g.textContent = 'Daarvoor'; p.appendChild(g);
      rijen(p, rest, toon);
    }
    toon(eerder[0]);
  }

  /* Een functie in Hele app openen, met de weg terug naar de lijst. */
  var paginaApp = null;
  function inKader(pad, titel) {
    kader(paginaApp, pad, titel, { label: 'Terug naar alle functies', doe: function () { if (index) lijst(paginaApp); else app(paginaApp); } });
  }
  /* Hele app: de lijst, met een zoekveld als versnelling (nooit als voorwaarde). */
  function lijst(p) {
    p.textContent = '';
    var nu = el('div', 'ds-edge__nulijst'); p.appendChild(nu);
    if (R.edgeNu) R.edgeNu.vul(nu, inKader);
    var vorm = el('div', 'ds-edge__vraag ds-edge__zoek'), veld = el('input', '', { type: 'search', autocomplete: 'off', 'aria-label': 'Zoek een functie', placeholder: 'Zoek een functie…' });
    vorm.appendChild(veld); p.appendChild(vorm);
    var houder = el('div'); p.appendChild(houder);
    function teken() {
      var q = veld.value.trim().toLowerCase();
      var raak = index.filter(function (x) {
        return !q || x.titel.toLowerCase().indexOf(q) >= 0 || x.woorden.indexOf(q) >= 0;
      }).slice(0, q ? 40 : 400);
      houder.textContent = '';
      if (!raak.length) { var n = el('p', 'ds-edge__sub', { role: 'status' }); n.textContent = 'Geen functie gevonden.'; houder.appendChild(n); return; }
      rijen(houder, raak, function (x) { inKader(x.pad, x.titel); });
    }
    veld.addEventListener('input', teken);
    teken();
  }
  var appBegonnen = false;
  function app(p) {
    paginaApp = p;
    if (appBegonnen) return;
    appBegonnen = true;
    leeg(p, 'Hele app', 'De functies worden geladen…');
    w.fetch('/shared/sprongindex.json', { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    }).then(function (j) {
      index = (j.items || []).filter(veilig).map(function (x) {
        return { titel: x.naam, klein: x.wereld || '', pad: veilig(x), woorden: (x.woorden || []).join(' ').toLowerCase() };
      });
      /* Wie intussen al een functie opende, houdt die voor zich. */
      if (!p.querySelector('iframe')) lijst(p);
    }).catch(function () {
      appBegonnen = false;
      leeg(p, 'Hele app', 'De lijst met functies kon niet worden geladen. Veeg terug en probeer het opnieuw.');
    });
  }

  R.edgeApp = { ingebed: ingebed,
    /* Voor /ds/edge-nu.js: klap uit en toon dit scherm in de Edge. */
    toon: function (pad, titel) {
      if (!ROUTE.test(pad)) return;
      R.edgeScherm.zet('open');
      if (paginaApp) inKader(pad, titel);
    } };
  R.edgeScherm.vul('bezig', bezig);
  R.edgeScherm.vul('app', app);
}(window, document));
