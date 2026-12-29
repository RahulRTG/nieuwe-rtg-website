/* Same-origin legacy app surface. No copied forms, new authentication or
   postMessage authority. The original app and backend execute every action. */
(function (w, d) {
  'use strict';
  w.RTGDesktopFrameHost = function (o) {
    var U = w.RTGDesktopUI, entries = [], current = null, returnFocus = null, scroll = 0, serial = 0;
    var deck = U.el('nav', 'wd-filters wd-workpieces'); deck.setAttribute('aria-label', U.value('workpieces'));
    deck.dataset.widgetInstances = ''; deck.hidden = true; o.root.insertBefore(deck, o.home);
    function drawDeck() {
      deck.textContent = ''; deck.hidden = !entries.length;
      o.root.classList.toggle('wd-has-workpieces', !!entries.length);
      entries.forEach(function (x) {
        var b = U.el('button', 'wd-text-button', (x.currentTitle || x.name) + ' · ' + x.number);
        b.type = 'button'; b.dataset.widgetInstance = x.id;
        b.setAttribute('aria-pressed', String(current === x));
        b.onclick = function () { open(x.url, x.name, b, { instanceId: x.id }); };
        deck.appendChild(b);
      });
    }
    var head = U.el('header', 'wd-focus-head'), title = U.el('h2'); title.tabIndex = -1;
    var back = U.button('collapseShort', collapse, 'wd-text-button'); back.setAttribute('aria-label', U.value('collapse'));
    head.appendChild(title); head.appendChild(back);
    var tools = U.el('details', 'wd-focus-tools'), summary = U.copy(U.el('summary'), 'workpieceActions');
    var menu = U.el('div', 'wd-focus-menu'); tools.append(summary, menu); head.appendChild(tools);
    var another = U.button('newWorkpiece', function () {
      if (current) open(current.url, current.name, d.activeElement, { newInstance: true });
    }, 'wd-text-button'); menu.appendChild(another);
    menu.appendChild(U.button('close', close, 'wd-text-button')); o.surface.appendChild(head);
    var notice = U.el('p', 'wd-frame-notice'); notice.setAttribute('role', 'status'); o.surface.appendChild(notice);
    var direct = null;
    function directNaar(url, verborgen) {
      var directLink = document.createElement('a'); directLink.className = 'wd-direct'; directLink.href = url;
      U.copy(directLink, 'direct'); directLink.hidden = verborgen;
      if (direct) direct.replaceWith(directLink); else o.surface.appendChild(directLink);
      direct = directLink;
    }
    directNaar('#', true);
    var retry = U.button('retry', function () { if (!current) return; var x = current; x.ready = false;
      clearTimeout(x.timer); U.copy(notice, 'frameLoading'); retry.hidden = true; direct.hidden = true;
      x.frame.contentWindow.location.replace(x.url); x.timer = setTimeout(function () { failed(x); }, 15000); }, 'wd-frame-retry');
    retry.hidden = true; o.surface.appendChild(retry);
    function refreshEdge() {
      another.hidden = !current || !allowsInstances(current.url);
      var id = w.RTGWorldIdentity, scope = active(), url = scope && scope.win.location.href;
      var world = id && current && id.classify(url && url !== 'about:blank' ? url : current.url);
      if (world && id.VALUES.includes(world)) d.body.setAttribute('data-rtg-frame-world', world);
      else d.body.removeAttribute('data-rtg-frame-world');
      if (id && id.syncPalette) id.syncPalette(d);
      if (w.RTGAdaptiveEdge && d.body.dataset.rtgAdaptiveState === 'expanded') w.RTGAdaptiveEdge.setState('expanded');
    }
    function allowsInstances(url) {
      // Meer apps volgen pas na hun opslag- en mutatieproef. Een tweede
      // iframe alleen bewijst niet dat hun oude opslagsleutels gescheiden zijn.
      return new URL(url, w.location.origin).pathname === '/apps/notities.html';
    }
    function active() {
      if (!current || o.surface.hidden) return null;
      try {
        var doc = current.frame.contentDocument;
        if (!doc || current.frame.contentWindow.location.origin !== w.location.origin) return null;
        return { doc: doc, win: current.frame.contentWindow };
      } catch (e) { return null; }
    }
    function collapse() {
      tools.open = false;
      if (current) {
        var id = new URL(current.url, w.location.origin).pathname.slice(6).replace(/\.html/g, '').replace(/[^a-z0-9]+/g, '-');
        /* Alle widgets, niet alleen deze: een notitie met een datum maakt ook een afspraak. */
        d.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: id, alle: true } }));
        /* De widget tekent zich opnieuw; de knop waar u vandaan kwam is dan een andere. */
        if (!returnFocus || !returnFocus.isConnected) returnFocus = o.favorites.querySelector('[data-widget="' + id + '"] .wd-widget-open');
      }
      current = null; o.surface.hidden = true; o.home.hidden = false; o.favorites.hidden = false;
      o.root.classList.remove('wd-expanded'); entries.forEach(function (x) { x.frame.hidden = true; });
      drawDeck(); refreshEdge(); w.scrollTo({ top: scroll, behavior: 'instant' });
      if (returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
    }
    function close() {
      if (!current || current.dirty && !w.confirm(U.value('discard'))) return;
      var x = current; collapse(); if (x.observer) x.observer.disconnect(); clearTimeout(x.timer);
      x.frame.remove(); entries.splice(entries.indexOf(x), 1); drawDeck();
    }
    function ready(x) {
      clearTimeout(x.timer); if (x.observer) x.observer.disconnect();
      try {
        var doc = x.frame.contentDocument, win = x.frame.contentWindow;
        if (!doc || win.location.origin !== w.location.origin) throw new Error('unavailable');
        // Een blad kan naar een andere app navigeren: titel en herstel volgen
        // die werkelijke bestemming, zodat Agenda niet Food Court blijft heten.
        function naam() {
          var actual = win.location.pathname + win.location.search + win.location.hash;
          if (o.paths.has(win.location.pathname) && actual !== x.url) {
            x.url = actual; x.currentTitle = doc.title; x.frame.title = doc.title;
            x.frame.dataset.desktopApp = actual;
            if (current === x) { title.textContent = doc.title; directNaar(actual, true); } drawDeck();
          }
          var next = String(doc.title || x.name).slice(0, 100);
          if (next === x.currentTitle) return;
          x.currentTitle = next; x.frame.title = next;
          if (current === x) title.textContent = next;
          drawDeck();
        }
        naam();
        doc.body.classList.add('rtg-edge-embed');
        if (w.RTGAdaptiveEdgeClaim) w.RTGAdaptiveEdgeClaim.claim(doc, win);
        doc.addEventListener('input', function () { x.dirty = true; });
        doc.addEventListener('rtg-widget-changed', function (e) {
          var id = e.detail && e.detail.id;
          if (typeof id === 'string' && w.RTGWidgetData && w.RTGWidgetData.supports(id))
            d.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: id } }));
        });
        doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !doc.querySelector('dialog[open]')) collapse(); });
        x.observer = new MutationObserver(function () { naam(); if (current === x) refreshEdge(); });
        x.observer.observe(doc.body, { subtree: true, childList: true, attributes: true,
          attributeFilter: ['disabled', 'hidden', 'aria-disabled', 'aria-selected'] });
        var titleNode = doc.querySelector('title');
        if (titleNode) x.observer.observe(titleNode, { childList: true, subtree: true, characterData: true });
        if (win.RTGi18n && win.document.documentElement.lang !== d.documentElement.lang) win.RTGi18n.set(d.documentElement.lang, false);
        x.ready = true; if (current === x) { notice.hidden = true; direct.hidden = true; retry.hidden = true; refreshEdge(); prepare(x.action); }
      } catch (e) { failed(x); }
    }
    function failed(x) {
      if (current !== x) return; U.copy(notice, 'frameError'); notice.hidden = false;
