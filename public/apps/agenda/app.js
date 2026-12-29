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
  // De lijst vindt de huidige basisdatum; bereik levert het actuele pro-record.
  // Een widgetmoment is nooit zelfstandig de schrijfdatum van een hele reeks.
  var hervatten = false;
  function hervat(id) {
    if (!/^ag[a-f0-9]{8}$/.test(id || '') || paneel.huidig() || hervatten) return Promise.resolve(false);
    var g = paneel.beurt(); hervatten = true;
    function actueel() { return zelfde() && !paneel.huidig() && paneel.beurt() === g; }
    function ontbreekt(r) { meld(r && r.body.error || window.RTGDailyCopy.value('appointmentUnavailable')); return false; }
    return api('mijn-lijst').then(function (r) {
      if (!actueel()) return false;
      if (r.status !== 200) return ontbreekt(r);
      var bron = (r.body.items || []).find(function (x) { return x.id === id; });
      if (!bron) return ontbreekt();
      return api('bereik', { van: bron.datum, tot: bron.datum }).then(function (r) {
        if (!actueel()) return false;
        if (r.status !== 200) return ontbreekt(r);
        var item = (r.body.items || []).find(function (x) { return x.id === id && x.basis === x.datum; });
        if (!item) return ontbreekt();
        stand.anker = item.basis; stand.weergave = 'dag'; laad(); paneel.toon(item); return true;
      });
    }).finally(function () { hervatten = false; });
  }
  window.RTGAgenda = { hervat: hervat, api: api };

  /* Meenemen: de agenda kent zijn eigen model, dus geeft hij dat door in
     plaats van de gedeelde laag naar het scherm te laten raden -- daar staan
     chips met een afgeknipte titel in, hier staan de velden. Wat u meeneemt
     is precies het venster dat u open hebt (maand, week of lijst). */
  if (window.RTGUitvoer) {
    RTGUitvoer.bron(function () {
      if (!stand.items) return null;
      return {
        naam: 'agenda',
        kolommen: ['datum', 'van', 'tot', 'titel', 'plek', 'bron', 'status'],
        rijen: stand.items.map(function (x) {
          return [x.datum || '', x.tijd || '', x.eind || '', x.titel || '', x.plek || '',
            x.bron || 'agenda', x.status || ''];
        })
      };
    });
  }

  function stap(n) {
    if (stand.weergave === 'week' || stand.weergave === 'dag' || stand.weergave === 'lijst') stand.anker = K.plusDagen(stand.anker, n * 7);
    else {
      var d = new Date(stand.anker.slice(0, 8) + '15T12:00:00Z');
      d.setUTCMonth(d.getUTCMonth() + n);
      stand.anker = K.iso(d);
    }
    laad();
  }
  $('#vorige').addEventListener('click', function () { stap(-1); });
  $('#volgendeK').addEventListener('click', function () { stap(1); });
  $('#vandaagBtn').addEventListener('click', function () { stand.anker = vandaag; laad(); });
  [['wDag', 'dag'], ['wMaand', 'maand'], ['wWeek', 'week'], ['wLijst', 'lijst']].forEach(function (p) {
    $('#' + p[0]).addEventListener('click', function () { stand.weergave = p[1]; laad(); });
  });
  $('#nieuwBtn').addEventListener('click', function () { paneel.toon({ datum: stand.anker }); });

  /* Gewone taal blijft bruikbaar via de serverroute, maar het scherm raadt
     nooit of een regelparser of een mens/model de inhoud leverde. */
  function handmatigePlanning(d) {
    var kaart = d && d.werkkaart || {}, stappen = (kaart.volgende || []).map(function (stap) {
      return String(stap && stap.label || '').trim(); }).filter(Boolean);
    return 'Handmatige route: ' + (kaart.titel || 'Vul de afspraak zelf in') + '. ' +
      (kaart.tekst || d.antwoord || 'Er is geen afspraak automatisch ingepland.') +
      (stappen.length ? ' Volgende stap: ' + stappen.join(' Daarna: ') : '');
  }
  function planningTekst(d) {
    if (!d) return 'Geen bevestiging ontvangen.';
    if (d.handmatig === true && d.werkkaart) return handmatigePlanning(d);
    if (d.ai === false && d.modus === 'regels') return 'Regelroute: ' +
      (d.antwoord || 'De agenda gebruikte een vaste datum- en tijdregel.');
    return d.error || d.antwoord || 'Geen bevestiging ontvangen.';
  }
  var planningBezig = false;
  function rahul() {
    var t = $('#rahulIn').value.trim();
    if (!t || planningBezig) return;
    planningBezig = true; $('#rahulBtn').disabled = true;
    window.RTGOperation.setState($('#agendaStatus'), 'sent');
    api('ai', { opdracht: t }).then(function (r) {
      var antwoord = planningTekst(r.body);
      meld(antwoord);
      if (r.status === 200 && !r.body.error && r.body.gedaan) {
        if ($('#rahulIn').value.trim() === t) $('#rahulIn').value = '';
        window.RTGOperation.setState($('#agendaStatus'), 'confirmed', { confirmed: true, source: '/api/agenda/ai' });
        laad();
      } else window.RTGOperation.setState($('#agendaStatus'), r.status === 0 ? 'waiting' : 'failed', { message: antwoord });
    }).finally(function () {
      planningBezig = false; $('#rahulBtn').disabled = false;
    });
  }
  $('#rahulBtn').addEventListener('click', rahul);
  $('#rahulIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') rahul(); });

  /* de export: een echt .ics-bestand; opent in elke agenda ter wereld */
  $('#icsBtn').addEventListener('click', function () {
    api('ics').then(function (r) {
      if (!r.body.ics) return meld('Kon de agenda niet exporteren.');
      var agendaExportLink = document.createElement('a');
      agendaExportLink.href = URL.createObjectURL(new Blob([r.body.ics], { type: 'text/calendar;charset=utf-8' }));
      agendaExportLink.download = 'rtg-agenda.ics'; agendaExportLink.click(); URL.revokeObjectURL(agendaExportLink.href);
      meld('Geëxporteerd: rtg-agenda.ics');
    });
  });

  /* ------------------------------------------ objecten uit een andere app --
     WERKRUIMTE.md par. 6. De schil sleept objecten door RTG heen, maar hij
     weet niet wat een reis IS -- dat weet deze app. Twee berichten:

       sleep-kan  "kun jij hier iets mee?"  -> we antwoorden alleen als het kan
       sleep-doe  "doe het"                 -> komt PAS na bevestiging door een mens

     Zwijgen is nee: op een soort die we niet kennen antwoorden we niet, en dan
     licht deze surface tijdens het slepen niet op.

     De handeling gebeurt met ONZE eigen sessie en ONZE eigen rechten (par. 5).
     De schil draagt alleen een verwijzing; wat hier binnenkomt is precies wat
     de verzender al op zijn scherm had staan. */
  var KAN = {
    reis: { wat: 'als afspraak in uw agenda zetten', maak: function (o) {
      var datum = (o.velden || {}).datum || '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) return null;
      return { titel: String(o.label || 'Reis').slice(0, 120), datum: datum };
    } }
  };

  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || !e.data.object) return;
    var o = e.data.object, k = KAN[o.soort];
    if (!k) return;                                   // onbekende soort: zwijgen is nee
    if (e.data.rtg === 'sleep-kan') {
      /* Alleen ja zeggen als we het ook echt kunnen. Een reis zonder bruikbare
         datum kan hier niets worden, en dan is "ja" een loze belofte. */
      if (!k.maak(o)) return;
      try { window.parent.postMessage({ rtg: 'sleep-kan-ja', wat: k.wat }, location.origin); } catch (x) {}
      return;
    }
    if (e.data.rtg !== 'sleep-doe') return;
    var invoer = k.maak(o);
    if (!invoer) return;
    api('toevoegen', invoer).then(function (r) {
      if (r.status !== 200) return meld(r.body.error || 'Het lukte niet om dit toe te voegen.');
      meld('Toegevoegd: ' + invoer.titel);
      laad();
    });
  });

  if (!token) window.RTGDaily.render('agenda', 'guest'); else { laad(); hervat(new URLSearchParams(location.search).get('afspraak')); }
})();
