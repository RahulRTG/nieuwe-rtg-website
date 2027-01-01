/* Eén mobiel werkvlak, vaste toegang tot widgets en dezelfde gespreksowner. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  R.edgeMobiel = function (root, werelden, knop) {
    var bar = R.hulp.el('nav', 'ds-edgewerk__mobiel', { 'aria-label': 'Edge onderdelen' });
    var buttons = {}, gekozen = 'widgets';
    var iconen = {
      wereld: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
      widgets: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
      gesprek: '<path d="M21 11a8 8 0 0 1-8 8H8l-5 3V11a9 9 0 0 1 18 0Z"/><path d="M8 10h8M8 14h5"/>'
    };
    function kies(id) {
      gekozen = id; root.dataset.mobielVlak = id;
      Object.keys(buttons).forEach(function (k) { buttons[k].setAttribute('aria-pressed', String(k === id)); });
      werelden.zichtbaar(id === 'wereld');
    }
    [['wereld', 'Werelden'], ['widgets', 'Widgets'], ['gesprek', 'Rahul & contacten']].forEach(function (x) {
      var b = knop('Toon ' + x[1], R.hulp.svg(iconen[x[0]]), function () { kies(x[0]); }); var label = R.hulp.el('span'); label.textContent = x[1]; b.appendChild(label); buttons[x[0]] = b; bar.appendChild(b);
    });
    root.appendChild(bar); kies(gekozen);
    return { kies: kies, reset: function () { kies('widgets'); } };
  };
})(window, document);
