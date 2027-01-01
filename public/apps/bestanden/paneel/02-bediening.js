/* Bestandsmetadata versiegebonden bewaren, verwijderen en delen vanuit het paneel. */
  $('#bkBewaar').addEventListener('click', function () {
    if (!open) return;
    var g = beurt;
    B().api('wijzig', { id: open.id, expectedVersion: open.documentVersion, naam: $('#bkNaam').value, map: $('#bkMap').value || null })
      .then(function (r) {
        if (!actueel(g)) return;
        if (r.body.error) return B().meld(r.body.error);
        B().meld('Bewaard.'); dicht(); B().laad();
      });
  });
  $('#bkSter').addEventListener('click', function () {
    if (!open) return;
    var g = beurt;
    B().api('wijzig', { id: open.id, expectedVersion: open.documentVersion, ster: !open.ster }).then(function (r) {
      if (!actueel(g)) return;
      if (r.body.error) return B().meld(r.body.error); dicht(); B().laad();
    });
  });
  $('#bkHaal').addEventListener('click', function () { haal(null); });
  $('#bkNieuwVersie').addEventListener('click', function () { $('#versiekiezer').click(); });
  $('#versiekiezer').addEventListener('change', function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f || !open) return;
    var g = beurt;
    B().meld('Bezig met de nieuwe versie.');
    B().stuur(f, open.id).then(function (r) {
      if (!actueel(g)) return;
      if (r.body.error) return B().meld(r.body.error);
      B().meld('Nieuwe versie geplaatst; de oude staat in de geschiedenis.');
      dicht(); B().laad();
    });
  });
  $('#bkDeel').addEventListener('click', function () {
    if (!open) return;
    var g = beurt;
    var code = $('#bkCode').value.trim();
    if (!code) return;
    B().api('deel', { id: open.id, codenaam: code }).then(function (r) {
      if (!actueel(g)) return;
      if (r.body.error) return B().meld(r.body.error);
      $('#bkCode').value = '';
      open.gedeeldMet = r.body.gedeeldMet || [];
      $('#bkGedeeld').textContent = 'Gedeeld met: ' + open.gedeeldMet.join(', ');
      B().meld('Gedeeld; de ander kan kijken en nieuwe versies plaatsen.');
    });
  });
  $('#bkWeg').addEventListener('click', function () {
    if (!open) return;
    var g = beurt;
    var vraag = !open.vanMij ? 'Uzelf van dit gedeelde bestand halen?'
      : (open.weg ? 'Dit bestand voorgoed weggooien, met alle versies?' : 'Naar de prullenbak? Herstellen kan 30 dagen.');
    if (!confirm(vraag)) return;
    B().api(open.vanMij && open.weg ? 'wis' : 'weg', { id: open.id }).then(function (r) {
      if (!actueel(g)) return;
      if (r.body.error) return B().meld(r.body.error);
      B().meld(r.body.prullenbak ? 'In de prullenbak; herstellen kan 30 dagen.' : 'Gebeurd.');
      B().laad().then(function () { if (actueel(g)) dicht(); });
    });
  });
  $('#bkHerstel').addEventListener('click', function () {
    if (!open) return;
    var g = beurt;
    B().api('herstel', { id: open.id }).then(function (r) {
      if (!actueel(g)) return;
      if (r.body.error) return B().meld(r.body.error);
      B().meld('Terug in de kluis.'); B().laad().then(function () { if (actueel(g)) dicht(); });
    });
  });
  function dicht() {
    beurt++;
    $('#bkScrim').classList.remove('open'); document.querySelector('main').inert = false; open = null; bron(null);
    if (trigger && trigger.isConnected) trigger.focus();
    else { var fallback = $('#pad button'); if (fallback) fallback.focus(); }
  }
  /* WIE ER OPENSTAAT, LEESBAAR VAN BUITEN. De adaptieve laag (apps/bestanden/
     adaptief.js) heeft het bestand zelf nodig -- niet om er iets mee te doen,
     maar om te weten welk gewicht de handelingen hier hebben: een bestand naar
     de prullenbak is terug te draaien, een bestand dat er al in ligt niet.

     Alleen LEZEN. Wie hier ooit een setter bijzet, geeft twee lagen de
     mogelijkheid te bepalen welk bestand openstaat, en dan is de vraag welke van
     de twee gelijk heeft. */
  $('#bkDicht').addEventListener('click', dicht);

