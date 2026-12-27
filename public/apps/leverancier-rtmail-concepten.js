/* DE CONCEPTEN VAN DE ZAAK: het tabblad in RTMAIL (routes: server/routes/rtmail-schrijf.js).

   WAAROM DIT ER IS. Keurt de manager op de marketingbalie een mail, een herinnering of
   een opvolging goed, dan staat die hier klaar en verstuurt een mens hem. Alleen was er
   geen scherm waarop dat kon: het stuk was goedgekeurd en nergens meer te zien, en bij
   tweehonderd concepten weigerde de balie elk volgend bericht.

   U VERSTUURT WAT ER STAAT. Het formulier wordt eerst bewaard en dan verstuurd, dus nooit
   een oudere tekst. Weggooien vraagt het een keer na, want het komt niet terug.
   Deelt $, esc, api, tijd, langTijd, schakelBalk, bindBalk, laad en MAP met
   leverancier-rtmail.html; die pagina roept hier toon(), teller() en vanAdres() aan. */
(function () {
  'use strict';
  var aantal = 0, WEG = 'Dat concept staat er niet meer: het is verstuurd of weggegooid.';

  async function haal() {
    var d = await api('concepten');
    aantal = d.concepten.length;
    var tab = $('#tabCon');
    if (tab) tab.textContent = naam();
    return d;
  }
  function naam() { return 'Concepten' + (aantal ? ' (' + aantal + ')' : ''); }
  /* Het getal op het tabblad. Lukt het niet, dan staat er geen getal; het postvak zelf blijft heel. */
  function teller() { haal().catch(function () {}); }

  /* Van de balie: #concepten, of #concept-<nummer> voor precies dat ene stuk. Eenmalig: ververst
     de pagina, dan springt zij niet nog eens open. */
  function vanAdres() {
    var m = /^#concept(?:en|-([\w-]{1,40}))$/.exec(location.hash);
    if (!m) return null;
    history.replaceState(null, '', location.pathname);
    return { id: m[1] || null };
  }

  function rij(c, i) {
    return '<button class="rij" type="button" data-concept="' + i + '"><span class="ic">' + (c.naar ? esc(c.naar.slice(0, 4).toUpperCase()) : '?') + '</span>' +
      '<span class="b"><span class="nm">' + esc(c.onderwerp || '(geen onderwerp)') + '</span><span class="lt">' +
      (c.naar ? 'Aan ' + esc(c.naar) : 'Nog geen ontvanger') + (c.plan ? ' · gepland op ' + esc(langTijd(c.plan)) : '') + ' · ' + esc(c.tekst.slice(0, 90)) +
      '</span></span><span class="tijd">' + esc(tijd(c.gewijzigd)) + '</span></button>';
  }

  /* `id`: open meteen dit concept. `zin`: wat er net gebeurde. */
  async function toon(id, zin) {
    var d;
    $('#tel').hidden = true;
    try { d = await haal(); } catch (e) { $('#main').innerHTML = schakelBalk() + '<div class="leeg">' + esc(e.message) + '</div>'; bindBalk(); return; }
    var gekozen = id && d.concepten.find(function (c) { return c.id === id; });
    if (gekozen) { open(gekozen); return; }
    if (id) zin = WEG;
    else if (d.zojuistVerstuurd.length) zin = (d.zojuistVerstuurd.length === 1 ? 'Er is net een gepland bericht verstuurd; het staat' : 'Er zijn net ' + d.zojuistVerstuurd.length + ' geplande berichten verstuurd; ze staan') + ' bij Verzonden.';
    $('#main').innerHTML = schakelBalk() + (zin ? '<div class="noot" role="status">' + esc(zin) + '</div>' : '') +
      (d.concepten.length ? d.concepten.map(rij).join('') + '<div class="noot">Een concept is nog niet verstuurd. Dat doet u hier.</div>'
        : '<div class="leeg">Er staat niets klaar.<br>Een mail die u op de marketingbalie goedkeurt, wacht hier tot u hem verstuurt.</div>');
    bindBalk();
    $('#main').querySelectorAll('[data-concept]').forEach(function (b) { b.addEventListener('click', function () { open(d.concepten[+b.dataset.concept]); }); });
  }

  function open(c) {
    $('#main').innerHTML = '<button class="terug" id="terug" type="button">← alle concepten</button><div class="kaart"><h2>Concept</h2>' +
      '<div class="meta">Nog niet verstuurd · bewaard op ' + esc(langTijd(c.gewijzigd)) + (c.plan ? ' · gaat weg op ' + esc(langTijd(c.plan)) : '') + '</div>' +
      '<label class="lab" for="cNaar">Aan (code of codenaam)</label><input class="veld" id="cNaar" maxlength="80" value="' + esc(c.naar.replace('@rtmail', '')) + '" placeholder="bijv. groot">' +
      '<label class="lab" for="cOnd">Onderwerp</label><input class="veld" id="cOnd" maxlength="160" value="' + esc(c.onderwerp) + '">' +
      '<label class="lab" for="cTxt">Bericht</label><textarea class="veld" id="cTxt" maxlength="8000">' + esc(c.tekst) + '</textarea>' +
      '<div class="fout" id="cFout" role="alert" hidden></div><div class="noot" id="cStand" role="status"></div>' +
      '<div id="cKnoppen"><button class="knop" id="cVerstuur" type="button">Versturen</button> <button class="knop rand" id="cBewaar" type="button">Bewaren</button> ' +
      '<button class="knop rand" id="cWeg" type="button">Weggooien</button></div>' +
      '<div id="cZeker" hidden><p class="noot">Dit concept weggooien? Het komt niet terug.</p><button class="knop" id="cJa" type="button">Ja, weggooien</button> ' +
      '<button class="knop rand" id="cNee" type="button">Houden</button></div></div>';
    var veld = function () { return { id: c.id, naar: $('#cNaar').value.trim(), onderwerp: $('#cOnd').value.trim(), tekst: $('#cTxt').value.trim() }; };
    var vraag = function (aan) { $('#cZeker').hidden = !aan; $('#cKnoppen').hidden = aan; $(aan ? '#cNee' : '#cWeg').focus(); };
    /* Een handeling tegelijk: twee keer drukken verstuurt niet twee keer. */
    var doe = async function (werk) {
      var knoppen = $('#main').querySelectorAll('.kaart button'), fout = $('#cFout');
      fout.hidden = true; $('#cStand').textContent = '';
      knoppen.forEach(function (b) { b.disabled = true; });
      try { await werk(); } catch (e) { fout.textContent = e.message; fout.hidden = false; }
      knoppen.forEach(function (b) { b.disabled = false; });
    };
    $('#terug').addEventListener('click', function () { toon(); });
    $('#cBewaar').addEventListener('click', function () { doe(async function () { await api('concept/bewaar', veld()); $('#cStand').textContent = 'Bewaard.'; }); });
    $('#cVerstuur').addEventListener('click', function () {
      doe(async function () {
        var v = veld();
        if (!v.naar || !v.tekst) throw new Error('Vul een ontvanger en een bericht in.');
        await api('concept/bewaar', v);
        await api('concept/verstuur', { id: c.id });
        MAP = 'verzonden';
        await laad();
      });
    });
    $('#cWeg').addEventListener('click', function () { vraag(true); });
    $('#cNee').addEventListener('click', function () { vraag(false); });
    $('#cJa').addEventListener('click', function () { doe(async function () { await api('concept/weg', { id: c.id }); await toon(null, 'Het concept is weggegooid.'); }); });
  }

  /* Stond het postvak al open, dan verandert alleen het adres en laadt de pagina niet opnieuw. */
  window.addEventListener('hashchange', function () { if (/^#concept/.test(location.hash)) laad(); });
  window.RTGConcepten = { naam: naam, teller: teller, toon: toon, vanAdres: vanAdres };
})();
