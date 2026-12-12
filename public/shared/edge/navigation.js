/* Presentatie van de gedeelde Edge. Alle handelingen blijven bij hun eigenaar. */
(function (w, d) {
  'use strict';
  function decorate(nav) {
    if (nav.querySelector('.ds-edge-command__dock')) return;
    var dock = d.createElement('div'); dock.className = 'ds-edge-command__dock';
    var names = ['edgeHome', 'edgeSearch', null, 'edgeWorkspace', 'edgeSettings'];
    Array.from(nav.children).forEach(function (button, i) {
      if (names[i]) {
        var label = button.textContent;
        button.setAttribute('aria-label', label); button.title = label;
        button.textContent = ''; button.dataset.edgeIcon = names[i];
      }
      dock.append(button);
    });
    var signature = d.createElement('div'); signature.className = 'ds-edge-command__signature';
    signature.innerHTML = '<span>RTG</span><small>EDGE</small>';
    var context = d.createElement('div'); context.className = 'ds-edge-command__context';
    context.innerHTML = '<small>UW WERKRUIMTE</small><span>Alles op uw plek.</span>';
    nav.append(signature, dock, context); icons(nav);
  }
  function icons(nav) {
    nav.querySelectorAll('[data-edge-icon]').forEach(function (button) {
      if (button.querySelector('svg')) return;
      var path = (w.RTGEdgeIcons || {})[button.dataset.edgeIcon]; if (!path) return;
      var svg = d.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.4'); svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round'); svg.innerHTML = path; button.prepend(svg);
    });
  }
  function worlds(host, rows, choose) {
    var doors = Array.from(d.querySelectorAll('#rtgCommand .cmd-nav [data-url]'));
    var featured = rows.filter(function (row) { return row.kind === 'world' && doors.some(function (n) { return n.dataset.url === row.url; }); });
    var heading = d.createElement('h3'); heading.textContent = 'Uw vier werelden'; host.append(heading);
    featured.forEach(function (row) {
      var b = d.createElement('button'); b.type = 'button'; b.className = 'ds-edge-command__result';
      b.textContent = row.name; b.onclick = function () { choose(row); };
      b.dataset.edgeWorld = row.id; b.dataset.url = row.url;
      var source = doors.find(function (n) { return n.dataset.url === row.url; });
      var mark = source && source.querySelector('.cmd-glyf'); if (mark) b.prepend(mark.cloneNode(true));
      host.append(b);
    });
    return rows.filter(function (row) { return featured.indexOf(row) === -1; });
  }
  w.RTGEdgeNavigation = Object.freeze({ decorate: decorate, icons: icons, worlds: worlds });
})(window, document);
