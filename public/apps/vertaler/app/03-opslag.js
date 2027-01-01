  /* ---- geschiedenis en bewaarde zinnen: van het toestel, niet van ons ---- */
  var hist = [], vast = [];
  var werkKey = null, hersteld = null, werkVeilig = false, werkVersie = null, werkOnzeker = null;

  /* Export: alleen lokale bewaarde en recente zinnen. */
  if (window.RTGUitvoer) RTGUitvoer.bron(function () {
    if (!zelfdeSessie()) return null;
    var rijen = vast.map(function (h) { return ['bewaard', h.van, h.naar]; })
      .concat(hist.map(function (h) { return ['onlangs vertaald', h.van, h.naar]; }));
    if (!rijen.length) return null;
    return { naam: 'vertalingen', kolommen: ['soort', 'brontekst', 'vertaling'], rijen: rijen };
  });
  function histBij(van, naar) {
    if (hist.length && hist[0].van === van) return;
    hist.unshift({ van: van, naar: naar });
    hist = hist.slice(0, 20);
    bewaarWerk();
    tekenLijsten();
  }
  $('#bewaarZin').addEventListener('click', function () {
    var tekst = $('#invoer').value.trim();
    if (!tekst || !laatste) { meld('Vertaal eerst een zin; dan kunt u hem bewaren.'); return; }
    if (!zelfdeSessie() || !werkKey) { meld('Uw toegang is veranderd. Open Vertaler opnieuw.'); return; }
    var vorige = vast.slice();
    vast.unshift({ van: tekst, naar: laatste });
    vast = vast.slice(0, 50);
    if (!bewaarWerk()) { vast = vorige; meld('Bewaren is niet gelukt. Uw tekst blijft hier open.'); return; }
    meld('Bewaard op dit toestel.');
    tekenLijsten();
  });
  function lijstHtml(items) {
    return items.map(function (h) {
      return '<button type="button" class="zin" data-zin="' + esc(h.van) + '"><span class="t">' +
        esc(h.van) + '<br><span class="ds-vertaler__bron">' + esc(h.naar) + '</span></span></button>';
    }).join('');
  }
  function tekenLijsten() {
    $('#bewaardKop').hidden = !vast.length;
    $('#bewaard').innerHTML = lijstHtml(vast.slice(0, 10));
    $('#histKop').hidden = !hist.length;
    $('#historie').innerHTML = lijstHtml(hist.slice(0, 10));
    Array.prototype.forEach.call(document.querySelectorAll('#bewaard [data-zin], #historie [data-zin]'), function (el) {
      el.addEventListener('click', function () {
        $('#invoer').value = el.dataset.zin;
        vertaal();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  if (!token) { meld('Log eerst in op de leden-app.'); return; }
  openWerk().then(function () { return api('/talen'); }).then(function (r) {
    vulTalen((r.body && r.body.talen) || [['nl', 'Nederlands'], ['en', 'English']]);
    tekenReis();
    tekenLijsten();
    werkGereed = true;
    if (hersteld && !werkGewijzigd) { $('#invoer').value = hersteld.text; $('#taalVan').value = hersteld.van; $('#taalNaar').value = hersteld.naar; if (hersteld.text) vertaal(); }
  }).catch(function () { meld('Uw toegang of bewaarde werk kon niet worden geladen. Probeer opnieuw.'); });
})();
