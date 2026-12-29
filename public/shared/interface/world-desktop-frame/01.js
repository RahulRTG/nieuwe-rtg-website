// Opent en herstelt wereldpanelen binnen het gedeelde bureaublad.
      directNaar(x.url, false); retry.hidden = false;
    }
    function open(url, name, source, options) {
      // Every target must belong to the actual route manifest, not to design metadata.
      var parsed;
      try { parsed = new URL(url, w.location.origin); } catch (e) { return false; }
      if (parsed.origin !== w.location.origin || !o.paths.has(parsed.pathname) || /(?:^|\/)\.\.(?:\/|$)/.test(url)) return false;
      var opt = options || {}, x = opt.instanceId ? entries.find(function (entry) { return entry.id === opt.instanceId; }) :
        !opt.newInstance && entries.find(function (entry) { return entry.url === url; });
      if (opt.newInstance && !allowsInstances(url)) return false;
      if (opt.instanceId && (!x || x.url !== url)) return false;
      if (!x && entries.length >= 4) { o.announce(U.value('limit')); return false; }
      if (!current) scroll = w.scrollY;
      returnFocus = source || d.activeElement;
      if (!x) {
        var frame = document.createElement('iframe'); frame.src = url;
        if (w.RTGMedia && w.RTGMedia.kader) w.RTGMedia.kader(frame);
        frame.className = 'wd-app-frame'; frame.title = name; frame.dataset.desktopApp = url;
        if (allowsInstances(url)) frame.dataset.widgetInstanceScope = 'widget-' + w.crypto.randomUUID();
        var number = ++serial;
        x = { id: 'widget-' + number, number: number, name: name, frame: frame, url: url, ready: false, dirty: false };
        frame.dataset.widgetInstance = x.id; entries.push(x);
        frame.addEventListener('load', function () { ready(x); }); frame.addEventListener('error', function () { failed(x); });
        o.surface.appendChild(frame); x.timer = setTimeout(function () { failed(x); }, 15000);
      }
      current = x; tools.open = false; title.textContent = x.currentTitle || name; directNaar(url, true); retry.hidden = true;
      U.copy(notice, 'frameLoading'); notice.hidden = x.ready;
      entries.forEach(function (entry) { entry.frame.hidden = entry !== x; });
      o.home.hidden = true; o.favorites.hidden = false; o.surface.hidden = false; o.root.classList.add('wd-expanded');
      drawDeck(); deck.scrollIntoView({ block: 'start', behavior: 'instant' }); title.focus({ preventScroll: true }); refreshEdge(); return true;
    }
    function controls(container, collect) {
      if (!current) return false;
      container.appendChild(U.button('collapse', collapse, 'rtg-adaptive-sheet-action'));
      var scope = active(); if (!scope) return true;
      var A = scope.win.RTGAdaptief, items = A && A.voorNu ? A.voorNu() : [];
      if (items.length && scope.win.RTGAdaptiefBalkKnoppen) {
        var buttons = scope.win.RTGAdaptiefBalkKnoppen({ items: function () { return A.voorNu(); }, titel: function () { return A.context().titel; } });
        items.forEach(function (item) { var b = U.el('button', 'rtg-adaptive-sheet-action', item.naam); b.type = 'button';
          b.dataset.rtgAdaptiveControl = 'app';
          /* Dit is bediening van het geopende werkblad, niet van de
             wereldpagina eromheen. Bewaar die eigenaar ook in de Edge-kloon. */
          b.dataset.rtgAdaptiveFrame = 'true';
          b.dataset.rtgAdaptiveSource = 'desktop-item:' + item.id; b.dataset.rtgAdaptiveRoute = 'true';
          b.onclick = function () { var now = active(); if (!now || now.doc !== scope.doc) return;
            var latest = A.voorNu().find(function (i) { return i.id === item.id; });
            if (latest) { w.RTGAdaptiveEdge.setDeck('home'); w.RTGAdaptiveEdge.setState('dock'); buttons.voer(latest); } }; container.appendChild(b); });
      }
      collect(scope.doc, true, items).forEach(function (source) {
        var el = source.el, b = U.el('button', 'rtg-adaptive-sheet-action', el.getAttribute('aria-label') || el.textContent.trim());
        b.type = 'button'; b.dataset.rtgAdaptiveControl = 'app'; b.dataset.rtgAdaptiveFrame = 'true';
        b.dataset.desktopSource = el.id || ''; b.dataset.rtgAdaptiveSource = 'desktop-control:' +
          (el.id || el.getAttribute('aria-label') || el.textContent.trim());
        if (el.tagName === 'A' && el.getAttribute('href')) b.dataset.rtgAdaptiveRoute = 'true';
        b.disabled = el.disabled || el.getAttribute('aria-disabled') === 'true';
        b.onclick = function () {
          var now = active(); if (!now || now.doc !== scope.doc) return;
          if (!collect(scope.doc, true, items).some(function (s) { return s.el === el; }) || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
          w.RTGAdaptiveEdge.setDeck('home'); w.RTGAdaptiveEdge.setState('dock'); el.click();
        }; container.appendChild(b);
      }); return true;
    }
    function actions() {
      var scope = active(), out = [], seen = new Set();
      if (!scope) return out;
      Array.prototype.forEach.call(scope.doc.querySelectorAll('[data-ds-actie]'), function (el) {
        if (!el.matches('button,a[href]') || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
        var id = el.getAttribute('data-ds-actie-id') || el.id || '';
        var label = el.getAttribute('data-ds-actie') || el.getAttribute('aria-label') || el.textContent.trim();
        var key = id || label.toLowerCase();
        if (!label || seen.has(key)) return;
        seen.add(key);
        out.push({ id: id, label: label, doe: function () {
          var actueel = active();
          if (!actueel || actueel.doc !== scope.doc || !el.isConnected || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
          el.click();
        } });
      });
      return out;
    }
    function prepare(action) {
      var afspraak = action && typeof action === 'object' && /^ag[a-f0-9]{8}$/.test(action.appointmentId || '');
      if (afspraak) {
        if (!current || new URL(current.url, w.location.origin).pathname !== '/apps/agenda.html') return;
        current.action = action;
        if (!current.ready || !w.RTGIdentityRuntime().authenticated()) return;
        var agenda = current.frame.contentWindow.RTGAgenda;
        if (agenda && agenda.hervat) { current.action = null; agenda.hervat(action.appointmentId); } return;
      }
      var file = action && typeof action === 'object' && /^b[a-f0-9]{12}$/.test(action.fileId || '');
      if (file) {
        if (!current || new URL(current.url, w.location.origin).pathname !== '/apps/bestanden.html') return;
        current.action = action;
        if (!current.ready || !w.RTGIdentityRuntime().authenticated()) return;
        var paneel = current.frame.contentWindow.RTGBestandenPaneel;
        if (paneel && paneel.hervat) { current.action = null; paneel.hervat(action.fileId); } return;
      }
      var note = action && typeof action === 'object' && /^nt[a-f0-9]{8}$/.test(action.noteId || '');
      if (!current || (!note && action !== 'newList') || new URL(current.url, w.location.origin).pathname !== '/apps/notities.html') return;
      current.action = action;
      if (!current.ready || !w.RTGIdentityRuntime().authenticated()) return;
      if (note) {
        var app = current.frame.contentWindow.RTGNotities;
        if (app && app.hervat) { current.action = null; app.hervat(action.noteId); } return;
      }
      var source = current.frame.contentDocument.getElementById('nieuwLijst');
      if (source && !source.disabled) { current.action = null; source.click(); }
    }
    w.addEventListener('rtglang', function () {
      entries.forEach(function (x) { try { if (x.frame.contentWindow.RTGi18n) x.frame.contentWindow.RTGi18n.set(d.documentElement.lang, false); } catch (e) {} });
    });
    w.addEventListener('pagehide', function () { entries.forEach(function (x) { clearTimeout(x.timer); if (x.observer) x.observer.disconnect(); }); });
    w.addEventListener('storage', function (e) { if (e.key == null || e.key === 'rtg_member_token' || e.key === 'rtf_sessie') w.location.reload(); });
    w.addEventListener('rtf-session-changed', function () { w.location.reload(); });
    return { open: open, collapse: collapse, active: active, controls: controls, actions: actions,
      instances: function () { return entries.map(function (x) { return { id: x.id, url: x.url, title: x.currentTitle || x.name,
        active: x === current, ready: x.ready, unsavedInput: x.dirty }; }); },
      prepare: prepare, isOpen: function () { return !!current; } };
  };
})(window, document);
