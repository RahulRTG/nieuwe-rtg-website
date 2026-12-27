/* DE CONCEPTEN VAN DE ZAAK: het tabblad in RTMAIL (routes: server/routes/rtmail-schrijf.js).

   WAAROM DIT ER IS. Keurt de manager op de marketingbalie een mail, een herinnering of
   een opvolging goed, dan staat die hier klaar en verstuurt een mens hem. Alleen was er
   geen scherm waarop dat kon: het stuk was goedgekeurd en nergens meer te zien, en bij
   tweehonderd concepten weigerde de balie elk volgend bericht.

   U VERSTUURT WAT ER STAAT. Het formulier wordt eerst bewaard en dan verstuurd, dus nooit
   een oudere tekst. Weggooien vraagt het een keer na, want het komt niet terug.

   TERUGGAAN GOOIT NIETS WEG. De knop naar de lijst is de gewone weg eruit, dus wat u
   wijzigde wordt dan eerst bewaard, en de lijst zegt dat. Lukt het niet, of schreef een
   ander scherm intussen in hetzelfde concept, dan blijft het open met de reden.
   De terugknop van de telefoon, verversen of een andere bladzijde gaan niet langs die knop:
   dan gaat uw tekst nog mee in een verzoek dat de bladzijde overleeft (`verlaat`).
   Deelt $, esc, api, tijd, langTijd, schakelBalk, bindBalk, laad en MAP met
   leverancier-rtmail.html; die pagina roept hier toon(), teller() en vanAdres() aan. */
(function () {
  'use strict';
  var niets = function () {}, verlaat = niets;
  var aantal = 0, WEG = 'Dat concept staat er niet meer: het is verstuurd of weggegooid.';
  /* Een weggevallen verbinding meldt de browser als TypeError, met een Engelse zin. */
  var reden = function (e) {
    return e instanceof TypeError ? 'Er kwam geen antwoord van RTG. Controleer uw verbinding en kijk of het toch gelukt is voordat u het opnieuw doet.' : e.message;
  };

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
    try { d = await haal(); } catch (e) { $('#main').innerHTML = schakelBalk() + '<div class="leeg">' + esc((zin ? zin + ' ' : '') + reden(e)) + '</div>'; bindBalk(); return; }
    var gekozen = id && d.concepten.find(function (c) { return c.id === id; });
    if (gekozen) { open(gekozen); return; }
    if (id) zin = WEG;
    else if (d.zojuistVerstuurd.length) zin = (zin ? zin + ' ' : '') + (d.zojuistVerstuurd.length === 1 ? 'Er is net een gepland bericht verstuurd; het staat' : 'Er zijn net ' + d.zojuistVerstuurd.length + ' geplande berichten verstuurd; ze staan') + ' bij Verzonden.';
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
      '<div class="fout" id="cFout" role="alert" hidden></div><div id="cUitweg" hidden><button class="knop rand" id="cLaat" type="button">Terug zonder te bewaren</button></div>' +
      '<div class="noot" id="cStand" role="status"></div>' +
      '<div id="cKnoppen"><button class="knop" id="cVerstuur" type="button">Versturen</button> <button class="knop rand" id="cBewaar" type="button">Bewaren</button> ' +
      '<button class="knop rand" id="cWeg" type="button">Weggooien</button></div>' +
      '<div id="cZeker" hidden><p class="noot">Dit concept weggooien? Het komt niet terug.</p><button class="knop" id="cJa" type="button">Ja, weggooien</button> ' +
      '<button class="knop rand" id="cNee" type="button">Houden</button></div></div>';
    var veld = function () { return { id: c.id, naar: $('#cNaar').value.trim(), onderwerp: $('#cOnd').value.trim(), tekst: $('#cTxt').value.trim() }; };
    var vraag = function (aan) { $('#cZeker').hidden = !aan; $('#cKnoppen').hidden = aan; $(aan ? '#cNee' : '#cWeg').focus(); };
    /* Wat er het laatst bewaard is: `bewaard` zoals het in de velden stond, `stand` zoals de server
       het heeft. Zo ziet dit scherm of u iets wijzigde, en de server met `was` of een ander dat
       deed: dan gaat uw tekst daar niet vanzelf overheen (server/kern/rtmail-schrijf.js). */
    var bewaard = JSON.stringify(veld()), stand = c;
    var bewaar = async function (meer, hoe) {
      var v = veld();
      stand = (await api('concept/bewaar', Object.assign({}, v, meer), hoe)).concept;
      bewaard = JSON.stringify(v);
    };
    /* Een gepland bericht blijft dan zoals het was: het zou half af weggaan op zijn moment. */
    verlaat = function () {
      if (!stand.plan && JSON.stringify(veld()) !== bewaard) bewaar({ was: stand }, { keepalive: true }).catch(niets);
    };
    /* Een handeling tegelijk: twee keer drukken verstuurt niet twee keer, en haalt de lijst niet
       twee keer op. De velden liggen dan ook stil, want wat u nog zou typen, ging niet meer mee.
       Geeft terug of het lukte. */
    var doe = async function (werk) {
      var vast = $('#main').querySelectorAll('#terug, .kaart button, .kaart .veld'), fout = $('#cFout'), gelukt = true;
      fout.hidden = true; $('#cUitweg').hidden = true; $('#cStand').textContent = '';
      vast.forEach(function (k) { k.disabled = true; });
      try { await werk(); } catch (e) { fout.textContent = reden(e); fout.hidden = false; gelukt = false; }
      vast.forEach(function (k) { k.disabled = false; });
      return gelukt;
    };
    /* Zonder bewaren terug is een eigen knop, die er pas staat als bewaren niet lukte: een
       dubbele klik op de gewone knop gooit dus niets weg. */
    $('#terug').addEventListener('click', async function () {
      if (JSON.stringify(veld()) === bewaard) { doe(toon); return; }
      if (await doe(async function () {
        /* Alleen het nummer sturen wijzigt geen letter en geeft terug wat er nu staat. */
        var nu = (await api('concept/bewaar', { id: c.id })).concept;
        /* De lijst openen verstuurt wat gepland en aan de beurt is (server/routes/rtmail-schrijf.js).
           Een tekst waar u nog aan werkt gaat niet mee: dan gaat het moment eraf. */
        var beurt = nu.plan && Date.parse(nu.plan) < Date.parse(nu.gewijzigd) + 60000;
        await bewaar(Object.assign({ was: stand }, beurt ? { plan: null } : {}));
        await toon(null, 'Uw wijziging is bewaard.' + (stand.tekst ? '' : ' Het bericht is leeg.') + (!nu.plan ? '' : beurt
          ? ' Het bericht stond gepland op ' + langTijd(nu.plan) + ' en is niet verstuurd, want u was er nog mee bezig. Verstuur het zelf als het klaar is.'
          : ' Dit bericht gaat op ' + langTijd(nu.plan) + ' zo weg.'));
      })) return;
      $('#cUitweg').hidden = false; $('#terug').focus();
    });
    $('#cLaat').addEventListener('click', function () { verlaat = niets; doe(toon); });
    $('#cBewaar').addEventListener('click', function () { doe(async function () { await bewaar(); $('#cStand').textContent = 'Bewaard.'; }); });
    $('#cVerstuur').addEventListener('click', function () {
      doe(async function () {
        var v = veld();
        if (!v.naar || !v.tekst) throw new Error('Vul een ontvanger en een bericht in.');
        await bewaar();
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
  window.addEventListener('pagehide', function () { if ($('#cTxt')) verlaat(); });
  window.RTGConcepten = { naam: naam, teller: teller, toon: toon, vanAdres: vanAdres };
})();
