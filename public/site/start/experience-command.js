(function (w, d) {
  'use strict';
  var dialog = d.getElementById('commandDialog');
  if (!dialog) {
    dialog = d.createElement('dialog'); dialog.id = 'commandDialog';
    dialog.setAttribute('aria-labelledby', 'commandTitle');
    dialog.innerHTML = '<form method="dialog" class="command-head"><label for="commandSearch"><span id="commandTitle"></span><input type="search" id="commandSearch" autocomplete="off"></label><button type="button"></button></form><p class="command-hint"></p><div id="commandResults"></div><p id="commandEmpty" hidden></p>';
    d.body.append(dialog);
  }
  dialog.classList.add('ds-reiszoeker'); dialog.dataset.publicWorld = 'living';
  dialog.classList.remove('command-dialog');
  dialog.querySelector('.command-head').className = 'ds-reiszoeker__kop';
  dialog.querySelector('.command-hint').className = 'ds-reiszoeker__hint';
  var input = d.getElementById('commandSearch');
  var results = d.getElementById('commandResults');
  var empty = d.getElementById('commandEmpty');
  results.className = 'ds-reiszoeker__resultaten'; empty.className = 'ds-reiszoeker__leeg';
  var close = dialog.querySelector('button'), returnTo, restoreFocus = true, latest;
  close.type = 'button'; close.addEventListener('click', function () { dialog.close(); });
  results.removeAttribute('role'); results.removeAttribute('aria-label');
  empty.setAttribute('role', 'status');
  function text(nl, en) { return w.RTGi18n && w.RTGi18n.lang === 'en' ? en : nl; }
  function labels() {
    d.getElementById('commandTitle').textContent = text('Waar wilt u naartoe?', 'Where would you like to go?');
    input.placeholder = text('Zoek reizen, passen, planning…', 'Search travel, passes, planning…');
    close.textContent = text('Sluiten', 'Close'); close.setAttribute('aria-label', close.textContent);
    dialog.querySelector('.ds-reiszoeker__hint').textContent = text('Zoek in de website en de bestaande app. Uw zoekopdracht blijft op dit apparaat.', 'Search the website and existing app. Your search stays on this device.');
    empty.textContent = text('Geen onderdeel gevonden. Probeer een ander woord.', 'No match found. Try another word.');
  }
  var locale = d.documentElement.lang || undefined;
  var entries = [];
  var fixed = [
    { name: 'Hoe RTG verbindt', group: 'Platform', copy: 'Volg een handeling van gebruiker naar partner en organisatie.', href: '#verbinding' },
    { name: 'RTG Graph', group: 'Platform', copy: 'Bekijk welke onderdelen rond een onderwerp samenkomen.', href: '#graph' },
    { name: 'Explore RTG', group: 'Platform', copy: 'Verken de vier werelden en hun actuele onderdelen.', href: '#explore' },
    { name: 'Organisatie', group: 'Ingang', copy: 'Bekijk RTG Werk OS voor organisaties.', href: '#platform', role: 'organisatie' },
    { name: 'Partner', group: 'Ingang', copy: 'Bekijk de zaakomgeving voor partners.', href: '#platform', role: 'partner' },
    { name: 'Gebruiker', group: 'Ingang', copy: 'Bekijk RTG OS voor dagelijks gebruik.', href: '#platform', role: 'gebruiker' }
  ];

  function appUrl(path) {
    var base = d.querySelector('meta[name="rtg-app-base"]');
    var root = new URL(base && base.content ? base.content : 'https://app.rahultravelgroup.com/', d.baseURI).href;
    return new URL(path.replace(/^\//, ''), root).href;
  }

  function build(data) {
    latest = data; labels(); entries = [];
    var seen = new Set();
    d.querySelectorAll('[data-room] > div > a:not([data-app-truth-link]), [data-app-truth-pass-name], .pp-detail-shell .wd-people a, .pp-detail-shell .wd-favorites a, .pp-detail-shell .wd-library a').forEach(function (link) {
      if (seen.has(link.href)) return; seen.add(link.href);
      var article = link.closest('[data-room]');
      entries.push({ name: link.textContent.trim(), group: 'Website', copy: text('Bekijk het verhaal en de mogelijkheden.', 'Explore the story and possibilities.'), href: link.href, search: article ? article.textContent : link.textContent });
    });
    fixed.filter(function (entry) { return d.querySelector(entry.href); }).forEach(function (entry) { entries.push(entry); });
    Object.keys((data && data.worlds) || {}).sort(function (a, b) { return (a === 'travel' ? -1 : b === 'travel' ? 1 : 0); }).forEach(function (id) {
      var world = data.worlds[id];
      entries.push({ name: world.name, group: text('In de app', 'In the app'), copy: text('Open deze wereld in de app.', 'Open this world in the app.'), href: appUrl(world.publicRoute), world: id, search: world.publicRoute });
      var tools = (world.groups || []).flatMap(function (group) { return group.apps; }).concat(world.tools);
      tools.forEach(function (tool) {
        if (!tool.route || seen.has(tool.route)) return; seen.add(tool.route);
        entries.push({ name: tool.name, group: world.name, copy: text('Open dit bestaande onderdeel in de app.', 'Open this existing feature in the app.'), href: appUrl(tool.route), world: id, search: [tool.summary, tool.route].concat(tool.actions || []).join(' ') });
      });
    });
    render(input.value);
  }

  function match(entry, query) {
    var text = (entry.name + ' ' + entry.group + ' ' + entry.copy + ' ' + (entry.search || '')).toLocaleLowerCase(locale);
    return !query || text.indexOf(query) > -1;
  }

  function activate(entry, event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    restoreFocus = false;
    if (entry.role && w.RTGPlatformExperience) w.RTGPlatformExperience.select(entry.role, { scroll: false });
    if (entry.world) {
      var worldButton = d.querySelector('[data-explore-world="' + entry.world + '"]');
      if (worldButton && entry.href === '#explore') worldButton.click();
    }
    var targetUrl = new URL(entry.href, d.baseURI);
    if (targetUrl.origin === w.location.origin && targetUrl.pathname === w.location.pathname && targetUrl.hash) {
      event.preventDefault();
      dialog.close();
      var target = d.getElementById(decodeURIComponent(targetUrl.hash.slice(1)));
      if (w.RTGPublicApp) w.RTGPublicApp.open(targetUrl.hash.slice(1));
      else if (target) { target.scrollIntoView({ block: 'start' }); if (!target.hasAttribute('tabindex')) target.tabIndex = -1; target.focus({ preventScroll: true }); }
    } else dialog.close();
  }

  function render(value) {
    var query = String(value || '').trim().toLocaleLowerCase(locale);
    function rank(entry) { var name = entry.name.toLocaleLowerCase(locale); return name === query ? 0 : name.indexOf(query) > -1 ? 1 : entry.group.toLocaleLowerCase(locale).indexOf(query) > -1 ? 2 : 3; }
    var found = entries.filter(function (entry) { return match(entry, query); }).sort(function (a, b) { return rank(a) - rank(b); }).slice(0, 12);
    results.replaceChildren();
    found.forEach(function (entry) {
      var link = d.createElement('a');
      link.className = 'ds-reiszoeker__resultaat'; link.href = entry.href;
      var name = d.createElement('strong'); name.textContent = entry.name;
      var group = d.createElement('span'); group.textContent = entry.group;
      var copy = d.createElement('small'); copy.textContent = entry.copy;
      link.append(name, group, copy);
      link.addEventListener('click', function (event) { activate(entry, event); });
      results.appendChild(link);
    });
    empty.hidden = found.length > 0;
  }

  function open() {
    if (d.querySelector('dialog[open]') && !dialog.open) return;
    if (dialog.open) { input.focus(); return; }
    if (w.RTGAdaptiveEdge) w.RTGAdaptiveEdge.setState('dock','activate');
    returnTo = d.activeElement; restoreFocus = true; input.value = ''; build(w.RTGWebsiteTruth || latest);
    if (!dialog.open) dialog.showModal(); input.focus();
  }

  d.querySelectorAll('[data-command-open]').forEach(function (button) { button.addEventListener('click', open); });
  input.addEventListener('input', function () { render(input.value); });
  input.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowDown') { var first = results.querySelector('a'); if (first) { event.preventDefault(); first.focus(); } }
  });
  dialog.querySelector('form').addEventListener('submit', function (event) { event.preventDefault(); var first = results.querySelector('a'); if (first) first.click(); });
  dialog.addEventListener('close', function () { if (restoreFocus && returnTo && returnTo.isConnected) returnTo.focus({ preventScroll: true }); });
  d.addEventListener('keydown', function (event) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase(locale) === 'k') { event.preventDefault(); event.stopImmediatePropagation(); open(); }
    else if (event.key === 'Escape' && dialog.open) { event.preventDefault(); event.stopImmediatePropagation(); dialog.close(); }
  }, true);
  dialog.addEventListener('click', function (event) { if (event.target === dialog) { var rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close(); } });
  w.addEventListener('rtg-website-truth', function (event) { build(event.detail); });
  w.addEventListener('rtglang', function () { build(w.RTGWebsiteTruth || latest); });
  build(w.RTGWebsiteTruth || null);
  w.RTGCommand = { open: open };
}(window, document));
