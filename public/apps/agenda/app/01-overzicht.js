/* RTG Agenda, de bediening: welk venster u ziet (maand, week of lijst),
   het laden van afspraken plus de RTG-laag, Rahul die in gewone taal
   plant, en de ICS-export waarmee deze agenda met elke agenda ter wereld
   praat. Het tekenen woont in kalender.js, het paneel in paneel.js. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var K = window.RTGAgendaKal;
  var token = null;
  try { token = localStorage.getItem('rtg_member_token'); } catch (e) {}

  function zelfde() { try { return !!token && localStorage.getItem('rtg_member_token') === token; } catch (e) { return false; } }
  function sessieFout() { return { status: 401, body: { error: window.RTGDailyCopy.value('sessionChanged') } }; }
  var api = function (pad, body) {
    if (!zelfde()) return Promise.resolve(sessieFout());
    return window.RTGOperation.requestJson(window.fetch.bind(window), '/api/agenda/' + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      if (!zelfde()) return sessieFout();
      var b = r.body || {}, bevestigd = pad === 'ai' ? b.gedaan === true && b.handmatig !== true :
        ['bewaar', 'toevoegen', 'wijzig', 'verwijder', 'uitnodig', 'antwoord'].indexOf(pad) !== -1 && b.ok === true;
      // Alleen invalidatie; de widget leest zelf opnieuw bij Agenda. De
      // broncontext van een open editor blijft bij diens eigen paneelbeurt.
      if (r.status === 200 && !b.error && bevestigd)
        document.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: 'agenda' } }));
      return r;
    });
  };
  var meldT; var meld = function (t) {
    var m = $('#melding'); m.textContent = t; m.classList.add('zie');
    clearTimeout(meldT); meldT = setTimeout(function () { m.classList.remove('zie'); }, 3200);
  };

  var nu = new Date();
  var vandaag = [nu.getFullYear(), String(nu.getMonth() + 1).padStart(2, '0'), String(nu.getDate()).padStart(2, '0')].join('-');
  var stand = { weergave: 'dag', anker: vandaag };
  window.RTGRouteMemory.register('agenda', {
    capture: function () { return { weergave: stand.weergave, anker: stand.anker }; },
    restore: function (value) {
      if (['dag','maand','week','lijst'].indexOf(value.weergave) >= 0) stand.weergave = value.weergave;
      if (/^\d{4}-\d{2}-\d{2}$/.test(value.anker || '') && Number.isFinite(Date.parse(value.anker))) stand.anker = value.anker;
      return true;
    }
  });
  window.RTGRouteMemory.start();
  var gekozenDatum = new URLSearchParams(window.location.search).get('datum');
  if (/^\d{4}-\d{2}-\d{2}$/.test(gekozenDatum || '') && Number.isFinite(Date.parse(gekozenDatum))) {
    stand.anker = gekozenDatum; stand.weergave = 'dag';
  }
  var paneel = window.RTGAgendaPaneel.maak(api, meld, laad);

  /* het datumvenster hoort bij de weergave: de maand laadt zijn hele
     raster (inclusief de randen van de buurmaanden), de week zijn zeven
     dagen, de lijst dertig dagen vooruit */
  function venster() {
    if (stand.weergave === 'week' || stand.weergave === 'dag') {
      var ma = K.maandagVan(stand.anker);
      return { van: ma, tot: K.plusDagen(ma, 6) };
    }
    if (stand.weergave === 'lijst') return { van: stand.anker, tot: K.plusDagen(stand.anker, 30) };
    var eerste = stand.anker.slice(0, 8) + '01';
    var start = K.maandagVan(eerste);
    return { van: start, tot: K.plusDagen(start, 41) };
  }

  var laadVersie = 0;
  function laad() {
    var v = venster(), versie = ++laadVersie;
    api('bereik', v).then(function (r) {
      if (versie !== laadVersie) return;
      if (r.status !== 200) { window.RTGDaily.render('agenda', 'error', { retry: laad }); return meld(r.body.error || window.RTGDailyCopy.value('failed')); }
      var alles = (r.body.items || []).concat(r.body.ecosysteem || []);
      alles.sort(function (a, b) {
        return a.datum.localeCompare(b.datum) || String(a.tijd || '').localeCompare(String(b.tijd || ''));
      });
      stand.items = alles;
      teken();
      window.RTGRouteMemory.ready('agenda');
    });
  }
  function teken() {
    if (!stand.items) return;
    var acties = { item: function (x) { paneel.toon(x); }, dag: function (dag) { paneel.toon({ datum: dag }); } };
    window.RTGAgendaEditorial(stand, function (dag) { stand.anker = dag; stand.weergave = 'dag'; laad(); }, laad);
    $('#periode').textContent = K[stand.weergave]($('#kal'), stand.anker, stand.items, acties, vandaag);
    ['wDag', 'wMaand', 'wWeek', 'wLijst'].forEach(function (id) {
      var active = id.slice(1).toLowerCase() === stand.weergave;
      $('#' + id).classList.toggle('aan', active);
      $('#' + id).setAttribute('aria-pressed', String(active));
    });
  }
  window.addEventListener('rtglang', teken);
