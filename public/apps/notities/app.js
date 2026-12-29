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
  function zelfde() { try { return localStorage.getItem('rtg_member_token') === token; } catch (e) { return false; } }
  var api = function (pad, body) {
    if (!zelfde()) return Promise.resolve({ status: 401, body: { error: window.RTGDailyCopy.value('sessionChanged') } });
    return fetch('/api/notities/' + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) {
        if (!zelfde()) return { status: 401, body: { error: window.RTGDailyCopy.value('sessionChanged') } };
        // De framebrug vervoert alleen invalidatie. Widgets lezen zelf opnieuw
        // bij de bron; de open editor en zijn vervolgwerk blijven ongemoeid.
        if (r.status === 200 && b && b.ok === true && !b.error && ['bewaar', 'vink', 'deel', 'weg'].indexOf(pad) !== -1) {
          var bronnen = pad === 'bewaar' || pad === 'weg' ? ['notities', 'agenda'] : ['notities'];
          bronnen.forEach(function (id) { document.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: id } })); });
        }
        return { status: r.status, body: b };
      });
    }).catch(function () { return { status: 0, body: { error: window.RTGDailyCopy.value('failed') } }; });
  };
  var meldT; var meld = function (t) {
    var binnen = $('#ntScrim').open, m = $(binnen ? '#ntMelding' : '#melding');
    m.textContent = t;
    if (binnen) { clearTimeout(meldT); return; }
    m.classList.add('zie');
    clearTimeout(meldT); meldT = setTimeout(function () { m.classList.remove('zie'); }, 3200);
  };

  var stand = null, open = null, archief = false;
  var hervatId = new URLSearchParams(location.search).get('notitie');
  function bron(n, behoud) {
    var u = new URL(location.href);
    if (n && n.id) u.searchParams.set('notitie', n.id); else if (!behoud) u.searchParams.delete('notitie');
    history.replaceState(null, '', u.pathname + u.search + u.hash);
    if (window.RTGNotitiesContext) window.RTGNotitiesContext.zet(n);
  }
  function hervat(id) {
    if (!/^nt[a-f0-9]{8}$/.test(id || '') || $('#ntScrim').open || saving) return;
    hervatId = id; return laad();
  }

  function laad() {
    return api('mijn').then(function (r) {
      if (r.status !== 200) { window.RTGDaily.render('notities', 'error', { retry: laad }); return meld(r.body.error || window.RTGDailyCopy.value('failed')); }
      stand = r.body;
      teken();
      if (hervatId && !$('#ntScrim').open) {
        var id = hervatId; hervatId = null;
        if (/^nt[a-f0-9]{8}$/.test(id) && alle().some(function (n) { return n.id === id; })) toon(id);
        else { bron(null); meld(window.RTGDailyCopy.value('noteUnavailable')); }
      }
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
          return '<span class="taak' + (x.af ? ' af' : '') + ' ds-dag-taak">' +
            '<input type="checkbox" data-vink="' + n.id + ':' + i + ':' + (n.revisie || 0) + '"' + (x.af ? ' checked' : '') +
            ' aria-label="' + esc(x.t) + '"> <span data-user-content>' + esc(x.t) + '</span></span>';
        }).join('') + ((n.items || []).length > 6 ? '<span class="meta ds-dag-meta">nog ' + (n.items.length - 6) + ' punten</span>' : '')
      : '<p data-user-content>' + esc(n.tekst || '') + '</p>';
    var meta = n.gewijzigd ? ['<span translate="no">' + esc(window.RTGDailyCopy.date(n.gewijzigd)) + '</span>'] : [];
    if (n.vast) meta.push('<span class="goud ds-dag-goud">vastgepind</span>');
    if (n.herinnerOp) meta.push('<span class="goud ds-dag-goud">herinnering ' + esc(n.herinnerOp) + (n.herinnerTijd ? ' ' + n.herinnerTijd : '') + '</span>');
    if (n.door) meta.push('van ' + esc(n.door));
    if ((n.gedeeldMet || []).length) meta.push('gedeeld met ' + n.gedeeldMet.length);
    if (n.archief) meta.push('archief');
    return '<div class="nkaart' + (n.vast ? ' vast' : '') + ' ds-dag-nkaart" data-open="' + n.id + '" role="button" tabindex="0">' +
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
      el.addEventListener('click', function () { toon(el.dataset.open); });
    });
    // een vinkje op de kaart zelf: direct door, zonder de editor te openen
    Array.prototype.forEach.call(document.querySelectorAll('[data-vink]'), function (el) {
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        var p = el.dataset.vink.split(':');
        var desired = el.checked; el.checked = !desired; el.disabled = true;
        api('vink', { id: p[0], index: +p[1], revisie: +p[2], af: desired }).then(function (r) {
          if (r.status !== 200 || r.body.error || r.body.ok !== true) return meld(r.body.error || window.RTGDailyCopy.value('failed'));
          el.checked = desired; laad();
        }).finally(function () { el.disabled = false; });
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
    bron(open);
    openEditor();
  }
  function nieuw(soort) {
    if ($('#ntScrim').open || saving) return;
    open = { soort: soort, titel: '', tekst: '', items: [], vanMij: true };
    vul();
    bron(open);
    openEditor();
  }
  function vul() {
    $('#ntCode').value = ''; $('#ntNieuwTaak').value = '';
    $('#ntTitel').value = open.titel || '';
    $('#ntTekstWrap').hidden = open.soort !== 'notitie';
    $('#ntLijstWrap').hidden = open.soort !== 'lijst';
    $('#ntTekst').value = open.tekst || '';
    $('#ntDatum').value = open.herinnerOp || '';
    $('#ntTijd').value = open.herinnerTijd || '';
    toestand();
    // vastpinnen, archief en delen zijn van de eigenaar; samen bewerken niet
    ['ntVast', 'ntArchief'].forEach(function (id) { $('#' + id).style.display = open.vanMij ? '' : 'none'; });
    $('#ntWeg').textContent = open.vanMij ? 'Verwijder' : 'Haal mij eraf';
    $('#ntGedeeld').textContent = (open.gedeeldMet || []).length
      ? 'Samen met: ' + open.gedeeldMet.join(', ') : '';
    tekenTaken();
  }
  function toestand() {
    $('#ntDeelWrap').style.display = open.vanMij && open.id ? '' : 'none';
    $('#ntWeg').style.display = open.id ? '' : 'none';
    window.RTGDailyFields.set($('#ntVast'), open.vast ? 'unpin' : 'pin');
    window.RTGDailyFields.set($('#ntArchief'), open.archief ? 'restoreNote' : 'archiveAction');
  }
  function invoer() {
    return JSON.stringify(['ntTitel', 'ntTekst', 'ntDatum', 'ntTijd', 'ntNieuwTaak', 'ntCode'].map(function (id) {
      return $('#' + id).value;
    }).concat([open.items]));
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
  function bewaar(extra, bericht) {
    if (saving || !open) return Promise.resolve(null);
    saving = true;
    var doel = open, ingestuurd = invoer();
    var b = Object.assign({ id: open.id, revisie: open.id ? open.revisie : undefined, soort: open.soort, titel: $('#ntTitel').value,
      tekst: $('#ntTekst').value, items: open.items,
      herinnerOp: $('#ntDatum').value || null, herinnerTijd: $('#ntTijd').value || null }, extra || {});
    return api('bewaar', b).then(function (r) {
      if (r.status !== 200 || r.body.error || !r.body.id) {
        if (open === doel) meld(r.body.error || window.RTGDailyCopy.value('failed'));
        return null;
      }
      if (open === doel) {
        var vervolg = invoer() !== ingestuurd || $('#ntNieuwTaak').value.trim() || $('#ntCode').value.trim();
        open.id = r.body.id; open.revisie = r.body.revisie;
        Object.assign(open, extra || {}); toestand(); bron(open);
        if (vervolg) meld('Bewaard. Uw nieuwe wijzigingen staan nog open.');
        else { meld(bericht || 'Bewaard.'); dicht(); }
      }
      laad();
      return r.body.id;
    }).finally(function () { saving = false; });
  }
  $('#ntBewaar').addEventListener('click', function () {
    bewaar();
  });
  $('#ntVast').addEventListener('click', function () {
    if (!open) return;
    bewaar({ vast: !open.vast });
  });
  $('#ntArchief').addEventListener('click', function () {
    if (!open) return;
    bewaar({ archief: !open.archief }, open.archief ? 'Terug op het bord.' : 'Gearchiveerd; niets is weg.');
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
    var ontvanger = $('#ntCode').value, code = ontvanger.trim();
    if (!code || !open.id) return;
    var doel = open; api('deel', { id: open.id, codenaam: code }).then(function (r) {
      if (open !== doel) return;
      if (r.status !== 200 || r.body.error) return meld(r.body.error || window.RTGDailyCopy.value('failed'));
      if ($('#ntCode').value === ontvanger) $('#ntCode').value = '';
      open.gedeeldMet = r.body.gedeeldMet || [];
      $('#ntGedeeld').textContent = 'Samen met: ' + open.gedeeldMet.join(', ');
      meld('Gedeeld; jullie werken nu samen in deze notitie.');
    });
  });
  function dicht() {
    var laag = $('#ntScrim'); laag.classList.remove('open'); if (laag.open) laag.close(); open = null; bron(null, true);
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
  window.RTGNotities = { api: api, laad: laad, meld: meld, hervat: hervat,
    archief: function () { return archief; },
    notitie: function (id) {
      return (stand && (stand.eigen || []).filter(function (n) { return n.id === id; })[0]) || null;
    } };
  if (!token) window.RTGDaily.render('notities', 'guest'); else laad();
})();
