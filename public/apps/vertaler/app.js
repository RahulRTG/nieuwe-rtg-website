/* RTG Vertaler: typen, spreken, vaste taalhulp en lokale geschiedenis. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var browserSpraakMag = function () {
    return !!(window.RTGAIBeleid && window.RTGAIBeleid.browserSpraakherkenning === true);
  };
  var browserSpraaksyntheseMag = function () {
    return !!(window.RTGAIBeleid && window.RTGAIBeleid.browserSpraaksynthese === true);
  };
  var esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var token = null, toegangVervallen = false;
  try { token = localStorage.getItem('rtg_member_token'); } catch (e) {}
  var transport = new AbortController();
  function zelfdeSessie() { try { return !toegangVervallen && !!token && localStorage.getItem('rtg_member_token') === token; } catch (e) { return false; } }
  var api = function (pad, body, signal) {
    if (!zelfdeSessie()) return Promise.reject(new Error('session-changed'));
    return fetch('/api/vertaal' + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body || {}), signal: signal || transport.signal
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) { if (r.status === 401 || r.status === 403) { toegangVervallen = true; sluitSessie(); } if (!zelfdeSessie()) throw new Error('session-changed'); return { status: r.status, body: b }; });
    });
  };
  var meldT; var meld = function (t) {
    var m = $('#melding'); m.textContent = t; m.classList.add('zie');
    clearTimeout(meldT); meldT = setTimeout(function () { m.classList.remove('zie'); }, 3200);
  };

  var laatste = '';
  function vulTalen(talen) {
    var opts = talen.map(function (t) { return '<option value="' + t[0] + '">' + esc(t[1]) + '</option>'; }).join('');
    $('#taalVan').innerHTML = opts;
    $('#taalNaar').innerHTML = opts;
    $('#taalVan').value = 'nl';
    $('#taalNaar').value = 'en';
  }

  var wacht = null, generatie = 0, vertaalTransport = null;
  function wisResultaat() {
    generatie++;
    if (vertaalTransport) vertaalTransport.abort();
    vertaalTransport = null;
    laatste = '';
    ['bewaarZin', 'kopieer', 'zegOp'].forEach(function (id) { $('#' + id).disabled = true; });
  }
  wisResultaat();
  function vertaal() {
    werkGewijzigd = true;
    clearTimeout(wacht);
    wisResultaat();
    bewaarWerk();
    var verzoek = generatie;
    var tekst = $('#invoer').value.trim();
    if (!tekst) {
      $('#uitPaneel').innerHTML = '<span class="leeg">De vertaling verschijnt hier terwijl u typt.</span>';
      laatste = '';
      return;
    }
    $('#uitPaneel').textContent = 'De vertaling wordt opgehaald…';
    vertaalTransport = new AbortController();
    api('', { tekst: tekst, naar: $('#taalNaar').value, van: $('#taalVan').value }, vertaalTransport.signal).then(function (r) {
      if (verzoek !== generatie) return;
      if (r.status !== 200 || r.body.error || typeof r.body.tekst !== 'string') {
        $('#uitPaneel').textContent = 'De vertaling kon niet worden opgehaald. Pas de tekst aan om opnieuw te proberen.';
        return meld(r.body.error || 'Vertalen is nu niet beschikbaar.');
      }
      laatste = r.body.tekst;
      ['bewaarZin', 'kopieer', 'zegOp'].forEach(function (id) { $('#' + id).disabled = false; });
      $('#uitPaneel').textContent = r.body.tekst;
      var herkomst = window.RTGVertaalHerkomst(r.body);
      if (herkomst) {
        $('#uitPaneel').textContent += '\n';
        var h = document.createElement('span');
        h.className = 'leeg'; h.textContent = herkomst;
        $('#uitPaneel').appendChild(h);
      }
      if (!r.body.vertaald && $('#taalNaar').value !== $('#taalVan').value) {
        $('#uitPaneel').textContent += '\n';
        var n = document.createElement('span');
        n.className = 'leeg';
        n.textContent = r.body.handmatig === true
          ? '(de vrije tekst is niet vertaald; gebruik de handmatige route hierboven)'
          : '(deze taal lukt nu even niet volledig; de vaste taalhulp toont alleen wat zij zeker weet)';
        $('#uitPaneel').appendChild(n);
      }
      histBij(tekst, r.body.tekst);
    }).catch(function () {
      if (verzoek !== generatie) return;
      $('#uitPaneel').textContent = 'De verbinding is onderbroken. Pas de tekst aan om opnieuw te proberen.';
    });
  }
  $('#invoer').addEventListener('input', function () {
    werkGewijzigd = true;
    clearTimeout(wacht);
    wisResultaat();
    bewaarWerk();
    $('#uitPaneel').textContent = 'De vertaling wordt bijgewerkt…';
    wacht = setTimeout(vertaal, 500);
  });
  ['taalVan', 'taalNaar'].forEach(function (id) { $('#' + id).addEventListener('change', vertaal); });
  $('#wissel').addEventListener('click', function () {
    var a = $('#taalVan').value;
    $('#taalVan').value = $('#taalNaar').value;
    $('#taalNaar').value = a;
    if (laatste) { $('#invoer').value = laatste; }
    vertaal();
  });

  var spraak = null, SR = browserSpraakMag() && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!SR) { $('#spreek').hidden = true; $('#spreek').style.display = 'none'; }
  if (!browserSpraaksyntheseMag()) { $('#zegOp').hidden = true; $('#zegOp').style.display = 'none'; }
  $('#spreek').addEventListener('click', function () {
    if (!SR || !zelfdeSessie()) return;
    try {
      if (spraak) spraak.abort();
      var r = spraak = new SR();
      r.lang = $('#taalVan').value;
      r.onresult = function (e) {
        if (!zelfdeSessie() || spraak !== r) return;
        $('#invoer').value = e.results[0][0].transcript;
        vertaal();
      };
      // shared/media.js noemt de oorzaak (onveilig adres, kader, weigering)
      r.onend = function () { if (spraak === r) spraak = null; };
      r.onerror = function (e) {
        if (!zelfdeSessie() || spraak !== r) return;
        var m = window.RTGMedia.spraak(e && e.error);
        meld(m ? m.kort + '. ' + m.uitleg : 'Spreken lukte niet; typ het gerust.');
      };
      r.start();
      meld('Spreek maar.');
    } catch (e) { spraak = null; meld('Spreken kan niet op dit toestel.'); }
  });
  $('#zegOp').addEventListener('click', function () {
    if (!browserSpraaksyntheseMag()) { meld('Voorlezen staat uit in de AI-vrije werkmodus.'); return; }
    if (!laatste) { meld('Vertaal eerst iets; dan leest dit het voor.'); return; }
    if (!window.speechSynthesis) { meld('Voorlezen kan niet op dit toestel.'); return; }
    var u = new SpeechSynthesisUtterance(laatste);
    u.lang = $('#taalNaar').value;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });
  $('#kopieer').addEventListener('click', function () {
    if (!laatste) { meld('Er is nog geen vertaling om te kopieren.'); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(laatste) : Promise.reject())
      .then(function () { meld('Gekopieerd.'); })
      .catch(function () { meld('Kopieren lukte niet; selecteer de tekst gerust zelf.'); });
  });

  var REIS = {
    'Begroeten': ['Goedemorgen.', 'Dank u wel.', 'Neemt u mij niet kwalijk.', 'Tot ziens.'],
    'Restaurant': ['Een tafel voor twee, alstublieft.', 'De kaart, alstublieft.', 'Ik heb een allergie.', 'De rekening, alstublieft.'],
    'Onderweg': ['Waar is het station?', 'Naar dit adres, alstublieft.', 'Hoe lang duurt het?', 'Mag ik hier pinnen?'],
    'Hulp': ['Kunt u mij helpen?', 'Ik ben de weg kwijt.', 'Ik heb een dokter nodig.', 'Bel alstublieft de politie.']
  };
  var reisTab = 'Begroeten';
  function tekenReis() {
    $('#reisTabs').innerHTML = Object.keys(REIS).map(function (k) {
      return '<button class="knop' + (k === reisTab ? ' aan' : '') + '" data-reistab="' + k + '" type="button">' + k + '</button>';
    }).join('');
    $('#reisZinnen').innerHTML = REIS[reisTab].map(function (z) {
      return '<button type="button" class="zin" data-zin="' + esc(z) + '"><span class="t">' + esc(z) + '</span><span class="v">vertaal &#8594;</span></button>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-reistab]'), function (el) {
      el.addEventListener('click', function () { reisTab = el.dataset.reistab; tekenReis(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-zin]'), function (el) {
      el.addEventListener('click', function () {
        $('#taalVan').value = 'nl';
        $('#invoer').value = el.dataset.zin;
        vertaal();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  // De Vertaler bezit de inhoud; Edge krijgt uitsluitend een checkpoint-ID.
  // Oude, ongebonden toestelgeschiedenis wordt niet aan een account toegewezen.
  var werkGewijzigd = false, werkGereed = false;
  function bewaarWerk() {
    werkVeilig = false;
    if (!werkGereed || !werkKey || !zelfdeSessie()) return false;
    try {
      var value = JSON.stringify({ version: 1, hist: hist, vast: vast,
        draft: { text: $('#invoer').value, van: $('#taalVan').value, naar: $('#taalNaar').value } });
      if (value.length > 262144) return false;
      // Een tweede venster mag nieuwere invoer niet met een oud concept vervangen.
      var huidig = localStorage.getItem(werkKey);
      if (werkOnzeker !== null) {
        if (huidig === werkOnzeker) { werkVersie = huidig; werkOnzeker = null; }
        else if (huidig === werkVersie) werkOnzeker = null;
        else return false;
      }
      if (huidig !== werkVersie) return false;
      if (value === werkVersie) { werkVeilig = true; return true; }
      werkOnzeker = value;
      localStorage.setItem(werkKey, value);
      werkVeilig = localStorage.getItem(werkKey) === value;
      if (werkVeilig) { werkVersie = value; werkOnzeker = null; }
    } catch (e) { werkVeilig = false; }
    return werkVeilig;
  }
  function openWerk() {
    return fetch('/api/auth/me', { method: 'POST', signal: transport.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: '{}' })
      .then(function (r) { if (!r.ok) throw new Error('access-denied'); return r.json(); })
      .then(function (j) {
        if (!zelfdeSessie()) throw new Error('owner-missing');
        // Een gast mag de bestaande vertaalfunctie gebruiken, maar bezit geen
        // aantoonbaar account voor het openen of bewaren van toestelgegevens.
        if (!j.user || j.user.account !== true || !Number.isSafeInteger(j.user.id)) return;
        werkKey = 'rtg_vertaal_eigen_v1:' + j.user.id;
        var raw = localStorage.getItem(werkKey);
        werkVersie = raw;
        if (!raw) return;
        if (raw.length > 262144) throw new Error('invalid-work');
        var saved = JSON.parse(raw);
        function rows(value, max) {
          if (!Array.isArray(value) || value.length > max || value.some(function (r) {
            return !r || typeof r.van !== 'string' || typeof r.naar !== 'string';
          })) throw new Error('invalid-work');
          return value;
        }
        if (saved.version !== 1 || !saved.draft || ['text','van','naar'].some(function (k) { return typeof saved.draft[k] !== 'string'; })) throw new Error('invalid-work');
        hist = rows(saved.hist, 20); vast = rows(saved.vast, 50); hersteld = saved.draft;
      });
  }
  function sluitSessie() {
    if (zelfdeSessie()) return;
    transport.abort(); clearTimeout(wacht); clearTimeout(meldT);
    if (spraak) spraak.abort();
    wisResultaat(); hist = []; vast = []; werkKey = null; hersteld = null; werkVeilig = false; werkOnzeker = null;
    $('#invoer').value = ''; $('#uitPaneel').textContent = ''; tekenLijsten();
    meld('Uw toegang is veranderd. Open Vertaler opnieuw.');
  }
  window.addEventListener('storage', sluitSessie);
  window.addEventListener('rtf-session-changed', sluitSessie);
  window.addEventListener('pagehide', function () {
    clearTimeout(wacht); wisResultaat();
    if (spraak) { var actief = spraak; spraak = null; actief.abort(); }
  });
  window.addEventListener('pageshow', function (e) { if (e.persisted && zelfdeSessie()) vertaal(); });
  window.addEventListener('beforeunload', function (e) {
    if (zelfdeSessie() && $('#invoer').value && !bewaarWerk()) { e.preventDefault(); e.returnValue = ''; }
  });
  window.RTGVertaler = { edgeCheckpoint: function () {
    if (spraak || !zelfdeSessie() || !bewaarWerk()) return { saved: false };
    return { saved: true, id: 'vertaler:werk:v1' };
  } };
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
