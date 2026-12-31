/* Native owner surface shared by Edge worlds and live widgets. No proxy data,
   credentials, automatic mutations or invented lifecycle acknowledgements. */
(function (w, d) {
  'use strict';
  if (w.RTGWidgetOwner) return;
  var mounted = new Set();
  function target(app) {
    if (!app || !app.owner || !app.owner.capability || !app.connection || app.connection.kind !== 'owner-surface') return null;
    try {
      var u = new URL(app.connection.url, w.location.origin);
      if (app.connection.url !== app.url || u.origin !== w.location.origin || !/^\/apps\/[a-z0-9_/-]+\.html$/.test(u.pathname)) return null;
      return u;
    } catch (e) { return null; }
  }
  function budget() { return w.navigator && w.navigator.deviceMemory <= 2 ? 1 : 2; }
  function create(app, root) {
    var url = target(app), frame = null, dead = false;
    if (!url) throw new Error('widget-owner-invalid');
    if (!url.search && !url.hash && w.location.pathname === url.pathname) url = new URL(w.location.href);
    var required = app.connection.requires || [], context = null;
    if (required.some(function (key) { return !url.searchParams.get(key); })) {
      var label = d.createElement('label'); label.textContent = 'Link naar uw gekozen app';
      context = d.createElement('input'); context.type = 'url'; context.autocomplete = 'off';
      context.placeholder = w.location.origin + app.url + '?app=…'; label.appendChild(context); root.appendChild(label);
    }
    root.dataset.widgetConnection = 'owner-surface'; root.dataset.state = 'idle';
    var tools = d.createElement('div'), status = d.createElement('p');
    tools.className = 'wd-owner-tools'; status.className = 'wd-owner-status'; status.setAttribute('role', 'status');
    function button(text, fn) { var b = d.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', fn); tools.appendChild(b); return b; }
    function close() {
      if (frame) frame.remove(); frame = null; mounted.delete(api);
      root.dataset.state = 'idle'; root.removeAttribute('data-owner-expanded');
      start.hidden = false; end.hidden = true; expand.hidden = true; expand.setAttribute('aria-pressed', 'false');
    }
    function open() {
      if (dead) return;
      if (frame) { frame.focus(); return; }
      if (context) {
        try { var chosen = new URL(context.value, w.location.origin);
          if (chosen.origin !== url.origin || chosen.pathname !== url.pathname || required.some(function (key) { return !chosen.searchParams.get(key); })) throw new Error('context');
          url = chosen;
        } catch (e) { status.textContent = 'Open uw gekozen app vanuit de App Store en gebruik de link van die app.'; return; }
      }
      if (mounted.size >= budget()) { status.textContent = 'Sluit eerst een geopende widget. Uw werk blijft daar behouden.'; return; }
      url.searchParams.set('embed', '1');
      frame = d.createElement('iframe'); frame.className = 'wd-owner-frame'; frame.title = app.name;
      frame.setAttribute('allow', 'microphone; camera; fullscreen');
      if (w.RTGMedia && w.RTGMedia.kader) w.RTGMedia.kader(frame);
      frame.src = url.pathname + url.search + url.hash;
      // Do not infer success, permission, save or readiness from iframe load.
      frame.addEventListener('load', function () { if (!dead && frame) { root.dataset.state = 'owner'; status.textContent = 'Bewaar uw wijzigingen voordat u dit werkvlak sluit.'; } });
      frame.addEventListener('error', function () { status.textContent = 'De app kon niet laden. Sluit deze widget om opnieuw te openen.'; });
      mounted.add(api); root.dataset.state = 'opening'; status.textContent = 'App openen…';
      root.appendChild(frame); start.hidden = true; end.hidden = false; expand.hidden = false;
    }
    var start = button('Werk in ' + app.name, open);
    var expand = button('Vergroot werkvlak', function () { var large = root.toggleAttribute('data-owner-expanded'); expand.setAttribute('aria-pressed', String(large)); });
    expand.setAttribute('aria-pressed', 'false'); expand.hidden = true;
    var end = button('Sluit werkvlak', function () {
      if (!w.confirm('Sluit dit werkvlak? Bewaar uw werk eerst in de app. Niet-opgeslagen invoer kan verloren gaan.')) return;
      close(); status.textContent = 'Werkvlak gesloten.'; start.focus();
    }); end.hidden = true;
    status.textContent = 'Open uw eigen werk, hier binnen bereik.';
    root.append(tools, status);
    function storage(e) { if (e.key === null || /(?:token|sessie|session)/i.test(e.key || '')) reset(); }
    function reset() { close(); status.textContent = 'Sessie gewijzigd. Open de app opnieuw met uw huidige toegang.'; }
    w.addEventListener('storage', storage); w.addEventListener('rtf-session-changed', reset);
    var api = { open: open, hold: function (text) { status.textContent = text; }, active: function () { return !!frame; }, destroy: function () {
      dead = true; close(); w.removeEventListener('storage', storage); w.removeEventListener('rtf-session-changed', reset);
    } };
    return api;
  }
  w.RTGWidgetOwner = { supports: function (app) { return !!target(app); }, create: create };
})(window, document);
