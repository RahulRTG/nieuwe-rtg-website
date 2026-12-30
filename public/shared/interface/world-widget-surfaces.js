/* Gedeelde widgetbediening en de compacte agenda-, hervat- en notitieoppervlakken. */
(function (w, d) {
  'use strict';
  w.RTGWidgetSurfaces = function (app, root, o) {
    var U = w.RTGDesktopUI, T = w.RTGWidgetCopy;
    function text(tag, cls, value) { var n = U.el(tag, cls, value); n.dataset.userContent = ''; return n; }
    function copy(tag, cls, key) { return U.key(U.el(tag, cls, T(key)), 'widget.' + key); }
    function button(key, fn, cls) { var b = copy('button', cls || 'wd-primary', key); b.type = 'button'; b.onclick = fn; return b; }
    function open(key) { return button(key || 'open', o.open); }
    function date(value, opt) { var x = new Date(String(value).length === 10 ? value + 'T12:00:00' : value);
      return Number.isNaN(x.getTime()) ? '' : new Intl.DateTimeFormat(d.documentElement.lang || 'nl', opt || { day: 'numeric', month: 'short' }).format(x); }
    function row(title, sub, glyph) { var n = U.el('div', 'wd-data-row'); n.appendChild(U.icon(glyph || app.icon));
      var body = U.el('div'); body.appendChild(text('strong', '', title)); if (sub) body.appendChild(text('span', 'wd-muted', sub)); n.appendChild(body); root.appendChild(n); return n; }
    function photo(url) { if (o.compact) return; var f = U.el('figure', 'wd-widget-photo'), im = document.createElement('img'); im.src = url; im.alt = ''; im.loading = 'lazy';
      f.appendChild(im); f.appendChild(copy('figcaption', '', 'atmosphere')); root.appendChild(f); }
    function empty(key) { root.dataset.contentState = 'empty'; root.appendChild(copy('p', 'wd-widget-empty', key || 'empty')); }
    function array(j, key) { if (!Array.isArray(j[key])) throw new Error('invalid-widget-data'); return j[key]; }
    function resumeAppointment(x, target) {
      if (app.id !== 'agenda' || x.bron === 'boeking' || !/^ag[a-f0-9]{8}$/.test(x.id || '')) return;
      var b = button('resumeAppointment', function () { o.open({ appointmentId: x.id }); }, 'wd-text-button');
      b.dataset.resumeAppointment = x.id; b.setAttribute('aria-label', T('resumeAppointment') + ': ' + (x.titel || ''));
      target.appendChild(b);
    }
    function calendar(j) {
      var items = array(j, 'items').concat(j.ecosysteem || []).slice().sort(function (a, b) {
        return String(a.datum + (a.tijd || '')).localeCompare(String(b.datum + (b.tijd || ''))); });
      var first = items[0];
      if (first) { var hero = U.el('div', 'wd-date-hero'), tile = U.el('time', 'wd-date-tile'); tile.dateTime = first.datum;
        tile.appendChild(text('span', '', date(first.datum, { weekday: 'long', day: 'numeric', month: 'short' }))); tile.appendChild(text('b', '', first.tijd || date(first.datum, { day: 'numeric' })));
        hero.appendChild(tile); var info = U.el('div');
        info.appendChild(text('p', '', first.titel)); if (first.locatie) info.appendChild(text('small', '', first.locatie)); hero.appendChild(info); root.appendChild(hero); resumeAppointment(first, info);
        if (!o.compact || app.id === 'agenda') items.slice(1, 3).forEach(function (x) { resumeAppointment(x, row(x.titel, [date(x.datum), x.tijd].filter(Boolean).join(' · '), 'calendar')); });
      } else empty('calendarEmpty');
      var nav = U.el('div', 'wd-date-nav'); var prev = button('previous', function () { o.offset(-7); }, 'wd-text-button'); prev.disabled = o.days() === 0;
      nav.appendChild(prev); var next = button('next', function () { o.offset(7); }, 'wd-text-button'); next.disabled = o.days() >= 28; nav.appendChild(next);
      if (o.compact) {
        var more = U.el('details', 'wd-date-controls'); more.open = !!o.state.calendarExpanded;
        more.append(copy('summary', '', 'week'), nav); more.ontoggle = function () { if (more.isConnected) o.state.calendarExpanded = more.open; }; root.appendChild(more);
      } else root.appendChild(nav); root.appendChild(open('calendar'));
    }
    function resume(n, target) {
      if (!/^nt[a-f0-9]{8}$/.test(n.id || '')) return;
      var b = button('resumeNote', function () { o.open({ noteId: n.id }); }, 'wd-text-button');
      b.dataset.resumeNote = n.id; b.setAttribute('aria-label', T('resumeNote') + ': ' + (n.titel || ''));
      target.appendChild(b);
    }
    function notes(j) {
      var notes = array(j, 'eigen').concat(j.gedeeld || []).filter(function (n) { return !n.archief; }), count = 0;
      notes.forEach(function (n) { if (count >= 3) return;
        if (n.soort !== 'lijst') { var r = row(n.titel, String(n.tekst || '').slice(0, 90), 'doc');
          resume(n, r); count++; return; }
        resume(n, root); if (!(n.items || []).length) count++;
        (n.items || []).forEach(function (item, index) { if (count++ >= 3) return;
          var label = U.el('label', 'wd-task'), input = U.el('input'); input.type = 'checkbox'; input.checked = item.af === true;
          input.dataset.taskId = n.id; input.dataset.taskIndex = String(index);
          label.appendChild(input); label.appendChild(text('span', '', item.t)); root.appendChild(label);
          input.onchange = function () {
            var desired = input.checked; input.checked = !desired;
            root.querySelectorAll('input[data-task-id]').forEach(function (control) { control.disabled = true; });
            o.run('desktop.task.check', { id: n.id, index: index, af: desired, revisie: n.revisie || 0 }).then(function () {
              input.checked = desired; o.changed('notities');
            }).catch(function () { if (!input.isConnected || !root.contains(input)) return; var warning = copy('p', 'wd-widget-warning', 'taskError'); warning.setAttribute('role', 'alert'); root.appendChild(warning);
              root.appendChild(button('retry', function () { o.changed('notities'); }, 'wd-text-button')); });
          };
        });
      });
      if (!notes.length) empty('notesEmpty'); root.appendChild(button('newTask', function () { o.open('newList'); }));
    }
/* Reis-, personen-, geld- en documentoppervlakken van de wereldwidgets tekenen. */
    function travel(j) {
      var trips = array(j, 'reizen');
      if (app.id === 'reisboek') return w.RTGWidgetTripbook(trips, { empty, row, date, button, open }, o, root);
      photo('/images/editorial/widget-trips.webp');
      if (trips.length) { var x = trips[0], dates = x.venster || x; row(x.bestemming || x.titel || x.naam,
        dates.van ? [date(dates.van), date(dates.tot)].filter(Boolean).join(' - ') : '', 'plane'); }
      else empty('tripEmpty'); root.appendChild(open('trip'));
    }
    function people(j) {
      var people = app.id === 'comm' ? array(j, 'gesprekken') : array(j, 'relaties');
      people.slice(0, 2).forEach(function (p) { var r = row(p.naam || p.titel, p.band || p.laatste || '', 'people');
        var avatar = U.el('span', 'wd-avatar', String(p.naam || p.titel || '').slice(0, 1)); r.replaceChild(avatar, r.firstChild);
        if (app.id === 'attenties' && /^[a-f0-9]{8}$/.test(p.id || '')) {
          var resume = button('resumeRelation', function () { o.open({ relationId: p.id }); }, 'wd-text-button');
          resume.dataset.resumeRelation = p.id; resume.setAttribute('aria-label', T('resumeRelation') + ': ' + (p.naam || '')); r.appendChild(resume);
        }
        if (app.id === 'comm' && /^gsp_[a-f0-9]{16}$/.test(p.id || '')) {
          var b = button('resumeConversation', function () { o.open({ conversationId: p.id }); }, 'wd-text-button');
          b.dataset.resumeConversation = p.id; b.setAttribute('aria-label', T('resumeConversation') + ': ' + (p.titel || '')); r.appendChild(b);
        }
      });
      if (!people.length) empty(); root.appendChild(open());
    }
    function money(j) {
      if (!Number.isFinite(j.saldo)) throw new Error('invalid-balance');
      var n = U.el('div', 'wd-money'); n.appendChild(copy('span', 'wd-muted', 'balance'));
      var amount = text('strong', '', '••••'); amount.translate = false; n.appendChild(amount); root.appendChild(n);
      var shown = false, toggle = button('show', function () { shown = !shown;
        amount.textContent = shown ? new Intl.NumberFormat(d.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' }).format(j.saldo / 100) : '••••';
        toggle.textContent = T(shown ? 'hide' : 'show'); toggle.setAttribute('aria-pressed', String(shown)); }, 'wd-text-button');
      toggle.setAttribute('aria-pressed', 'false'); root.appendChild(toggle); root.appendChild(open());
    }
    function documents(j) { var files = array(j, 'items').filter(function (x) { return !x.weg && !x.verwijderd; });
      files.slice(0, 3).forEach(function (x) {
        var r = row(x.naam, x.gewijzigd ? date(x.gewijzigd) : '', 'doc');
        if (!/^b[a-f0-9]{12}$/.test(x.id || '')) return;
        var b = button('resumeFile', function () { o.open({ fileId: x.id }); }, 'wd-text-button');
        b.dataset.resumeFile = x.id; b.setAttribute('aria-label', T('resumeFile') + ': ' + (x.naam || '')); r.appendChild(b);
      });
      if (!files.length) empty('filesEmpty'); root.appendChild(open('documents')); }
    function render(j) {
      root.textContent = ''; root.dataset.contentState = 'data';
      if (app.id === 'agenda' || app.id === 'foundation-agenda') calendar(j);
      else if (app.id === 'notities') notes(j);
      else if (app.id === 'reizen' || app.id === 'reisboek') travel(j);
      else if (app.id === 'attenties' || app.id === 'comm') people(j);
      else if (app.id === 'geld') money(j);
      else if (app.id === 'mijn-isolatie') {
        var stand = j.effectief;
        if (!stand || !['normaal', 'waakzaam', 'beperkt', 'isolatie'].includes(stand.trede)) throw new Error('invalid-protection');
        var emblem = U.el('div', 'wd-security'); emblem.appendChild(U.icon('shield')); root.appendChild(emblem);
        root.appendChild(copy('p', '', 'protection.' + (stand.beschermd && stand.trede === 'normaal' ? 'beschermd' : stand.trede)));
        if (stand.beschermd && stand.trede !== 'normaal') root.appendChild(copy('p', '', 'protection.beschermd'));
        root.appendChild(open('account'));
      }
      else if (app.id === 'bestanden') documents(j);
      else if (app.id === 'verificatie') { if (!j.user) throw new Error('invalid-profile');
        var shield = U.el('div', 'wd-security'); shield.appendChild(U.icon('shield')); root.appendChild(shield);
        root.appendChild(copy('p', '', j.user.emailVerified === true ? 'verified' : 'unverified')); root.appendChild(open('account')); }
      else if (app.id === 'foodcourt' || app.id === 'table') { photo(app.id === 'table' ? '/images/editorial/widget-table.webp' : '/images/editorial/widget-restaurants.webp');
        var list = array(j, app.id === 'table' ? 'events' : 'restaurants');
        list.slice(0, 2).forEach(function (x) {
          var target = row(x.naam, [x.stad || x.locatie, x.keuken || x.datum, app.id === 'table' && Number.isInteger(x.gastenAantal) ? x.gastenAantal + ' ' + T(x.gastenAantal === 1 ? 'guest' : 'guests') : ''].filter(Boolean).join(' · '));
          if (app.id === 'foodcourt' && /^[a-zA-Z0-9_-]{1,100}$/.test(x.code || '')) {
            var restaurant = button('resumeRestaurant', function () { o.open({ restaurantCode: x.code }); }, 'wd-text-button');
            restaurant.dataset.resumeRestaurant = x.code; restaurant.setAttribute('aria-label', T('resumeRestaurant') + ': ' + (x.naam || '')); target.appendChild(restaurant);
          }
          if (app.id === 'table' && /^[a-f0-9]{8}$/.test(x.id || '')) {
            var b = button('resumeOccasion', function () { o.open({ occasionId: x.id }); }, 'wd-text-button');
            b.dataset.resumeOccasion = x.id; b.setAttribute('aria-label', T('resumeOccasion') + ': ' + (x.naam || '')); target.appendChild(b);
          }
        });
        if (!list.length) empty(); root.appendChild(open(app.id === 'table' ? 'open' : 'restaurants')); }
      else if (app.id === 'training') { root.appendChild(copy('p', 'wd-muted', 'health'));
        var today = array(j, 'vandaagOpSchema'); today.slice(0, 3).forEach(function (x) {
          var target = row(x.naam, [x.duurMin ? x.duurMin + ' min' : '', x.gedaan ? T('trainingDone') : ''].filter(Boolean).join(' · '), 'heart');
          if (/^[a-f0-9]{8}$/.test(x.id || '')) {
            var b = button('resumeTraining', function () { o.open({ trainingId: x.id }); }, 'wd-text-button');
            b.dataset.resumeTraining = x.id; b.setAttribute('aria-label', T('resumeTraining') + ': ' + (x.naam || '')); target.appendChild(b);
          }
        });
        if (!today.length) empty('noHealth'); root.appendChild(open()); }
      else if (app.id === 'veilig') { if (!j.wachten || !Array.isArray(j.wachten.lopend)) throw new Error('invalid-safety');
        j.wachten.lopend.slice(0, 3).forEach(function (x) { row(x.label || x.soort, '', 'shield'); });
        if (!j.wachten.lopend.length) empty('safeEmpty'); root.appendChild(open()); }
      else if (app.id === 'kantoor') { var rows = array(j, 'regels'); rows.slice(0, 3).forEach(function (x) { row(x.titel || x.naam, x.datum || '', 'doc'); });
        if (!rows.length) empty(); root.appendChild(open()); }
      else if (app.id === 'foundation-leren') { var lessons = array(j, 'stukken');
        lessons.slice(0, 3).forEach(function (x) { row(x.naam, x.waarom || x.vak, 'school'); });
        if (!lessons.length) empty(); root.appendChild(open()); }
      else if (app.id === 'foundation-schrijven') { var writing = array(j, 'schrijfsels');
        writing.slice(0, 3).forEach(function (x) { row(x.opdracht, x.at ? date(x.at) : '', 'doc'); });
        if (!writing.length) empty(); root.appendChild(open()); }
      if (Array.isArray(j.stil) && j.stil.length) root.appendChild(copy('p', 'wd-widget-warning', 'partial'));
    }
    return { render: render, empty: empty, button: button, photo: photo, open: open, row: row, copy: copy };
  };
})(window, document);
