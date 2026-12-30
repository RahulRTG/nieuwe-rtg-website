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
