/* RTG Notities & Taken, het scherm: het bord (vastgepind eerst), de editor
   voor notities en lijsten, vinkjes die meteen doorgaan naar de server,
   delen op codenaam (samen bewerken) en de herinnering die een gekoppelde
   afspraak in RTG Agenda wordt. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var token = null;
  try { token = localStorage.getItem('rtg_member_token'); } catch (e) {}
  var verzoeken = 0, uitkomstOnbekend = false;
  function zelfdeSessie() {
    try { return !!token && localStorage.getItem('rtg_member_token') === token; } catch (e) { return false; }
  }
  var api = function (pad, body) {
    if (!zelfdeSessie()) return Promise.resolve({ status: 401, body: { error: 'Uw sessie is veranderd. Open Notities opnieuw.' } });
    if (uitkomstOnbekend && pad !== 'mijn') return Promise.resolve({ status: 409, body: { error: 'De vorige uitkomst is nog onbekend. Controleer uw bord en open Notities opnieuw voordat u verdergaat.' } });
    verzoeken++;
    return fetch('/api/notities/' + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().then(function (b) {
        if (!zelfdeSessie()) return { status: 401, body: { error: 'Uw sessie is veranderd. Open Notities opnieuw.' } };
        if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Error('invalid-response');
        if (r.ok && !b.error && (pad === 'mijn' ? !Array.isArray(b.eigen) || !Array.isArray(b.gedeeld) : pad === 'bewaar' ? !b.id : b.ok !== true)) throw new Error('invalid-response');
        if (pad !== 'mijn' && (r.status >= 500 || r.status === 408)) {
          uitkomstOnbekend = true; b.error = 'De uitkomst is nog onbekend. Controleer uw bord voordat u opnieuw handelt.';
        }
        return { status: r.status, body: b };
      });
    }).catch(function () {
      if (pad !== 'mijn') uitkomstOnbekend = true;
      return { status: 0, body: { error: pad === 'mijn' ? window.RTGDailyCopy.value('failed') : 'De uitkomst is nog onbekend. Controleer uw bord voordat u opnieuw handelt.' } };
    }).finally(function () { verzoeken--; });
  };
  var meldT; var meld = function (t) {
    var binnen = $('#ntScrim').open, m = $(binnen ? '#ntMelding' : '#melding');
    m.textContent = t;
    if (binnen) { clearTimeout(meldT); return; }
    m.classList.add('zie');
    clearTimeout(meldT); meldT = setTimeout(function () { m.classList.remove('zie'); }, 3200);
  };

  var stand = null, open = null, archief = false;

  function laad() {
    return api('mijn').then(function (r) {
      if (r.status !== 200) { window.RTGDaily.render('notities', 'error', { retry: laad }); return meld(r.body.error || window.RTGDailyCopy.value('failed')); }
      stand = r.body;
      teken();
    });
  }

  /* Meenemen: de app kent zijn eigen model, dus geeft hij dat door in plaats
     van de gedeelde laag naar het scherm te laten raden -- een notitie is
     een titel plus tekst of een lijst met vinkjes, en zo hoort hij ook in
     het bestand te staan. */
  if (window.RTGUitvoer) {
    RTGUitvoer.bron(function () {
      if (!stand) return null;
      var alle = (stand.eigen || []).concat(stand.gedeeld || []);
      return {
        naam: 'notities',
        kolommen: ['soort', 'titel', 'inhoud', 'gewijzigd', 'van mij', 'gedeeld met'],
        rijen: alle.map(function (n) {
          var inhoud = n.soort === 'lijst'
            ? (n.items || []).map(function (i) { return (i.af ? '[x] ' : '[ ] ') + (i.tekst || ''); }).join(' / ')
            : (n.tekst || '');
          return [n.soort || 'notitie', n.titel || '', inhoud,
            (n.gewijzigd || '').slice(0, 10), n.vanMij ? 'ja' : 'nee',
            (n.gedeeldMet || []).join(', ')];
        })
      };
    });
  }
  function kaart(n) {
    var lijf = n.soort === 'lijst'
      ? (n.items || []).slice(0, 6).map(function (x, i) {
          return '<label class="taak' + (x.af ? ' af' : '') + ' ds-dag-taak">' +
            '<input type="checkbox" data-vink="' + n.id + ':' + i + '"' + (x.af ? ' checked' : '') +
            ' aria-label="' + esc(x.t) + '"> <span data-user-content>' + esc(x.t) + '</span></label>';
        }).join('') + ((n.items || []).length > 6 ? '<span class="meta ds-dag-meta">nog ' + (n.items.length - 6) + ' punten</span>' : '')
      : '<p data-user-content>' + esc(n.tekst || '') + '</p>';
    var meta = n.gewijzigd ? ['<span translate="no">' + esc(window.RTGDailyCopy.date(n.gewijzigd)) + '</span>'] : [];
    if (n.vast) meta.push('<span class="goud ds-dag-goud">vastgepind</span>');
    if (n.herinnerOp) meta.push('<span class="goud ds-dag-goud">herinnering ' + esc(n.herinnerOp) + (n.herinnerTijd ? ' ' + n.herinnerTijd : '') + '</span>');
    if (n.door) meta.push('van ' + esc(n.door));
    if ((n.gedeeldMet || []).length) meta.push('gedeeld met ' + n.gedeeldMet.length);
    if (n.archief) meta.push('archief');
    return '<div class="nkaart' + (n.vast ? ' vast' : '') + ' ds-dag-nkaart ds-focusvlak" data-open="' + n.id + '" role="button" tabindex="0">' +
      '<h3 data-user-content>' + esc(n.titel || '(zonder titel)') + '</h3>' + lijf +
      (meta.length ? '<span class="meta ds-dag-meta">' + meta.join(' · ') + '</span>' : '') + '</div>';
  }
  function teken() {
    if (!stand) return;
    var q = $('#zoek').value.trim().toLowerCase();
    var zeef = function (n) {
      if (!!n.archief !== archief) return false;
      if (!q) return true;
      return (n.titel + ' ' + (n.tekst || '') + ' ' + (n.items || []).map(function (x) { return x.t; }).join(' '))
        .toLowerCase().indexOf(q) >= 0;
    };
    var eigen = (stand.eigen || []).filter(zeef);
    var first = !archief && !q && !(stand.eigen || []).length && !(stand.gedeeld || []).length;
    window.RTGDaily.render('notities', first ? 'empty' : 'ready', { retry: laad });
    $('#bord').innerHTML = eigen.map(kaart).join('') ||
      '<p class="stil ds-dag-stil">' + (q ? window.RTGDailyCopy.text('noResults') : archief ? 'Het archief is leeg.' : window.RTGDailyCopy.text('emptyNotes')) + '</p>';
    var gedeeld = archief ? [] : (stand.gedeeld || []).filter(zeef);
    $('#gedeeldKop').hidden = !gedeeld.length;
    $('#gedeeldBord').innerHTML = gedeeld.map(kaart).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-open]'), function (el) {
      el.addEventListener('click', function (e) { if (!e.target.closest('.ds-dag-taak')) toon(el.dataset.open); });
      el.addEventListener('keydown', function (e) { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toon(el.dataset.open); } });
    });
    // een vinkje op de kaart zelf: direct door, zonder de editor te openen
    Array.prototype.forEach.call(document.querySelectorAll('[data-vink]'), function (el) {
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        var p = el.dataset.vink.split(':');
        api('vink', { id: p[0], index: +p[1], af: el.checked }).then(function (r) { if (r.status !== 200 || r.body.error) { el.checked = !el.checked; return meld(r.body.error || window.RTGDailyCopy.value('failed')); } laad(); });
      });
    });
  }
  window.addEventListener('rtglang', teken);
  $('#zoek').addEventListener('input', teken);
  $('#toonArchief').addEventListener('click', function () {
    archief = !archief;
    this.classList.toggle('aan', archief);
    this.textContent = archief ? 'Terug naar het bord' : 'Archief';
    teken();
  });
  /* ---- de editor ---- */
  var terugFocus = null;
  function openEditor() {
    var laag = $('#ntScrim');
    if (laag.open) return;
    terugFocus = document.activeElement; $('#ntMelding').textContent = '';
    laag.classList.add('open'); laag.showModal(); $('#ntTitel').focus();
  }
  function alle() { return (stand.eigen || []).concat(stand.gedeeld || []); }
  function toon(id) {
    if ($('#ntScrim').open || saving) return;
    open = alle().find(function (n) { return n.id === id; });
    if (!open) return;
    open = JSON.parse(JSON.stringify(open));
    vul();
    openEditor();
  }
  function nieuw(soort) {
    if ($('#ntScrim').open || saving) return;
    open = { soort: soort, titel: '', tekst: '', items: [], vanMij: true };
    vul();
    openEditor();
  }
  function vul() {
    $('#ntTitel').value = open.titel || '';
    $('#ntTekstWrap').hidden = open.soort !== 'notitie';
    $('#ntLijstWrap').hidden = open.soort !== 'lijst';
    $('#ntTekst').value = open.tekst || '';
    $('#ntDatum').value = open.herinnerOp || '';
    $('#ntTijd').value = open.herinnerTijd || '';
    window.RTGDailyFields.set($('#ntVast'), open.vast ? 'unpin' : 'pin');
    window.RTGDailyFields.set($('#ntArchief'), open.archief ? 'restoreNote' : 'archiveAction');
    // vastpinnen, archief en delen zijn van de eigenaar; samen bewerken niet
    ['ntVast', 'ntArchief'].forEach(function (id) { $('#' + id).style.display = open.vanMij ? '' : 'none'; });
    $('#ntDeelWrap').style.display = open.vanMij && open.id ? '' : 'none';
    $('#ntWeg').textContent = open.vanMij ? 'Verwijder' : 'Haal mij eraf';
    $('#ntWeg').style.display = open.id ? '' : 'none';
    $('#ntGedeeld').textContent = (open.gedeeldMet || []).length
      ? 'Samen met: ' + open.gedeeldMet.join(', ') : '';
    tekenTaken();
  }
  function tekenTaken() {
    $('#ntTaken').innerHTML = (open.items || []).map(function (x, i) {
      return '<div class="taakrij ds-dag-taakrij"><input type="checkbox" data-i="' + i + '"' + (x.af ? ' checked' : '') +
        ' aria-label="Afvinken"><input class="t ds-invoer' + (x.af ? ' af' : '') + '" data-t="' + i + '" value="' + esc(x.t) + '" maxlength="200">' +
        '<button class="weg" data-w="' + i + '" aria-label="Punt weghalen" title="Punt weghalen">&#10005;</button></div>';
    }).join('');
    Array.prototype.forEach.call($('#ntTaken').querySelectorAll('[data-i]'), function (el) {
      el.addEventListener('change', function () { open.items[+el.dataset.i].af = el.checked; tekenTaken(); });
    });
    Array.prototype.forEach.call($('#ntTaken').querySelectorAll('[data-t]'), function (el) {
      el.addEventListener('input', function () { open.items[+el.dataset.t].t = el.value; });
    });
    Array.prototype.forEach.call($('#ntTaken').querySelectorAll('[data-w]'), function (el) {
      el.addEventListener('click', function () { open.items.splice(+el.dataset.w, 1); tekenTaken(); });
    });
  }
  $('#ntNieuwTaak').addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !this.value.trim()) return;
    e.preventDefault();
    (open.items = open.items || []).push({ t: this.value.trim(), af: false });
    this.value = '';
    tekenTaken();
  });
  var saving = false;
  function bewaar(extra) {
    if (saving || !open) return Promise.resolve(null);
    saving = true;
    var b = Object.assign({ id: open.id, soort: open.soort, titel: $('#ntTitel').value,
      tekst: $('#ntTekst').value, items: open.items,
      herinnerOp: $('#ntDatum').value || null, herinnerTijd: $('#ntTijd').value || null }, extra || {});
    return api('bewaar', b).then(function (r) {
      if (r.status !== 200 || r.body.error || !r.body.id) { meld(r.body.error || window.RTGDailyCopy.value('failed')); return null; }
      return r.body.id;
    }).finally(function () { saving = false; });
  }
  $('#ntBewaar').addEventListener('click', function () {
    var doel = open; bewaar().then(function (id) { if (id) { if (open === doel) { meld('Bewaard.'); dicht(); } laad(); } });
  });
  $('#ntVast').addEventListener('click', function () {
    if (!open) return;
    var doel = open; bewaar({ vast: !open.vast }).then(function (id) { if (id) { if (open === doel) dicht(); laad(); } });
  });
  $('#ntArchief').addEventListener('click', function () {
    if (!open) return;
    var doel = open; bewaar({ archief: !open.archief }).then(function (id) { if (id) { if (open === doel) { meld(doel.archief ? 'Terug op het bord.' : 'Gearchiveerd; niets is weg.'); dicht(); } laad(); } });
  });
  $('#ntWeg').addEventListener('click', function () {
    if (!open) return;
    if (!confirm(open.vanMij ? 'Deze notitie verwijderen?' : 'Uzelf van deze gedeelde notitie halen?')) return;
    var doel = open; api('weg', { id: open.id }).then(function (r) {
      if (r.status !== 200 || r.body.error) {
        // Een late fout hoort niet in een inmiddels geopende andere notitie.
        if (!open || open === doel) meld(r.body.error || window.RTGDailyCopy.value('failed'));
        return;
      }
      if (open === doel) dicht();
      laad();
    });
  });
  $('#ntDeel').addEventListener('click', function () {
    if (!open) return;
    var code = $('#ntCode').value.trim();
    if (!code || !open.id) return;
    var doel = open; api('deel', { id: open.id, codenaam: code }).then(function (r) {
      if (open !== doel) return;
      if (r.status !== 200 || r.body.error) return meld(r.body.error || window.RTGDailyCopy.value('failed'));
      $('#ntCode').value = '';
      open.gedeeldMet = r.body.gedeeldMet || [];
      $('#ntGedeeld').textContent = 'Samen met: ' + open.gedeeldMet.join(', ');
      meld('Gedeeld; jullie werken nu samen in deze notitie.');
    });
  });
  function dicht() {
    var laag = $('#ntScrim'); laag.classList.remove('open'); if (laag.open) laag.close(); open = null;
    if (terugFocus && terugFocus.isConnected) terugFocus.focus({ preventScroll: true });
    terugFocus = null;
  }
  $('#ntScrim').addEventListener('cancel', function (e) { e.preventDefault(); dicht(); });
  $('#ntDicht').addEventListener('click', dicht);
  $('#nieuwNotitie').addEventListener('click', function () { nieuw('notitie'); });
  $('#nieuwLijst').addEventListener('click', function () { nieuw('lijst'); });

  /* De handgreep voor de gebarenlaag (apps/notities/gebaren.js). Het bord houdt
     zijn eigen staat -- welke notities er liggen en of het archief open staat --
     en de veeg heeft allebei nodig. Apart bestand, zelfde reden als bij de kluis
     en de post: de bediening van een scherm hoort niet door het scherm zelf
     heen te lopen. */
  window.RTGNotities = { api: api, laad: laad, meld: meld,
    // Alleen het bevestigde standaardbord kan volledig opnieuw uit de bron laden.
    // Concepten, zoekwerk en de terugweg van een gebaar blijven in hun document.
    edgeCheckpoint: function () {
      if (!zelfdeSessie() || !stand || verzoeken || saving || uitkomstOnbekend || open || archief ||
          $('#zoek').value || document.querySelector('dialog[open], .gb-terug, .gb-blad, .gb-lade'))
        return { saved: false };
      return { saved: true, id: 'notities:bord:v1' };
    },
    archief: function () { return archief; },
    notitie: function (id) {
      return (stand && (stand.eigen || []).filter(function (n) { return n.id === id; })[0]) || null;
    } };
  if (!token) window.RTGDaily.render('notities', 'guest'); else laad();
})();
