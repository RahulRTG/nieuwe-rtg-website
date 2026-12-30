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
