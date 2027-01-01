/* RTG Media -- de speler: brongebonden manieren waarop een stuk tot leven komt.

   MUZIEK rekent uw eigen toestel uit met de motor van het Klankwerk: er reist
   geen audiobestand, alleen de getallen waarmee de maker het zelf hoorde.
   EIGEN AUDIO komt via het bestaande, kortlevende luisterticket; geen
   sessiesleutel in de bron-URL en geen kopie in een tweede opslag.
   VIDEO komt met bereik-verzoeken uit het Theater, in het origineel.
   EEN KORTE VIDEO komt rechtstreeks van het toestel van de maker, via de
   gedeelde clipdeler (/shared/clipdeler.js) -- dezelfde laag die /apps/clips.html
   gebruikt, want die bytes staan niet bij RTG en er hoort geen tweede exemplaar
   van dat protocol te bestaan (LAT.md regel 4).

   Wat elders hoort te spelen (een livestream gaat over een relay-boom van
   kijker naar kijker) zegt dat, en brengt u naar de app waar dat doorgeefluik
   staat. Een knop die doet alsof is erger dan een knop die verwijst. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var TOKEN = null;
  try { TOKEN = localStorage.getItem('rtg_member_token'); } catch (e) { TOKEN = null; }
  var meldT = null;
  function zeg(t) {
    var m = $('#melding'); m.textContent = t; m.classList.add('zien');
    clearTimeout(meldT); meldT = setTimeout(function () { m.classList.remove('zien'); }, 3000);
  }
  /* De clipdeler: DEZELFDE laag die /apps/clips.html gebruikt. Daardoor speelt
     een korte video hier ter plekke, en dient dit scherm de eigen clips ook uit
     zolang het openstaat. */
  var deler = window.RTGClipDeler ? window.RTGClipDeler.start({ token: TOKEN, opStatus: zeg }) : null;
  function zetAudioBron(media, src) {
    if (!(media instanceof HTMLMediaElement)) return;
    media.src = src;
  }
  var huidig = null, speelVersie = 0, audioVraag = null;

  function acties(s) {
    huidig = s || null;
    var a = $('#spActions');
    if (a) a.hidden = !s;
  }

  function stopAlles() {
    speelVersie++;
    if (audioVraag) { audioVraag.abort(); audioVraag = null; }
    var geluid = $('#mediaAudio');
    geluid.pause(); geluid.removeAttribute('src'); geluid.load(); geluid.hidden = true;
    if (window.RTGStudioMotor) window.RTGStudioMotor.stop();
    var f = $('#film');
    f.pause(); f.removeAttribute('src'); f.load(); f.classList.remove('zien');
    if (window.RTGOndertitelband) RTGOndertitelband.weg(document.getElementById('filmvlak'));
    var cv = $('#clipvlak'), cf = $('#clipfilm');
    cf.pause(); cf.removeAttribute('src'); cf.load();
    var ond = cv.querySelector('.ondert'); if (ond) ond.remove();
    cv.hidden = true;
    document.body.classList.remove('media-video-playing');
    acties(null);
  }
  function speel(s) {
    stopAlles();
    acties(s);
    var versie = speelVersie;
    if (s.spelen.soort === 'audio') {
      var geluid = $('#mediaAudio');
      audioVraag = new AbortController();
      $('#spTitel').textContent = s.titel;
      $('#spSub').textContent = s.maker.codenaam + ' · luistertoegang ophalen';
      fetch('/api/muziek/bestand-ticket', { method: 'POST', signal: audioVraag.signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN },
        body: JSON.stringify({ id: s.spelen.bron }) })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (versie !== speelVersie) return;
          if (!d || d.error || !/^\/api\/muziek\/luister\/[0-9a-f]{48}$/.test(d.src || ''))
            throw new Error((d && d.error) || 'De luistertoegang is niet beschikbaar.');
          zetAudioBron(geluid, d.src); geluid.hidden = false;
          $('#spSub').textContent = s.maker.codenaam + ' · eigen muziek; bronrechten zijn niet onafhankelijk gecontroleerd';
          geluid.play().catch(function () {
            if (versie === speelVersie) zeg('Gebruik de afspeelknop om dit nummer te starten.');
          });
        }).catch(function (e) {
          if (versie === speelVersie && e.name !== 'AbortError') {
            $('#spSub').textContent = 'Niet beschikbaar'; zeg(e.message);
          }
        });
      return;
    }
    if (s.spelen.soort === 'motor') {
      fetch('/api/muziek/uitgave', { method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN },
        body: JSON.stringify({ id: s.spelen.bron }) })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (versie !== speelVersie) return;
          if (!d || d.error || !d.uitgave) return zeg((d && d.error) || 'Dat stuk kon niet geladen worden.');
          var u = d.uitgave;
          window.RTGStudioMotor.speel({ bpm: u.bpm, maten: u.maten, stappen: u.stappen, kanalen: u.kanalen }, { lus: false });
          $('#spTitel').textContent = s.titel;
          $('#spSub').textContent = s.maker.codenaam + ' · uw toestel rekent dit zelf uit; er reist geen bestand';
        });
      return;
    }
    if (s.spelen.soort === 'stream') {
      var f = $('#film');
      /* Een kijkticket voor deze video in het adres, nooit de sessie zelf
         (shared/stroom.js); spelen kan pas als de bron er staat. */
      RTGStroom.kijk(f, s.spelen.bron, { stroom: 'theater-kijk', id: s.spelen.bron.split('/').pop(), token: TOKEN })
        .then(function () { f.play().catch(function () {}); });
      f.classList.add('zien');
      document.body.classList.add('media-video-playing');
      /* Dezelfde band als in het Theater en bij een clip: shared/ondertitelband.js.
         Het gaat hier om hetzelfde bestand als in het Theater, dus een kijker die
         daar ondertitels ziet hoort ze hier ook te zien. */
      if (window.RTGOndertitelband) RTGOndertitelband.zet(document.getElementById('filmvlak'), f, s.ondertitels || []);
      $('#spTitel').textContent = s.titel;
      $('#spSub').textContent = s.maker.codenaam + ' · origineel beeld uit het Theater';
      return;
    }
    /* Een korte video speelt hier ter plekke via de gedeelde clipdeler: het
       beeld komt rechtstreeks van het toestel van de maker. Lukt dat niet (de
       maker is offline, of deze browser kan geen OPFS), dan zegt de deler dat
       zelf -- we sturen niemand naar een knop die dan alsnog niets doet. */
    if (s.spelen.soort === 'p2p' && deler) {
      var vlak = $('#clipvlak');
      vlak.hidden = false;
      document.body.classList.add('media-video-playing');
      $('#spTitel').textContent = s.titel;
      $('#spSub').textContent = s.maker.codenaam + ' · rechtstreeks van het toestel van de maker; RTG heeft dit beeld niet';
      deler.speel(vlak, { id: s.id.slice(s.id.indexOf(':') + 1), titel: s.titel, codenaam: s.maker.codenaam,
        mijn: s.mijn, online: s.online, geluid: s.geluid, knip: s.knip, ondertitels: s.ondertitels });
      return;
    }
    zeg(s.spelen.reden || 'Dit speelt in zijn eigen app.');
    var doel = new URL(s.spelen.bron, location.origin);
    if (doel.origin !== location.origin) return zeg('Open deze bron via de oorspronkelijke app.');
    window.location.href = '/' + doel.pathname.slice(1) + doel.search + doel.hash;
  }


  $('#spStop').addEventListener('click', function () {
    stopAlles();
    $('#spTitel').textContent = 'Nog stil';
    $('#spSub').textContent = 'Kies iets uit uw wereld.';
  });

  $('#mediaAudio').addEventListener('error', function () {
    if (huidig && huidig.spelen.soort === 'audio') zeg('Dit audiobestand kon niet worden afgespeeld. Vraag de luistertoegang opnieuw aan.');
  });

  $('#spLijst').addEventListener('click', function () {
    if (huidig && window.RTGMediaLijst) window.RTGMediaLijst.inLijst(huidig.id);
  });
  $('#spSamen').addEventListener('click', function () {
    if (huidig && window.RTGMediaSamen) window.RTGMediaSamen.start(huidig.id);
  });

  window.RTGMediaSpeler = { speel: speel, stop: stopAlles, deler: deler };
})();
