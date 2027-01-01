/* Bestaande widgetowners; compositie wordt apart van hun inhoud bewaard. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  R.edgeWidgetvlak = function (bron, gekozen, rooster, kiezer, knop, openApp, wisLeven, voegLeven) {
    var el = R.hulp.el, voorkeur = R.edgeVoorkeur('edge-widgets'), veranderd = 0, groot = null;
    var apps = bron.apps.slice(), byId = Object.create(null), views = Object.create(null), active = [];
    function occupied() { return active.some(function (s) { return s.active && s.active(); }); }
    function mayChange() { if (!occupied()) return true; status.textContent = 'Sluit eerst de geopende werkvlakken om de indeling te wijzigen. Uw invoer blijft behouden.'; active.forEach(function (s) { if (s.active && s.active() && s.hold) s.hold(status.textContent); }); return false; }
    apps.forEach(function (a) { byId[a.id] = a; });
    function teken(focusId) {
      wisLeven(); active = []; rooster.textContent = ''; if (status) status.textContent = '';
      Array.prototype.forEach.call(kiezer.querySelectorAll('input[data-widget-keuze]'), function (c) { c.checked = gekozen.indexOf(c.dataset.widgetKeuze) >= 0; });
      gekozen.filter(function (id) { return !!byId[id]; }).forEach(function (id, index) {
        var app = byId[id], kaart = el('article', 'ds-edgewerk__widget', { 'data-widget': id }), naam = knop('Open ' + app.name, '', function () { if (live && live.open) live.open(); else openApp(app); }); naam.textContent = app.name; if (w.RTGDesktopUI) naam.prepend(w.RTGDesktopUI.icon(app.icon));
        kaart.toggleAttribute('data-groot', groot === id);
        var tools = el('details', 'ds-edgewerk__widgettools'), menu = el('summary', '', { 'aria-label': 'Opties voor ' + app.name }); menu.textContent = '···'; tools.appendChild(menu);
        tools.addEventListener('keydown', function (e) { if (e.key === 'Escape') { tools.open = false; menu.focus(); } });
        var op = knop('Widget ' + app.name + ' naar voren', '↑', function () { if (!mayChange()) return; veranderd++; var oud = gekozen[index - 1]; gekozen[index - 1] = id; gekozen[index] = oud; teken(id); }); op.disabled = index === 0;
        var neer = knop('Widget ' + app.name + ' naar achteren', '↓', function () { if (!mayChange()) return; veranderd++; var oud = gekozen[index + 1]; gekozen[index + 1] = id; gekozen[index] = oud; teken(id); }); neer.disabled = index === gekozen.length - 1;
        var vergroot = knop('Vergroot widget ' + app.name, '↗', function () { veranderd++; groot = groot === id ? null : id; kaart.toggleAttribute('data-groot', groot === id); vergroot.setAttribute('aria-pressed', String(groot === id)); Array.prototype.forEach.call(rooster.children, function (x) { if (x !== kaart) { x.removeAttribute('data-groot'); var andere = x.querySelector('.ds-edgewerk__widgettools [aria-pressed]'); if (andere) andere.setAttribute('aria-pressed', 'false'); } }); }); vergroot.setAttribute('aria-pressed', String(groot === id));
        tools.append(op, neer, vergroot);
        var body = el('div', 'wd-widget-content'); var bronlabel = el('small', 'ds-edgewerk__bron'); bronlabel.textContent = ({ living: 'LivingOS', travel: 'TravelOS', work: 'WorkOS', foundation: 'FoundationOS' })[app.world] || 'RTG'; kaart.append(bronlabel, naam, tools, body); rooster.appendChild(kaart);
        var live = w.RTGWidgetLive(app, body, { compact: true, state: views[id] || (views[id] = {}), open: function (actie) { openApp(app, actie); }, run: function (action, data) { return R.edgeActiviteit.run(bron.run, action, data); } }); active.push(live); voegLeven(live);
      });
      if (focusId && !kiezer.hidden) { var field = Array.prototype.find.call(kiezer.querySelectorAll('input'), function (x) { return x.dataset.widgetKeuze === focusId; }); if (field) field.focus(); }
      if (!rooster.firstChild) rooster.textContent = apps.length ? 'Kies uw widgets via Wijzig.' : 'Open uw eigen omgeving voor de beschikbare widgets.';
    }
    // De native keuzevelden blijven bestaan tijdens hun change-event. Dit
    // bewaart focus en houdt de bediening aan hetzelfde invoerveld gekoppeld.
    apps.forEach(function (app) {
      var l = el('label'), c = el('input', '', { type: 'checkbox' }); c.checked = gekozen.indexOf(app.id) >= 0; c.dataset.widgetKeuze = app.id;
      l.append(c, d.createTextNode(app.name)); kiezer.appendChild(l);
      c.addEventListener('change', function () { if (!mayChange()) { c.checked = gekozen.indexOf(app.id) >= 0; return; } veranderd++; gekozen = c.checked ? gekozen.concat(app.id) : gekozen.filter(function (id) { return id !== app.id; }); teken(app.id); });
    });
    var status = el('p', 'ds-edgewerk__status', { role: 'status' });
    var bewaar = knop('Bewaar widgets', 'Bewaar widgets', function () {
      bewaar.disabled = true; var versie = veranderd;
      voorkeur.bewaar({ order: gekozen, active: gekozen.indexOf(groot) >= 0 ? groot : null }).then(function () { if (voorkeur.actueel() && versie === veranderd) status.textContent = 'Widgets opgeslagen.'; })
        .catch(function (e) { if (voorkeur.actueel()) status.textContent = e.message; }).finally(function () { bewaar.disabled = false; });
    }); kiezer.append(bewaar, status);
    teken();
    voorkeur.lees().then(function (p) { if (!voorkeur.actueel() || veranderd || occupied() || !p || !p.updatedAt) return; gekozen = p.order.filter(function (id) { return !!byId[id]; }); groot = p.active; teken(); })
      .catch(function () { /* Standaardwidgets blijven bruikbaar; opslaan meldt zijn eigen resultaat. */ });
  };
})(window, document);
