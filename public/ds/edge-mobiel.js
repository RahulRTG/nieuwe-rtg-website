/* Eén mobiel werkvlak, vaste toegang tot widgets en dezelfde gespreksowner. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  R.edgeMobiel = function (root, werelden, knop) {
    var bar = R.hulp.el('nav', 'ds-edgewerk__mobiel', { 'aria-label': 'Edge onderdelen' });
    var buttons = {}, gekozen = 'wereld';
    function kies(id) {
      gekozen = id; root.dataset.mobielVlak = id;
      Object.keys(buttons).forEach(function (k) { buttons[k].setAttribute('aria-pressed', String(k === id)); });
      werelden.zichtbaar(id === 'wereld');
    }
    [['wereld', 'Werelden'], ['widgets', 'Widgets'], ['gesprek', 'Rahul & contacten']].forEach(function (x) {
      var b = knop('Toon ' + x[1], x[1], function () { kies(x[0]); }); buttons[x[0]] = b; bar.appendChild(b);
    });
    root.appendChild(bar); kies(gekozen);
    return { kies: kies, reset: function () { kies('wereld'); } };
  };
})(window, document);
