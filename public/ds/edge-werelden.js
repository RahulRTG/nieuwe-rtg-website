/* Vier levende werkvlakken. Geen kopie van appdata: elk kader houdt zijn owner. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs, el = R.hulp.el;
  R.edgeContextActueel = function (c, voeg) {
    var gekozen = R.edgeGekozenContext();
    if (gekozen.edgeSelectieVersie === c.edgeSelectieVersie && gekozen.selectie === c.selectie) return true;
    voeg('rahul', 'Uw contextkeuze is veranderd. Vraag opnieuw om een actueel voorstel.'); return false;
  };
  R.edgeWerelden = function (host, gesprek, knop) {
    var opruimen, beheer = R.edgeLevensloop({ memory: w.navigator.deviceMemory, cores: w.navigator.hardwareConcurrency, changed: function (key, state) {
      var wrap = frames[key]; if (!wrap) return; wrap.dataset.state = state;
      wrap.firstChild.hidden = state === 'actief' || state === 'zichtbaar';
      if (state === 'ingeklapt') { clearTimeout(opruimen); opruimen = setTimeout(function () { beheer.collect().catch(function () { status.textContent = 'Werkstatus nog niet veilig bewaard; onderdeel blijft beschikbaar.'; }); }, 120000); }
    } });
    var mobiel = w.matchMedia('(max-width: 63.99rem)'), mobielVlak = 'living', zichtbaar = true;
    var generatie = 0, gestart = false, focus = '', tweede = '', verhouding = '65', navigaties = {}, huidig = {}, gekozen = {}, frames = {}, versie = 0, gewijzigd = 0;
    var werelden = ['living', 'travel', 'work', 'foundation'], namen = ['LivingOS', 'TravelOS', 'WorkOS', 'FoundationOS'];
    var root = el('section', 'ds-edgewereld', { 'aria-label': 'Verbonden werelden' }), tools = el('div', 'ds-edgewereld__tools'), grid = el('div', 'ds-edgewereld__grid');
    var kop = el('h3'); kop.textContent = 'Mijn werkblad'; tools.appendChild(kop);
    var focuskeuze = el('select', '', { 'aria-label': 'Focus op wereld' });
    var o = el('option', '', { value: '' }); o.textContent = 'Mijn werkblad'; focuskeuze.appendChild(o);
    werelden.forEach(function (id, i) { var opt = el('option', '', { value: id }); opt.textContent = namen[i]; focuskeuze.appendChild(opt); });
    focuskeuze.addEventListener('change', function () { gewijzigd++; zetFocus(focuskeuze.value); }); tools.appendChild(focuskeuze);
    var naast = el('select', '', { 'aria-label': 'Naast elkaar' });
    [['', 'Eén werkvlak']].concat(werelden.map(function (id, i) { return [id, 'Naast: ' + namen[i]]; })).forEach(function (x) { var opt = el('option', '', { value: x[0] }); opt.textContent = x[1]; naast.appendChild(opt); });
    naast.addEventListener('change', function () { gewijzigd++; tweede = naast.value; zetFocus(focus || 'living'); });
    var ratio = el('select', '', { 'aria-label': 'Verdeling werkvlakken' });
    [['65', 'Ruimer hoofdvlak'], ['50', 'Gelijke ruimte'], ['75', 'Compact bijvlak']].forEach(function (x) { var opt = el('option', '', { value: x[0] }); opt.textContent = x[1]; ratio.appendChild(opt); });
    ratio.addEventListener('change', function () { gewijzigd++; verhouding = ratio.value; zetFocus(focus); }); tools.append(naast, ratio);
    var voorkeur = R.edgeVoorkeur('edge'), status = el('p', 'ds-edgewereld__status', { role: 'status' });
    var bewaren = knop('Bewaar werkruimte', 'Indeling bewaren', function () {
      bewaren.disabled = true;
      voorkeur.bewaar({ order: werelden, active: focus || null, companion: tweede || null, ratio: verhouding }).then(function () { status.textContent = 'Werkruimte opgeslagen.'; })
        .catch(function (e) { if (voorkeur.actueel()) status.textContent = e.message; }).finally(function () { bewaren.disabled = false; });
    }); tools.appendChild(bewaren); tools.appendChild(status); root.append(tools, grid); host.appendChild(root); root.hidden = true;
    var blad = R.edgeWerkblad(root, function (id) { gewijzigd++; zetFocus(id); }, openApp, knop);
    var contextUI = R.edgeWereldcontext(gesprek, function () { versie++; }), keuzes = contextUI.keuzes, notitie = contextUI.notitie;
    function selecties() {
      keuzes.textContent = '';
      werelden.forEach(function (id, i) {
        var l = el('label'), c = el('input', '', { type: 'checkbox' }); c.checked = !!gekozen[id];
        l.append(c, d.createTextNode(namen[i] + (huidig[id] ? ' · ' + huidig[id].name : ''))); keuzes.appendChild(l);
        c.addEventListener('change', function () { gekozen[id] = c.checked; versie++; });
      });
    }
    function zetFocus(id) {
      var vorig = focus;
      focus = werelden.indexOf(id) >= 0 ? id : ''; if (focus) mobielVlak = focus;
      var getoond = mobiel.matches ? mobielVlak : focus; focuskeuze.value = getoond;
      o.hidden = mobiel.matches;
      if (tweede === focus) tweede = '';
      naast.value = tweede; naast.hidden = mobiel.matches || !focus;
      Array.prototype.forEach.call(naast.options, function (x) { x.disabled = x.value === focus; });
      ratio.hidden = mobiel.matches || !focus || !tweede; ratio.value = verhouding;
      grid.dataset.ratio = verhouding; grid.dataset.companion = !mobiel.matches && focus ? tweede : '';
      if (vorig && !getoond) R.edgeVerversWidgets();
      grid.hidden = !getoond;
      host.dataset.edgeView = getoond ? 'world' : 'home';
      kop.textContent = getoond ? namen[werelden.indexOf(getoond)] : 'Mijn werkblad';
      blad.update(getoond);
      beheer.inspect().forEach(function (e) { if (!getoond || (!e.key.startsWith(getoond + ':') && (mobiel.matches || !tweede || !e.key.startsWith(tweede + ':'))) || (mobiel.matches && !zichtbaar)) beheer.set(e.key, 'ingeklapt').catch(function () { status.textContent = 'Een onderdeel kon niet pauzeren.'; }); });
      grid.dataset.focus = getoond;
      Array.prototype.forEach.call(grid.children, function (paneel) {
        paneel.hidden = !getoond || (paneel.dataset.world !== getoond && (mobiel.matches || paneel.dataset.world !== tweede));
        paneel.dataset.companion = String(paneel.dataset.world === tweede);
      });
    }
    function openApp(app, actie) {
      var id = werelden.indexOf(app.world) >= 0 ? app.world : 'living';
      if (!navigaties[id]) return false;
      gewijzigd++; zetFocus(id); navigaties[id].kies(app.id);
      var frame = frames[id + ':' + app.id];
      if (frame && frame.edgeOpen) frame.edgeOpen(actie);
      return !!frame;
    }

    mobiel.addEventListener('change', function () { zetFocus(focus); });
    function frameOpen(app, id, vlak) {
      if (!app) {
        Array.prototype.forEach.call(vlak.children, function (x) { x.hidden = true; });
        beheer.inspect().forEach(function (e) { if (e.key.startsWith(id + ':')) beheer.set(e.key, 'ingeklapt').catch(function () { status.textContent = 'Een onderdeel kon niet pauzeren.'; }); });
        delete huidig[id]; gekozen[id] = false; versie++; selecties(); return;
      }
      var doel = new URL(app.url, w.location.origin);
      if (doel.origin !== w.location.origin || !doel.pathname.startsWith('/apps/')) return;
      var key = id + ':' + app.id;
      if (!frames[key]) { frames[key] = R.edgeAppvlak(app, namen[werelden.indexOf(id)], beheer, key, knop); vlak.appendChild(frames[key]); }
      Array.prototype.forEach.call(vlak.children, function (x) { x.hidden = x !== frames[key]; });
      beheer.inspect().forEach(function (e) { if (e.key.startsWith(id + ':') && e.key !== key) beheer.set(e.key, 'ingeklapt').catch(function () { status.textContent = 'Een onderdeel kon niet pauzeren.'; }); });
      huidig[id] = app;
      gekozen[id] = false; versie++; selecties();
    }
    function start() {
      if (gestart) return; gestart = true; var gen = generatie; status.textContent = 'Werelden openen…';
      R.edgeCatalogus().then(function (data) {
        if (gen !== generatie) return;
        werelden.forEach(function (id, i) {
          var apps = data.apps.filter(function (a) { return /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/.test(a.id) && (a.world === id || (a.worlds || []).indexOf(id) >= 0) && typeof a.url === 'string' && a.url.startsWith('/apps/') && !a.url.startsWith('//'); });
          var paneel = el('section', 'ds-edgewereld__paneel', { 'data-world': id, 'data-public-world': id, 'aria-label': namen[i] }), head = el('header', 'ds-edgewereld__kop');
          var title = el('h4'); title.textContent = namen[i]; head.append(title, knop('Vergroot ' + namen[i], '↗', function () { zetFocus(id); }));
          var body = el('div', 'ds-edgewereld__body'), nav = el('aside', 'ds-edgewereld__nav'), vlak = el('div', 'ds-edgewereld__vlak'); body.append(nav, vlak); paneel.append(head, body); grid.appendChild(paneel);
          var n = R.edgeWereldnav(nav, id, apps, function (app) { frameOpen(app, id, vlak); }, knop); navigaties[id] = n; n.start();
        });
        blad.catalogus(data.apps); status.textContent = ''; selecties(); zetFocus(focus);
        voorkeur.lees().then(function (p) { if (gen === generatie && !gewijzigd && p && p.updatedAt) { tweede = p.companion || ''; verhouding = p.ratio || '65'; zetFocus(p.active || ''); } }).catch(function () { if (gen === generatie) status.textContent = 'Bewaarde werkruimte niet bereikbaar.'; });
      }).catch(function () {
        if (gen !== generatie) return; gestart = false; status.textContent = 'Werelden niet bereikbaar. ';
        status.appendChild(knop('Probeer werelden opnieuw', 'Opnieuw', start));
      });
    }
    return {
      openApp: openApp,
      open: function () { root.hidden = false; start(); zetFocus(focus); },
      zichtbaar: function (ja) { zichtbaar = ja; if (mobiel.matches && !ja) beheer.inspect().forEach(function (e) { beheer.set(e.key, 'ingeklapt').catch(function () {}); }); }, sluit: function () { root.hidden = true; beheer.inspect().forEach(function (e) { beheer.set(e.key, 'ingeklapt').catch(function () { status.textContent = 'Een onderdeel kon niet pauzeren.'; }); }); },
      context: function () { return { app: 'RTG Edge', deel: 'Gekozen werelden', selectie: werelden.filter(function (id) { return gekozen[id]; }).map(function (id) { return namen[werelden.indexOf(id)] + (huidig[id] ? ' · ' + huidig[id].name : ''); }).join('; ') + (notitie.value.trim() ? '\n' + notitie.value.trim() : ''), verwijzingen: [], edgeSelectieVersie: versie }; },
      wis: function () { clearTimeout(opruimen); beheer.reset().catch(function () {}); generatie++; versie++; grid.textContent = ''; frames = {}; huidig = {}; gekozen = {}; notitie.value = ''; gestart = false; focus = ''; tweede = ''; verhouding = '65'; gewijzigd = 0; navigaties = {}; blad.wis(); mobielVlak = 'living'; voorkeur = R.edgeVoorkeur('edge'); selecties(); }
    };
  };
})(window, document);
