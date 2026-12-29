/* School: geluid of video opnemen, voor de leerling bij zijn werk
   (foundation/school-bijlage.js) en voor de leraar bij de feedback
   (schoolpartner/gesproken.js).

   Wie opneemt luistert of kijkt eerst terug; pas met "Zet klaar" gaat de opname
   van het toestel af. De camera kijkt bij de leerling standaard naar het werk
   en niet naar het kind. Camera en microfoon gaan uit zodra er niet meer wordt opgenomen. */
(function () {
  'use strict';
  var MAX_BYTES = 3.9 * 1024 * 1024, DUUR = { geluid: 300, video: 60 };
  var VORM = {
    geluid: ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'],
    video: ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
  };
  var bezig = null; // hooguit een opname tegelijk

  function kan() { return !!(window.MediaRecorder && window.RTGMedia); }
  function klok(s) { return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function knop(tekst, doe) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'knop mini'; b.textContent = tekst; b.addEventListener('click', doe);
    return b;
  }

  /* klaar(dataUrl, over) geeft een belofte; meld(tekst) zet een regel bij het werk.
     leraar: de camera begint aan de voorkant, en de tekst zegt u. */
  function start(soort, plek, klaar, meld, leraar) {
    if (bezig) bezig.stop();
    var stroom = null, rec = null, wekker = null, waak = null, achter = !leraar, dood = false, mij;
    function uit() {
      clearInterval(wekker);
      if (stroom) stroom.getTracks().forEach(function (t) { t.stop(); });
      stroom = null;
    }
    function sluit() {
      dood = true; clearInterval(waak);
      if (rec && rec.state !== 'inactive') rec.stop();
      uit(); plek.textContent = '';
      if (bezig === mij) bezig = null;
    }
    mij = bezig = { stop: sluit };
    // verdwijnt dit vak van het scherm, dan gaan camera en microfoon uit
    waak = setInterval(function () { if (!plek.isConnected) sluit(); }, 1000);

    function vraag() {
      return soort === 'geluid' ? window.RTGMedia.microfoon()
        : window.RTGMedia.camera({ audio: true, achter: achter, voor: !achter, video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 20, max: 24 } } });
    }
    function open() {
      plek.textContent = '';
      return vraag().then(function (s) {
        if (dood || !plek.isConnected) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        uit(); stroom = s; klaarzetten();
      }, function () { sluit(); meld('Zonder toestemming voor de ' + (soort === 'video' ? 'camera en microfoon' : 'microfoon') + (leraar ? ' kunt u' : ' kun je') + ' niet opnemen.'); });
    }
    function klaarzetten() {
      plek.textContent = '';
      if (soort === 'video') {
        var v = document.createElement('video');
        v.className = 'ds-schoolopname'; v.muted = true; v.playsInline = true; v.autoplay = true; v.srcObject = stroom;
        v.setAttribute('aria-label', 'Dit ziet de camera'); plek.appendChild(v);
      }
      var rij = document.createElement('div'); rij.className = 'rij'; plek.appendChild(rij);
      rij.appendChild(knop('Start de opname', neemOp));
      if (soort === 'video') rij.appendChild(knop('Draai de camera', function () { achter = !achter; uit(); open(); }));
      rij.appendChild(knop('Toch niet', sluit));
      rij.firstChild.focus();
    }
    function neemOp() {
      var vorm = VORM[soort].filter(function (m) { return MediaRecorder.isTypeSupported(m); })[0], delen = [], maat = 0, tel = 0;
      try { rec = new MediaRecorder(stroom, { mimeType: vorm, audioBitsPerSecond: 32000, videoBitsPerSecond: 380000 }); }
      catch (e) { sluit(); return meld('Opnemen lukt niet op dit toestel.'); }
      var r = rec;
      r.ondataavailable = function (e) {
        if (e.data.size) { delen.push(e.data); maat += e.data.size; }
        if (maat > MAX_BYTES - 200000 && r.state === 'recording') r.stop();
      };
      r.onstop = function () { uit(); if (!dood) terug(new Blob(delen, { type: r.mimeType.split(';')[0] })); };
      r.onerror = function () { sluit(); meld('De opname is afgebroken. Probeer het opnieuw.'); };
      var rij = plek.lastChild; rij.textContent = '';
      var stop = knop('Stop de opname', function () { if (r.state === 'recording') r.stop(); }), tijd = document.createElement('span');
      tijd.className = 'mini'; rij.appendChild(stop); rij.appendChild(tijd); stop.focus();
      var toon = function () { tijd.textContent = 'Neemt op: ' + klok(tel) + ' van ' + klok(DUUR[soort]); };
      toon(); r.start(1000);
      wekker = setInterval(function () {
        tel++; toon();
        if (tel >= DUUR[soort] && r.state === 'recording') r.stop();
      }, 1000);
    }
    function terug(blob) {
      plek.textContent = '';
      if (blob.size < 200) { sluit(); return meld('Er is niets opgenomen. Probeer het opnieuw.'); }
      if (blob.size > MAX_BYTES) { sluit(); return meld('Deze opname is te groot. Maak hem korter.'); }
      window.toonSchoolopname(soort, blob, plek);
      var label = document.createElement('label'), over = document.createElement('textarea');
      label.className = 'mini ds-schoolveld'; label.textContent = 'Schrijf kort op wat er te horen' + (soort === 'video' ? ' en te zien' : '') + ' is, voor wie het niet kan horen of zien';
      over.className = 'ds-schoolschrijf veld'; over.rows = 2; over.maxLength = 300; label.appendChild(over); plek.appendChild(label);
      var rij = document.createElement('div'); rij.className = 'rij'; plek.appendChild(rij);
      var zet = knop('Zet klaar', function () {
        if (over.value.trim().length < 5) { over.focus(); return meld('Schrijf er eerst kort bij wat er te horen of te zien is.'); }
        zet.disabled = true; meld('Bezig met toevoegen.');
        var f = new FileReader();
        f.onerror = function () { zet.disabled = false; meld('De opname kon niet worden gelezen. Probeer het opnieuw.'); };
        f.onload = function () { klaar(String(f.result).replace(/^data:([^;,]+)[^,]*,/, 'data:$1;base64,'), over.value.trim()).catch(function (e) { zet.disabled = false; meld(e.message); }); };
        f.readAsDataURL(blob);
      });
      rij.appendChild(zet); rij.appendChild(knop('Neem opnieuw op', open)); rij.appendChild(knop('Toch niet', sluit)); over.focus();
    }
    open();
  }
  window.addEventListener('pagehide', function () { if (bezig) bezig.stop(); });
  window.SchoolOpname = { kan: kan, start: start };
})();
