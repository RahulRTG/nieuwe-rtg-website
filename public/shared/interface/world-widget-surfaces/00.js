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
