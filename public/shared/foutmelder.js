/* Een fout die niemand ziet, bestaat wel.

   Waarom dit bestaat. Een gebruiker meldde een zwart beginscherm. Drie keer is
   er een oorzaak aangewezen die achteraf niet de zijne was, want er was niets
   te zien: geen melding, geen spoor, en de console van een telefoon is voor de
   meeste mensen onbereikbaar. Raden kost dan dagen en levert reparaties op voor
   problemen die iemand anders had.

   Deze laag meldt een onafgevangen fout aan de server, zodat hij in hetzelfde
   logboek staat als de serverfouten. Niet meer dan dat.

   Alleen een vaste foutcategorie verlaat het toestel; vrije fouttekst en
   zelfgekozen foutnamen kunnen persoonsgegevens bevatten. Bronpositie en
   schermpad blijven diagnosevelden en vragen afzonderlijke kwalificatie.

   Hoogstens drie meldingen per paginabezoek: gaat er iets in een lus stuk, dan
   is de derde melding net zo bruikbaar als de driehonderdste, en de rest is
   alleen maar verkeer. */
(function () {
  'use strict';
  if (window.RTGFoutmelder) return;

  var GESTUURD = 0, MAX = 3;

  /* Een afgebroken documentovergang is geen applicatiefout. Chromium maakt
     deze promises zelf en kan ze al afwijzen voordat de ontvangende pagina
     haar overgangsobserver heeft geladen. Alleen de drie bekende, letterlijke
     browsermeldingen worden genegeerd; iedere onbekende variant blijft naar de
     foutcollector gaan. Dezelfde gesloten lijst bewaakt de lokale proeven in
     scripts/lib/browserruis.js. */
  function browserruis(melding) {
    return melding === 'Transition was skipped' ||
      melding === 'Transition was aborted because of invalid state. ViewTransition opt-in disabled' ||
      melding === 'Transition was aborted because of invalid state. Page already revealed';
  }

  function meld(soort, melding, bestand, regel) {
    if (GESTUURD >= MAX) return;
    GESTUURD++;
    var lijf = {
      soort: ['fout', 'belofte', 'leeg-scherm'].indexOf(soort) >= 0 ? soort : 'fout',
      melding: ['Error', 'TypeError', 'ReferenceError', 'RangeError', 'SyntaxError',
        'URIError', 'EvalError', 'AggregateError', 'leeg-scherm'].indexOf(melding) >= 0 ? melding : 'Error',
      bestand: String(bestand || '').split('/').pop().slice(0, 80),
      regel: Number(regel) || 0,
      pad: String(location.pathname).slice(0, 120),
      ingelogd: !!(function () { try { return localStorage.getItem('rtg_member_token'); } catch (e) { return null; } })()
    };
    try {
      /* sendBeacon overleeft een pagina die meteen daarna sluit; dat is precies
         wat er gebeurt als iemand een kapot scherm wegklikt. Lukt dat niet, dan
         een gewone fetch die we bewust niet afvangen op falen: een melding die
         niet aankomt mag geen tweede fout maken. */
      var json = JSON.stringify(lijf);
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/fout/client', new Blob([json], { type: 'application/json' }));
      } else {
        fetch('/api/fout/client', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json, keepalive: true })
          .catch(function () {});
      }
    } catch (e) { /* een melder die zelf omvalt helpt niemand */ }
  }

  window.addEventListener('error', function (e) {
    var melding = e && (e.message || 'onbekende fout');
    if (!browserruis(melding)) meld('fout', e && e.error && e.error.name, e && e.filename, e && e.lineno);
  });
  window.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    var melding = r && (r.message || r);
    if (!browserruis(melding)) meld('belofte', r && r.name, r && r.fileName, r && r.lineNumber);
  });

  /* EEN LEEG SCHERM IS OOK EEN STORING, ook al gooit er niets.

     Bij een gemeld zwart beginscherm kwam er geen enkele fout binnen, terwijl
     de app aantoonbaar draaide: tientallen geslaagde verzoeken, geen
     uitzondering. Dan is het geen crash maar opmaak -- en daar helpt een
     foutmelder niet tegen, want er valt niets te vangen.

     meetLeeg() meldt uitsluitend de vaste categorie. Vrije DOM-klassennamen,
     CSS-waarden en de reden gaan niet naar de collector. */
  function meetLeeg(reden) {
    try {
      /* RTG Command bedekt de leden-shell bewust en verbergt #shell. De lege
         werktafel is een geldige landing met bank en console, geen zwart
         scherm. Zonder deze uitsluiting stuurde elke gezonde Command-sessie
         een vals alarm met shell=0 en midden=DIV.cmd-leeg. */
      var command = document.getElementById('rtgCommand');
      if (command && command.getBoundingClientRect().width > 0 &&
          command.getBoundingClientRect().height > 0) return;
      meld('leeg-scherm', 'leeg-scherm', 'layout', 0);
    } catch (e) { /* meten mag nooit de oorzaak van iets worden */ }
  }

  window.RTGFoutmelder = { meld: meld, meetLeeg: meetLeeg };
})();
