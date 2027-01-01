/* RTG School: het nakijkscherm voor vakspecialisten.

   Drie lagen, een tegelijk: het vak met uw vakbewijs, de lijst per kerndoel, en
   het ene stuk dat u beoordeelt. Wie het mag en wat een oordeel doet, bepaalt de
   server (kern/leerstof-nakijk.js); dit scherm toont alleen wat die teruggeeft.
   Er staat geen percentage en geen ranglijst: hooguit hoeveel er nog open staat. */
(function () {
  'use strict';
  var knop = document.getElementById('nakijkKnop'), blok = document.getElementById('nakijkBlok');
  if (!knop || !blok || !window.RTGNakijkBeeld) return;
  var VAK = { taal: 'Nederlands', rekenen: 'Rekenen en wiskunde' };
  var STAND = { open: 'Nog niet nagekeken', akkoord: 'Akkoord', afgekeurd: 'Afgekeurd', verouderd: 'Veranderd, opnieuw nakijken' };
  var MIJN = { akkoord: 'akkoord', afgekeurd: 'niet akkoord' };
  var keuze = {}, open = {}, volgorde = [];

  var alinea = window.RTGNakijkBeeld.alinea;
  var pil = function (s) { return '<span class="pil' + (s === 'akkoord' ? ' ok' : '') + '">' + esc(STAND[s]) + '</span>'; };
  var datum = function (iso) { return new Date(iso).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric' }); };
  function bij(kies, doe) { Array.prototype.forEach.call(blok.querySelectorAll(kies), function (el) { el.addEventListener('click', function () { doe(el); }); }); }
  function naar(el) { if (el) { el.setAttribute('tabindex', '-1'); el.focus(); el.scrollIntoView({ block: 'start' }); } }

  /* ---- 1. het vak en het vakbewijs ---- */
  function vakRegel(v) {
    if (v.ok) return '<div class="doel"><span>' + esc(VAK[v.vak]) + '</span><span class="pil ok">U mag nakijken</span></div>';
    return '<details class="doel-uit"><summary>' + esc(VAK[v.vak]) + ': ' + esc(v.waarom) + '</summary>' + (v.stuk === 'niet-gezien' || v.stuk === 'gezien' ? '' :
      alinea(v.uitleg + ' RTG bekijkt het en tekent af. Uw nummer wordt versleuteld bewaard.') +
      '<form class="rij" data-vakbewijs="' + esc(v.soort) + '"><input class="veld" name="nummer" maxlength="60" required aria-label="Diploma- of registratienummer" placeholder="Diploma- of registratienummer">' +
      '<label class="leeg">Geldig tot, als er een einddatum is <input class="veld" name="tot" type="date"></label><button class="knop" type="submit">Vakbewijs indienen</button></form>') + '</details>';
  }

  /* ---- 2. de lijst per kerndoel ---- */
  function regel(x, naam) {
    volgorde.push({ over: x.over, klaar: !!(x.mijn && x.mijn.nogActueel) });
    return '<div class="doel"><span>' + esc(naam) + (x.mijn ? '<br><span class="school-doel-reden">U: ' + esc(MIJN[x.mijn.oordeel]) + (x.mijn.nogActueel ? '' : ', daarna is het veranderd') + '</span>' : '') +
      '</span><span class="rij">' + pil(x.stand) + '<button class="knop stil" type="button" data-stuk="' + esc(x.over) + '" aria-label="Bekijk ' + esc(naam) + '">Bekijk</button></span></div>';
  }
  function lijst(l) {
    volgorde = [];
    var groep = function (titel, id, binnen) { return '<details data-groep="' + esc(id) + '"' + (open[id] ? ' open' : '') + '><summary>' + titel + '</summary>' + binnen + '</details>'; };
    var html = l.eisen.map(function (e) {
      return groep(esc(e.code) + ' · ' + esc(e.tekst), e.over, regel(e, e.voorSchool ? 'Hoort dit bij de school en niet bij een les?' : 'De koppeling: horen deze leerdoelen erbij?') +
        e.doelen.map(function (d) { return regel(d, 'Les: ' + d.naam + ' (groep ' + d.groep + ')'); }).join(''));
    }).join('');
    if (l.los.length) html += groep('Lessen die bij geen van deze kerndoelen horen', 'los', l.los.map(function (d) { return regel(d, 'Les: ' + d.naam + ' (groep ' + d.groep + ')'); }).join(''));
    return '<div class="vakkop">' + esc(l.naam) + '</div>' +
      '<p class="leeg">' + Object.keys(STAND).filter(function (s) { return l.telling[s]; }).map(function (s) { return esc(STAND[s]) + ': ' + l.telling[s]; }).join(' · ') + '. <a href="' + esc(l.bron) + '" target="_blank" rel="noopener">Lees de officiële tekst</a></p>' + html;
  }
  var kiesKnop = function (soort, id, naam, aan) { return '<button class="knop' + (aan ? '' : ' stil') + '" type="button" aria-pressed="' + aan + '" data-' + soort + '="' + esc(id) + '">' + (aan ? '✓ ' : '') + esc(naam) + '</button>'; };

  function toonLijst(terugNaar) {
    return api('/api/leerstof/nakijken', keuze).then(function (d) {
      var l = d.lijst, mag = d.vakken.filter(function (v) { return v.ok; });
      if (l) keuze = { vak: l.vak, uitgave: l.uitgave };
      blok.innerHTML = '<div class="sec ds-inhoud-mt60">Uw vakbewijs</div>' + d.vakken.map(vakRegel).join('') + (!l ? '' :
        (mag.length > 1 ? '<div class="rij ds-inhoud-mt50" role="group" aria-label="Vak">' + mag.map(function (v) { return kiesKnop('vak', v.vak, VAK[v.vak], v.vak === l.vak); }).join('') + '</div>' : '') +
        (l.uitgaven.length > 1 ? '<div class="rij ds-inhoud-mt50" role="group" aria-label="Welke kerndoelen">' + l.uitgaven.slice().reverse().map(function (u) { return kiesKnop('uitgave', u.id, 'Kerndoelen ' + u.jaar, u.id === l.uitgave); }).join('') + '</div>' : '') +
        lijst(l) + '<p class="eerlijk ds-inhoud-mt60">Uw oordeel gaat over onze tekst van nu. Verandert die, dan vragen wij het opnieuw. De leraar ziet het oordeel en de reden, niet uw naam.</p>');
      bij('[data-vak]', function (el) { keuze = { vak: el.dataset.vak }; laat(); });
      bij('[data-uitgave]', function (el) { keuze.uitgave = el.dataset.uitgave; laat(); });
      bij('[data-stuk]', function (el) { bekijk(el.dataset.stuk); });
      Array.prototype.forEach.call(blok.querySelectorAll('[data-groep]'), function (el) { el.addEventListener('toggle', function () { open[el.dataset.groep] = el.open; }); });
      Array.prototype.forEach.call(blok.querySelectorAll('[data-vakbewijs]'), function (f) { f.addEventListener('submit', function (e) { e.preventDefault(); indienen(f); }); });
      var terug = terugNaar && Array.prototype.find.call(blok.querySelectorAll('[data-stuk]'), function (b) { return b.dataset.stuk === terugNaar && b.closest('details').open; });
      if (terug) { terug.focus(); terug.scrollIntoView({ block: 'center' }); }
    });
  }
  function laat(terug) { toonLijst(terug).catch(function (e) { meld(e.message); }); }
  function indienen(f) {
    api('/api/vakbewijs/zet', { wat: f.dataset.vakbewijs, nummer: f.elements.nummer.value.trim(), tot: f.elements.tot.value || null })
      .then(function () { meld('Ingediend. RTG bekijkt uw vakbewijs.'); laat(); }).catch(function (e) { meld(e.message); });
  }

  /* ---- 3. een stuk beoordelen ---- */
  function bekijk(over) {
    api('/api/leerstof/nakijken/stuk', { over: over }).then(function (d) {
      blok.innerHTML = '<div class="rij ds-inhoud-mt60"><button class="knop stil" type="button" data-terug>&larr; Terug naar de lijst</button>' + pil(d.stand.stand) + '</div>' +
        '<div class="ds-inhoud-mt50" id="nakijkStuk">' + (d.eis ? window.RTGNakijkBeeld.eis(d.eis) : window.RTGNakijkBeeld.les(d.doel)) + '</div>' +
        (d.mijn ? alinea('Uw oordeel van ' + datum(d.mijn.at) + ': ' + MIJN[d.mijn.oordeel] + (d.mijn.reden ? '. ' + d.mijn.reden : '')) : '') +
        '<div class="leeg"><label for="nakijkReden">Wat klopt er niet of ontbreekt er? Verplicht als u niet akkoord bent.</label></div>' +
        '<div class="rij"><textarea class="veld" id="nakijkReden" rows="3" maxlength="600"></textarea></div>' +
        '<div class="rij ds-inhoud-mt50"><button class="knop" type="button" data-oordeel="akkoord">Akkoord</button><button class="knop stil" type="button" data-oordeel="afgekeurd">Niet akkoord</button>' +
        (d.mijn ? '<button class="knop stil" type="button" data-oordeel="ingetrokken">Mijn oordeel intrekken</button>' : '') + '</div>';
      bij('[data-terug]', function () { laat(over); });
      bij('[data-oordeel]', function (el) { geef(d, el.dataset.oordeel); });
      naar(blok.querySelector('h3'));
    }).catch(function (e) { meld(e.message); });
  }
  function geef(d, oordeel) {
    var knoppen = blok.querySelectorAll('[data-oordeel]');
    Array.prototype.forEach.call(knoppen, function (k) { k.disabled = true; });
    api('/api/leerstof/nakijken/oordeel', { over: d.over, vinger: d.vinger, oordeel: oordeel, reden: document.getElementById('nakijkReden').value }).then(function () {
      meld(oordeel === 'ingetrokken' ? 'Uw oordeel is ingetrokken.' : 'Uw oordeel is opgeslagen.');
      laat(d.over);
    }).catch(function (e) { meld(e.message); Array.prototype.forEach.call(knoppen, function (k) { k.disabled = false; }); });
  }

  knop.addEventListener('click', function () {
    var dicht = !blok.hidden;
    if (dicht) { blok.hidden = true; knop.textContent = 'Open het nakijkscherm'; knop.setAttribute('aria-expanded', 'false'); return; }
    toonLijst().then(function () { blok.hidden = false; knop.textContent = 'Sluit het nakijkscherm'; knop.setAttribute('aria-expanded', 'true'); }).catch(function (e) { meld(e.message); });
  });
})();
