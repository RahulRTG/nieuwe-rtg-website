/* Alleen een weergavevoorkeur, nooit persoonlijke context of bevoegdheden. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs, standen = ['licht', 'donker', 'bordeaux'], sleutel = 'rtg.ds.weergave';
  if (!R) return;
  function pas(stand) {
    if (standen.indexOf(stand) < 0) return;
    d.documentElement.dataset.dsWeergave = stand;
    if (d.body) d.body.dataset.dsWeergave = stand;
    w.dispatchEvent(new CustomEvent('rtg-weergave', { detail: { stand: stand } }));
  }
  function herstel() {
    try { pas(w.localStorage.getItem(sleutel)); } catch (e) { /* privébrowser */ }
  }
  herstel();
  if (!d.body) d.addEventListener('DOMContentLoaded', herstel, { once: true });
  w.addEventListener('storage', function (e) { if (e.key === sleutel) pas(e.newValue); });
  R.weergave = {
    zet: function (stand) {
      pas(stand);
      if (standen.indexOf(stand) >= 0) try { w.localStorage.setItem(sleutel, stand); } catch (e) { /* sessie blijft bruikbaar */ }
    },
    open: function () {
      var D = R.edge.delen;
      var lijst = D.lijst(standen.map(function (stand) {
        return { label: { licht: 'Licht', donker: 'Donker', bordeaux: 'RTG Bordeaux' }[stand],
          doe: function () { R.weergave.zet(stand); } };
      }));
      Array.prototype.forEach.call(lijst.querySelectorAll('button'), function (knop, i) {
        knop.setAttribute('aria-pressed', String(d.documentElement.dataset.dsWeergave === standen[i]));
      });
      D.openBlad('Weergave', d.activeElement, lijst);
    }
  };
}(window, document));
