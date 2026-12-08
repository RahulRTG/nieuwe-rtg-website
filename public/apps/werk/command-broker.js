/* Transportadapter voor dezelfde commandobalk. Geen tweede scherm of
   interpretatiemotor; preview en uitvoering blijven van de bestaande broker. */
(function () {
  'use strict';
  var K = window.RTGWerk, modus = 'unavailable', generatie = 0, contextId = null, lopend = null;
  var bewaarsleutel = 'rtg.work.command.v1';
  function wisOntvangst() { try { window.sessionStorage.removeItem(bewaarsleutel); } catch (_) {} }
  function leesOntvangst() {
    var raw = window.sessionStorage.getItem(bewaarsleutel);
    if (!raw) return null;
    var r;
    try { r = raw.length < 2000 ? JSON.parse(raw) : null; } catch (_) {}
    if (!r || r.version !== 1 || r.contextId !== contextId ||
        !/^xpv_[a-f0-9]{24}$/.test(r.previewId) || !/^work-command-[a-f0-9]{32}$/.test(r.idempotencyKey)) {
      wisOntvangst(); return null;
    }
    return { previewId: r.previewId, idempotencyKey: r.idempotencyKey, confirmed: true };
  }
  function bewaarOntvangst(opdracht) {
    if (!/^ctx_[a-f0-9]{20}$/.test(contextId || '')) throw Error('Geen actuele werkcontext');
    var r = { version: 1, contextId: contextId, previewId: opdracht.previewId, idempotencyKey: opdracht.idempotencyKey };
    window.sessionStorage.setItem(bewaarsleutel, JSON.stringify(r));
  }
  function ctx() { return document.getElementById('wkRahulContext'); }
  function herstelBeschikbaar() {
    if (modus !== 'experience' || lopend) return;
    try {
      var opdracht = leesOntvangst(), g = generatie, v = K.sessieVersie();
      if (opdracht) toonUitvoering(opdracht, function () { return g === generatie && v === K.sessieVersie(); }, true);
    } catch (_) { ctx().textContent = 'Tijdelijk herstelgeheugen is niet beschikbaar. Er wordt niets automatisch uitgevoerd.'; }
  }
  function transport(waarde, context) {
    var nieuw = waarde === 'experience' || waarde === 'legacy' ? waarde : 'unavailable';
    var volgendeContext = context || null, gewijzigd = nieuw !== modus || volgendeContext !== contextId;
    if (gewijzigd) ++generatie;
    modus = nieuw; contextId = volgendeContext;
    if (gewijzigd) herstelBeschikbaar();
  }
  K.bijSessiewissel(function () { ++generatie; modus = 'unavailable'; contextId = null; lopend = null; wisOntvangst(); });
  function knop(tekst, klik) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'knop'; b.textContent = tekst;
    b.onclick = function () { if (!b.disabled && b.isConnected) klik(b); };
    ctx().appendChild(b); return b;
  }
  function probeer(tekst, nogGeldig, zoek) {
    return voorstel({ bedoeling: tekst }, nogGeldig, zoek, tekst);
  }
  function voorstel(parameters, nogGeldig, zoek, tekst) {
    var g = ++generatie, versie = K.sessieVersie();
    function geldig() { return g === generatie && versie === K.sessieVersie() && nogGeldig(); }
    if (modus !== 'experience') {
      ctx().textContent = 'Laad eerst uw werkruimte. De veilige uitvoeringsroute is nog niet bevestigd.'; return;
    }
    try {
      var vorige = leesOntvangst();
      if (vorige) return toonUitvoering(vorige, geldig, true);
    } catch (_) { ctx().textContent = 'Tijdelijk herstelgeheugen is niet beschikbaar. Er is niets uitgevoerd.'; return; }
    ctx().textContent = 'Uw zakelijke voorstel wordt gecontroleerd...';
    K.api('/api/experience/intent/preview', { world: 'work', intent: 'workos.command.execute',
      version: 1, parameters: parameters }).then(function (r) {
      if (!geldig() || !r.isActueel()) return;
      var d = r.body || {}, p = d.preview;
      if (r.status === 400 && d.code === 'WORK_NO_COMMAND' && zoek) return zoek(tekst, geldig);
      if (r.status !== 200 || !d.ok || !p || !p.id || p.intent !== 'workos.command.execute' || p.world !== 'work' ||
          !p.confirmation || p.confirmation.required !== true) {
        ctx().textContent = d.error || 'Het voorstel kon niet worden bevestigd.'; return;
      }
      var sleutel;
      try { sleutel = window.RTGId('work-command'); }
      catch (_) { ctx().textContent = 'Veilige browser-willekeur ontbreekt. Er wordt niets uitgevoerd.'; return; }
      var opdracht = { previewId: p.id, idempotencyKey: sleutel, confirmed: true };
      toonUitvoering(opdracht, geldig, false, p.confirmation.text);
    }).catch(function () {
      if (geldig()) ctx().textContent = 'Het voorstel kwam niet bevestigd terug. Er is geen uitvoeringsverzoek verstuurd.';
    });
  }
  function toonUitvoering(opdracht, geldig, hervatten, tekst) {
      function herstel() {
        if (!geldig()) return;
        ctx().textContent = 'De uitkomst is nog onbekend. Controleer of voltooi dezelfde bevestigde opdracht; er wordt geen nieuwe opdracht gemaakt. ';
        knop('Controleer en hervat', uitvoeren);
      }
      function uitvoeren(b) {
        if (!geldig() || lopend) return;
        try { bewaarOntvangst(opdracht); }
        catch (_) { ctx().textContent = 'De herstelverwijzing kon niet worden bewaard. Er is geen uitvoeringsverzoek verstuurd.'; return; }
        b.disabled = true;
        var verzoek = {}; lopend = verzoek;
        function afgerond() { if (lopend === verzoek) lopend = null; }
        K.api('/api/experience/intent/execute', opdracht).then(function (r) {
          afgerond();
          if (!geldig() || !r.isActueel()) return;
          var d = r.body || {};
          if (r.status === 200 && d.ok && d.actiebon && d.evidence) {
            wisOntvangst();
            ctx().textContent = (d.replay ? 'Eerder uitgevoerd: ' : 'Uitgevoerd: ') + d.actiebon.samenvatting +
              '. Actiebon ' + d.actiebon.id + '. Bewijs ' + d.evidence.id + '.'; return;
          }
          if (r.status >= 500 || r.status === 200 || !r.status) return herstel();
          ctx().textContent = d.error || 'De opdracht is geweigerd. Bekijk uw werkruimte en rechten.';
          knop('Sluit deze herstelverwijzing', function () { if (!geldig()) return; wisOntvangst(); ctx().textContent = 'Herstelverwijzing gesloten. Controleer het dossier voordat u dezelfde opdracht opnieuw geeft.'; });
        }).catch(function () { afgerond(); herstel(); });
      }
      if (hervatten) return herstel();
      ctx().textContent = tekst + ' Er is nog niets uitgevoerd. Uw rechten worden bij uitvoering opnieuw gecontroleerd. ';
      knop('Voer uit', uitvoeren);
  }
  window.RTGWerkBroker = { transport: transport, herstel: herstelBeschikbaar,
    regel: function (parameters, geldig) { return voorstel(parameters, geldig); },
    gebruikt: function () { return modus !== 'legacy'; }, probeer: probeer };
})();
