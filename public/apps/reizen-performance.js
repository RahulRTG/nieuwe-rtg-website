(function (w, d) {
  'use strict';
  var R = {};
  R.$ = function (s, r) { return (r || d).querySelector(s); };
  R.$$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  if (new URLSearchParams(w.location.search).get('embed') === '1') {
    d.documentElement.classList.add('tos-ingebed');
  }
  try { R.token = localStorage.getItem('rtg_member_token'); } catch (e) { R.token = null; }
  /* Bestemmingen en aanbod komen uit Mobility OS. Geen ingebouwde plaatsenlijst:
     als de bron niet antwoordt, werkt het scherm niet overtuigend door met een
     oud voorbeeld. */
  R.plekken = [];
  R.staat = { blad: 'vandaag', reizen: null, bestemming: null, vertrek: null,
    moment: 'nu', voertuig: 'limousine', voertuigLabel: 'EXECUTIVE', indicatie: null,
    personen: 2, koffers: 2, zoekTimer: null };
  R.meldAdaptief = function () {};

  var toastTimer;
  R.toast = function (tekst) {
    var el = R.$('#toast'); el.textContent = tekst; el.classList.add('toon');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('toon'); }, 3200);
  };
  R.dialogOpen = function (el) {
    if (!el) return;
    if (typeof el.showModal === 'function') el.showModal(); else el.setAttribute('open', '');
  };
  R.dialogSluit = function (el) {
    if (!el) return;
    if (typeof el.close === 'function') el.close(); else el.removeAttribute('open');
  };
  R.api = function (pad, body) {
    var koppen = { 'Content-Type': 'application/json' };
    if (R.token) koppen.Authorization = 'Bearer ' + R.token;
    return fetch(pad, { method: 'POST', headers: koppen, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) { var fout = new Error(data.error || 'De verbinding met RTG lukte niet.'); fout.status = r.status; fout.data = data; throw fout; }
        return data;
      }); });
  };
  /* Datum en bedrag volgen de taal van het lid (TRAVELOS-MIGRATIE.md par. 0). */
  R.taal = function () { return d.documentElement.lang || 'nl'; };
  R.vandaagISO = function (sprong) { return new Date(Date.now() + (sprong || 0) * 86400000).toISOString().slice(0, 10); };
  R.maak = function (tag, klasse, tekst) {
    var el = d.createElement(tag); if (klasse) el.className = klasse; if (tekst != null) el.textContent = tekst; return el;
  };
  R.eur = function (centen) {
    return new Intl.NumberFormat(R.taal(), { style: 'currency', currency: 'EUR' }).format((Number(centen) || 0) / 100);
  };
  R.wisselBlad = function (naam, schrijfHash, opties) {
    /* De lijst bladen staat hier EEN keer; wie er een toevoegt aan het scherm
       moet hem hier ook noemen, anders valt de tab stil terug op Vandaag. */
    if (!['vandaag', 'reizen', 'taxi', 'samen', 'rahul'].includes(naam)) naam = 'vandaag';
    R.staat.blad = naam;
    /* De cover is de ingang, geen blijvende taakknop nadat een tab is gekozen.
       Alleen de taxitaak heeft hier een unieke primaire formulierhandeling. */
    var entree = R.$('[data-betreed]'), rit = R.$('#boekRit');
    if (entree) {
      if (naam === 'vandaag' && opties && opties.restore && !location.hash) entree.setAttribute('data-hoofdactie', '');
      else entree.removeAttribute('data-hoofdactie');
    }
    if (rit) {
      if (naam === 'taxi') rit.setAttribute('data-hoofdactie', '');
      else rit.removeAttribute('data-hoofdactie');
    }
    R.$$('[data-blad]').forEach(function (blad) { var aan = blad.dataset.blad === naam; blad.hidden = !aan; blad.classList.toggle('actief', aan); });
    R.$$('[data-tab]').forEach(function (knop) { var aan = knop.dataset.tab === naam; knop.classList.toggle('actief', aan);
      knop.setAttribute('aria-selected', String(aan)); });
    if (schrijfHash !== false) history.replaceState(null, '', '#' + naam);
    var bladNaam = naam.charAt(0).toUpperCase() + naam.slice(1);
    d.title = 'RTG Reizen · ' + bladNaam;
    /* HET KRUIMELPAD VOLGT HET BLAD. De schil van het huis zet zijn pad bij het
       openen van de pagina; deze vier bladen zijn geen aparte pagina's, dus
       bleef er "VANDAAG" staan terwijl je op Samen keek. Een pad dat iets
       anders zegt dan het scherm is erger dan geen pad. */
    if (w.RTGEdge && w.RTGEdge.setContext) w.RTGEdge.setContext({ title: bladNaam });
    /* Boven de bladen staat de Cover. Een gekozen blad schuift dus naar de
       bladen toe, en niet naar de bovenkant van de pagina (dat is de foto). */
    if (!opties || !opties.restore) {
      var rustig = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var plek = R.$('#inhoud');
      if (plek && plek.scrollIntoView) plek.scrollIntoView({ block: 'start', behavior: rustig ? 'auto' : 'smooth' });
    }
    if (naam === 'samen' && opties && opties.restore && R.laadSamen) R.laadSamen();
    if (naam === 'taxi' && R.laadMobiliteit) R.laadMobiliteit();
    R.meldAdaptief();
  };

  R.$$('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { R.wisselBlad(b.dataset.tab); }); });
  R.$$('[data-naar-blad]').forEach(function (b) { b.addEventListener('click', function (e) {
    if (b.tagName === 'A') e.preventDefault(); R.wisselBlad(b.dataset.naarBlad); }); });
  R.$('[data-open-veilig]').addEventListener('click', function () { R.dialogOpen(R.$('#veiligDialoog')); });
  R.$$('[data-statusactie]').forEach(function (b) { b.addEventListener('click', function () {
    R.toast(b.dataset.statusactie === 'betaling' ? 'De veilige betaalflow wordt geopend vanuit uw reis.' : b.querySelector('b').textContent);
  }); });

  w.RTGReizen = R;

  /* IN DE MOBIELE WERKTAFEL IS ER ÉÉN ONDERBALK. TravelOS implementeert de
     vier bladen hierboven precies één keer; deze adapter biedt die bestaande
     wissel aan de RTG Command-balk aan. shared/adaptief/brug.js brengt alleen
     ids over de framegrens en stuurt een tik weer hierheen terug. Rechtstreeks
     geopend blijven de .ds-tabs gewoon de bediening, op desktop eveneens. */
  function startAdaptief() {
    var A = w.RTGAdaptief;
    if (!A || w.parent === w) return;
    var tabs = [
      { id: 'reizen.vandaag', naam: 'Vandaag', tab: 'vandaag' },
      { id: 'reizen.reizen', naam: 'Reizen', tab: 'reizen' },
      { id: 'reizen.taxi', naam: 'Taxi', tab: 'taxi' },
      { id: 'reizen.rahul', naam: 'Rahul', tab: 'rahul' }
    ];
    tabs.forEach(function (item) {
      A.declareer({ id: item.id, naam: item.naam, label: item.naam, groep: 'TravelOS',
        telefoon: ['balk', 'lade'], tablet: ['balk', 'lade'], bureau: ['werkbalk'],
        doe: function () { R.wisselBlad(item.tab); } });
    });
    R.meldAdaptief = function () {
      var staat = {};
      tabs.forEach(function (item) { staat[item.id] = { aan: R.staat.blad === item.tab }; });
      A.context({ bron: 'reizen.tabs', titel: 'TravelOS',
        acties: tabs.map(function (item) { return item.id; }), selectie: false, staat: staat });
    };
    R.meldAdaptief();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', startAdaptief);
  else startAdaptief();

  /* EEN WERKBLAD TEKENT GEEN TWEEDE EDGE. De werktafel (shared/command/
     bladhaak.js) markeert een blad met html.rtg-command-blad en draagt zelf de
     ene Edge; de oude rand week daar met een stijlregel op [data-rtg-edge-bar].
     De ds-Edge kent die markering nog niet (TRAVELOS-MIGRATIE.md, open punt
     voor /ds/shell.js), dus wijkt hij hier zolang dit scherm een blad is.
     Ook in elk ander kader tekent het scherm geen eigen Edge: de oude rand
     deed dat evenmin (body.rtg-edge-embed), want de buitenste pagina draagt
     de ene rand. Ingebed (?embed=1, bijvoorbeeld in Reizen & Veilig) draagt
     de ouder ook de bediening; dan wijken de eigen tabs. */
  var inKader = false;
  try { inKader = w.top !== w.self; } catch (e) { inKader = true; }
  function blad() {
    var html = d.documentElement, ingebed = html.classList.contains('tos-ingebed');
    var edge = d.querySelector('.ds-edge'), tabs = d.querySelector('.hoofdtabs');
    if (edge) edge.hidden = inKader || ingebed || html.classList.contains('rtg-command-blad');
    if (tabs) tabs.hidden = ingebed;
  }
  new MutationObserver(blad).observe(d.documentElement, { attributes: true, attributeFilter: ['class'] });
  if (d.body) new MutationObserver(blad).observe(d.body, { childList: true });
  blad();
})(window, document);
