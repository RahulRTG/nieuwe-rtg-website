/* Eén ingang, bestaande eigenaren. De Edge is geen bevoegdheids- of apphost. */
(function (w, d) {
  'use strict';
  if (w.RTGPersonalCommand) return;
  function publiceerCommand(api) { w.RTGPersonalCommand = Object.freeze(api); }
  if (d.documentElement.hasAttribute('data-ds')) {
    publiceerCommand({ open: function () {
      if (w.RTGDs && w.RTGDs.edge) w.RTGDs.edge.openMenu(d.activeElement);
    } });
    return;
  }
  var root, dialog, input, list, status, target, count, more, returnFocus, limit = 12, toolbar, worlds;
  function el(tag, cls, text) { var n = d.createElement(tag); n.className = cls || ''; if (text) n.textContent = text; return n; }
  function button(text, action, cls) { var b = el('button', cls || 'ds-edge-command__button', text); b.type = 'button'; b.onclick = action; return b; }
  function command() { return w.RTGCommand && w.RTGCommand.actief && w.RTGCommand.actief() ? w.RTGCommand : null; }
  function tell(text) { status.textContent = text || ''; }
  function result(r) {
    if (r === false || (r && r.ok === false)) { tell(r.reason === 'edge-occupied' ? 'Uw Edge-scherm is bezet. Wissel de schermen of sluit die taak eerst.' : r.reason || 'Dit onderdeel kon niet worden geopend.'); return false; }
    return true;
  }
  function close() { if (dialog && dialog.open) dialog.close(); if (returnFocus && returnFocus.isConnected) returnFocus.focus(); }
  function choose(row) {
    var D = w.RTGEdgeDirectory;
    if (!D) return tell('De functiegids is nog niet beschikbaar. Probeer opnieuw.');
    try { if (result(D.open(row.id, target.value, input.value))) close(); }
    catch (e) { tell('Openen is niet gelukt. Uw andere werk blijft staan. Probeer opnieuw.'); }
  }
  function search() {
    list.textContent = ''; tell('');
    var rows = w.RTGEdgeDirectory ? w.RTGEdgeDirectory.search(input.value) : [];
    count.textContent = rows.length + ' onderdelen';
    worlds.replaceChildren(); worlds.hidden = !!input.value.trim();
    if (!worlds.hidden) {
      if (w.RTGEdgeNavigation) rows = w.RTGEdgeNavigation.worlds(worlds, rows, choose);
    }
    if (!rows.length) list.append(el('p', '', 'Geen passend onderdeel gevonden. Probeer een andere naam, of vraag Rahul.'));
    rows.slice(0, limit).forEach(function (row) {
      var b = button('', function () { choose(row); }, 'ds-edge-command__result');
      b.dataset.edgeResult = row.id; b.append(el('span', '', row.name), el('small', '', row.world));
      list.append(b);
    });
    more.hidden = rows.length <= limit;
  }
  function open(query) {
    if (!command()) { if (w.RTGSprong) w.RTGSprong.open(); return; }
    if (!root) mount();
    returnFocus = d.activeElement;
    input.value = query || ''; target.value = 'main'; limit = 12; search();
    if (!dialog.open) dialog.showModal();
    input.focus();
    var D = w.RTGEdgeDirectory;
    if (D && D.ready) {
      dialog.setAttribute('aria-busy', 'true');
      D.ready().then(function () { if (dialog.open) search(); }).catch(function () { if (dialog.open) tell('De volledige applijst kon niet worden geladen. Open het commandocentrum opnieuw om te proberen.'); }).finally(function () { dialog.setAttribute('aria-busy', 'false'); });
    }
  }
  function settings() { var b = d.getElementById('osCcBtn'); if (b) { close(); b.click(); } else open('instellingen'); }
  function personal() {
    var host = d.getElementById('rtgCommand'), owner = host && host.__rtgSecondScreen;
    if (!owner) return tell('Uw ruimte is nog niet beschikbaar. Probeer opnieuw.');
    close(); owner.setState('panel');
  }
  function rahul() { close(); if (w.RTGAdaptiveEdge) return w.RTGAdaptiveEdge.openView('rahul'); var C = command(); if (C) C.rahul(); }
  function surfaces() {
    if (!root) return;
    var C = command(), s = C && C.getSurfaceState && C.getSurfaceState();
    toolbar.hidden = !s || !s.edge;
    root.dataset.edgeOpen = String(!!(s && s.edge));
    var context = root.querySelector('.ds-edge-command__context span');
    if (context) context.textContent = s && s.main ? s.main.title : 'Alles op uw plek.';
    if (!s || !s.edge) return;
    toolbar.querySelector('strong').textContent = s.edge.title;
    toolbar.querySelector('[data-edge-expand]').textContent = s.expanded ? 'Verkleinen' : 'Vergroten';
    toolbar.querySelector('[data-edge-expand]').setAttribute('aria-expanded', String(s.expanded));
    toolbar.querySelector('[data-edge-swap]').disabled = !s.main;
  }
  function retireNavigation() {
    // Alleen de oude knoppenrij verdwijnt. De echte gesprek- en actielagen blijven leven.
    d.querySelectorAll('.rtg-adaptive-bar').forEach(function (n) {
      n.classList.remove('rtg-adaptive-bar'); n.classList.add('ds-edge-retired'); n.hidden = true;
      var host = n.closest('.rtg-adaptive-edge'); if (host) host.classList.add('ds-edge-retired-host');
    });
  }
  function mount() {
    if (root || !command()) return;
    root = el('section', 'ds-edge-command'); root.setAttribute('aria-label', 'RTG Edge');
    var nav = el('nav', 'ds-edge-command__nav'); nav.setAttribute('aria-label', 'Persoonlijk commandocentrum');
    var home = button('Home', function () { command().thuis(); });
    var find = button('Zoeken', function () { open(); }); find.setAttribute('aria-keyshortcuts', 'Control+k Meta+k');
    var lips = button('', function () { open(); }, 'ds-edge-command__lips');
    lips.innerHTML = w.RTGEdgeBrand.html(); lips.setAttribute('aria-label', 'Open persoonlijk commandocentrum'); lips.setAttribute('aria-haspopup', 'dialog');
    var screen = button('Tweede scherm', function () {
      var C = command(), s = C.getSurfaceState();
      if (s.edge) C.setEdgeExpanded(!s.expanded);
      else { open(); target.value = 'edge'; tell('Kies een app voor uw tweede scherm. Uw hoofdtaak blijft open.'); }
    });
    nav.append(home, find, lips, screen, button('Instellingen', settings));
    if (w.RTGEdgeNavigation) w.RTGEdgeNavigation.decorate(nav);
    root.append(nav);
    toolbar = el('div', 'ds-edge-command__toolbar'); toolbar.hidden = true;
    toolbar.append(el('span', 'ds-edge-command__caption', 'EDGE'), el('strong'));
    var swap = button('Wisselen', function () { result(command().swapSurfaces()); surfaces(); }); swap.dataset.edgeSwap = '';
    var expand = button('Vergroten', function () { var C = command(); C.setEdgeExpanded(!C.getSurfaceState().expanded); }); expand.dataset.edgeExpand = '';
    toolbar.append(swap, expand, button('Sluiten', function () {
      open(); tell('Sluit u het Edge-scherm? Niet-opgeslagen werk in die taak kan verloren gaan.');
      var yes = button('Taak sluiten', function () { command().closeEdge(); close(); }); list.replaceChildren(yes); more.hidden = true;
    })); root.prepend(toolbar);
    dialog = el('dialog', 'ds-edge-command__dialog'); dialog.setAttribute('aria-labelledby', 'edgeCommandTitle');
    var head = el('div', 'ds-edge-command__head'), heading = el('h2', '', 'Uw commandocentrum'); heading.id = 'edgeCommandTitle';
    head.append(heading, button('Sluiten', close)); dialog.append(head);
    input = el('input', 'ds-edge-command__search'); input.type = 'search'; input.placeholder = 'Zoek een app, handeling of instelling'; input.maxLength = 120; input.setAttribute('aria-label', 'Zoek alle RTG-functies');
    input.oninput = function () { limit = 12; search(); };
    target = el('select', 'ds-edge-command__target'); target.setAttribute('aria-label', 'Open resultaat op');
    [['main', 'Hoofdscherm'], ['edge', 'Edge-scherm']].forEach(function (r) { var opt = el('option', '', r[1]); opt.value = r[0]; target.append(opt); });
    var tools = el('div', 'ds-edge-command__tools');
    tools.append(target, button('Vraag Rahul', rahul), button('Acties op dit scherm', function () { close(); if (w.RTGAdaptiveEdge) w.RTGAdaptiveEdge.openView('now'); }), button('Berichten', function () { input.value = 'berichten'; search(); }),
      button('Deze taak in Edge', function () { if (result(command().pinCurrent())) close(); }), button('Uw ruimte', personal));
    worlds = el('section', 'ds-edge-command__results'); worlds.setAttribute('aria-label', 'Uw vier werelden');
    count = el('p', 'ds-edge-command__caption');
    list = el('div', 'ds-edge-command__results'); list.setAttribute('aria-label', 'Gevonden functies');
    more = button('Meer onderdelen', function () { limit += 24; search(); });
    status = el('p', 'ds-edge-command__status'); status.setAttribute('role', 'status');
    dialog.append(worlds, input, tools, status, count, list, more);
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    dialog.addEventListener('keydown', function (e) {
      var rows = Array.from(list.querySelectorAll('button'));
      if (e.target === input && e.key === 'Enter' && rows[0]) { e.preventDefault(); rows[0].click(); }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (e.target === input || rows.includes(e.target))) {
        e.preventDefault(); var i = rows.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1); (rows[i] || input).focus();
      }
    });
    d.body.append(root, dialog); retireNavigation(); surfaces();
    w.dispatchEvent(new w.CustomEvent('rtg-edge-command-ready'));
  }
  function sync() {
    if (command()) { mount(); surfaces(); return; }
    if (!root) return;
    close(); root.remove(); dialog.remove(); root = null;
    d.querySelectorAll('.ds-edge-retired-host').forEach(function (n) { n.classList.remove('ds-edge-retired-host'); });
    d.querySelectorAll('.ds-edge-retired').forEach(function (n) { n.classList.remove('ds-edge-retired'); n.classList.add('rtg-adaptive-bar'); n.hidden = false; });
  }
  function start() {
    var app = d.getElementById('app'); if (!app) return;
    new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ['class'] });
    w.addEventListener('rtg-command-surfacechange', sync);
    w.addEventListener('rtg-adaptive-ready', function () { if (root) { retireNavigation(); if(w.RTGEdgeNavigation)w.RTGEdgeNavigation.icons(root); } });
    d.addEventListener('keydown', function (e) { if (command() && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopImmediatePropagation(); open(); } }, true);
    sync();
  }
  publiceerCommand({ open: open });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})(window, document);
