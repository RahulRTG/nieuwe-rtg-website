/* RTG Bestanden, het paneel: een bestand openen met voorvertoning (beeld en
   tekst meteen zichtbaar), hernoemen en verplaatsen, ster, delen op
   codenaam, downloaden, versies bekijken en terugzetten, en de prullenbak-
   knoppen. Praat via window.RTGBestanden (app.js). */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var B = function () { return window.RTGBestanden; };
  var open = null, trigger = null, titel = document.title, hervatten = false, beurt = 0;
  function actueel(g) { return !!open && beurt === g; }
  function bron(file) {
    var url = new URL(location.href);
    if (file) url.searchParams.set('bestand', file.id);
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    document.title = file ? file.naam : titel;
  }
  function hervat(id) {
    if (!/^b[a-f0-9]{12}$/.test(id || '') || open || hervatten) return Promise.resolve(false);
    hervatten = true; var g = beurt;
    return B().laad().then(function (ok) {
      if (!ok || open || beurt !== g) return false;
      var file = vind(id);
      if (!file || file.weg || file.verwijderd) {
        B().meld(window.RTGDailyCopy.value('fileUnavailable')); return false;
      }
      toon(id); return true;
    }).finally(function () { hervatten = false; });
  }

  function vind(id) {
    var s = B().stand();
    return (s.items || []).concat(s.gedeeld || []).find(function (x) { return x.id === id; }) || null;
  }
  function toon(id) {
    // A missing lookup must not clear a still-open preview during a reload.
    var gevonden = vind(id);
    if (!gevonden) return;
    trigger = document.activeElement;
    beurt++; open = gevonden; bron(open);
    $('#bkNaam').value = open.naam;
    $('#bkCode').value = '';
    $('#bkNaam').readOnly = !open.vanMij;
    $('#bkMeta').textContent = (open.mime || '') + ' · ' + B().maat(open.bytes) +
      (open.gewijzigd ? ' · gewijzigd ' + open.gewijzigd.slice(0, 10) : '') + (open.vanMij ? '' : ' · met u gedeeld');
    var s = B().stand();
    $('#bkMap').innerHTML = '<option value="">Kluis (geen map)</option>' + (s.mappen || []).map(function (m) {
      return '<option value="' + m.id + '"' + (open.map === m.id ? ' selected' : '') + '>' + esc(m.naam) + '</option>';
    }).join('');
    $('#bkMap').parentNode.style.display = '';
    ['bkDeelWrap'].forEach(function (i) { $('#' + i).classList.toggle('h-weg', !open.vanMij); });
    $('#bkMap').classList.toggle('h-weg', !open.vanMij);
    $('#bkGedeeld').textContent = (open.gedeeldMet || []).length ? 'Gedeeld met: ' + open.gedeeldMet.join(', ') : '';
    window.RTGDailyFields.set($('#bkSter'), open.ster ? 'unstar' : 'star');
    $('#bkSter').classList.toggle('h-weg', !open.vanMij);
    $('#bkBewaar').classList.toggle('h-weg', !open.vanMij);
    $('#bkWeg').textContent = !open.vanMij ? 'Haal mij eraf' : (open.weg ? 'Voorgoed weg' : 'Verwijder');
    $('#bkHerstel').hidden = !open.weg;
    $('#bkKijk').hidden = true; $('#bkKijk').innerHTML = '';
    $('#bkVersieWrap').hidden = true;
    // This document surface stays connected to the standard Edge Bar.
    document.querySelector('main').inert = true;
    $('#bkScrim').classList.add('open');
    $('#bkNaam').focus();
    kijk();
    versies();
  }
  /* ---- de voorvertoning: beeld en tekst meteen, de rest netjes benoemd ---- */
  function kijk() {
    var mime = String(open.mime || '');
    if (!/^image\/|^text\/|json$/.test(mime) || open.bytes > 2 * 1024 * 1024) return;
    var id = open.id, g = beurt;
    B().api('haal', { id: id }).then(function (r) {
      if (!actueel(g) || r.body.error) return;
      var k = $('#bkKijk'); k.hidden = false;
      if (/^image\//.test(mime)) {
        var img = new Image(); img.alt = open.naam; img.src = r.body.dataUrl; k.appendChild(img);
      } else {
        var pre = document.createElement('pre');
        try { pre.textContent = atob(r.body.dataUrl.split(',')[1]).slice(0, 4000); } catch (e) { pre.textContent = ''; }
        k.appendChild(pre);
      }
    });
  }
  function versies() {
    var id = open.id, g = beurt;
    B().api('versies', { id: id }).then(function (r) {
      if (!actueel(g) || r.body.error || !(r.body.versies || []).length) return;
      $('#bkVersieWrap').hidden = false;
      $('#bkVersies').innerHTML = r.body.versies.map(function (v) {
        return '<div class="versierij ds-dag-versierij"><span class="ds-dag-rek">' + esc(String(v.op || '').slice(0, 16).replace('T', ' ')) +
          ' · ' + B().maat(v.bytes) + (v.door ? ' · door ' + esc(v.door) : '') + '</span>' +
          '<button class="knop ds-knop" data-vh="' + v.n + '" type="button">Bekijk</button>' +
          '<button class="knop ds-knop" data-vt="' + v.n + '" type="button">Zet terug</button></div>';
      }).join('');
      Array.prototype.forEach.call($('#bkVersies').querySelectorAll('[data-vh]'), function (el) {
        el.addEventListener('click', function () { if (actueel(g)) haal(+el.dataset.vh); });
      });
      Array.prototype.forEach.call($('#bkVersies').querySelectorAll('[data-vt]'), function (el) {
        el.addEventListener('click', function () {
          if (!actueel(g)) return;
          B().api('versieterug', { id: id, n: +el.dataset.vt }).then(function (r2) {
            if (!actueel(g)) return;
            if (r2.body.error) return B().meld(r2.body.error);
            B().meld('Teruggezet; de huidige versie is zelf een versie geworden.');
            dicht(); B().laad();
          });
        });
      });
    });
  }
  /* ---- downloaden: als blob, met de eigen naam ---- */
  function haal(n) {
    if (!open) return;
    var g = beurt;
    B().api('haal', n == null ? { id: open.id } : { id: open.id, versie: n }).then(function (r) {
      if (!actueel(g)) return;
      if (r.body.error) return B().meld(r.body.error);
      var deel = r.body.dataUrl.split(',');
      var bytes = atob(deel[1]), arr = new Uint8Array(bytes.length);
      for (var i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: r.body.mime || 'application/octet-stream' }));
      var a = document.createElement('a');
      a.href = url; a.download = r.body.naam || 'bestand';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    });
  }

