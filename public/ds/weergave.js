/* Alleen een weergavevoorkeur, nooit persoonlijke context of bevoegdheden. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs, standen = ['licht', 'donker', 'bordeaux'], sleutel = 'rtg.ds.weergave', dichtheden = ['ruim', 'gebalanceerd', 'compact'], dichtheidsleutel = 'rtg.ds.dichtheid';
  if (!R) return;
  function browserKleur() {
    if (!d.body) return;
    var meta = d.querySelector('meta[name="theme-color"]'), kleur = w.getComputedStyle(d.body).backgroundColor;
    if (meta && kleur && kleur !== 'rgba(0, 0, 0, 0)' && meta.content !== kleur) meta.content = kleur;
  }
  function volgKleur() {
    var gepland = false, kijker = new MutationObserver(function () {
      if (gepland) return; gepland = true;
      w.requestAnimationFrame(function () { gepland = false; browserKleur(); });
    });
    kijker.observe(d.body, { attributes:true, attributeFilter:['class','data-rtg-palette'] });
    kijker.observe(d.documentElement, { attributes:true, attributeFilter:['data-ds-weergave','data-pas-thema'] });
    browserKleur();
  }
  if (d.body) volgKleur(); else d.addEventListener('DOMContentLoaded', volgKleur, { once:true });
  w.addEventListener('load', browserKleur);
  function pas(stand) {
    if (standen.indexOf(stand) < 0) return;
    d.documentElement.dataset.dsWeergave = stand;
    if (d.body) d.body.dataset.dsWeergave = stand;
    w.dispatchEvent(new CustomEvent('rtg-weergave', { detail: { stand: stand } }));
  }
  function pasDichtheid(waarde) {
    if (dichtheden.indexOf(waarde) < 0) return;
    d.documentElement.dataset.dsDichtheid = waarde;
    w.dispatchEvent(new CustomEvent('rtg-dichtheid', { detail: { waarde: waarde } }));
  }
  function herstel() {
    try { pas(w.localStorage.getItem(sleutel)); pasDichtheid(w.localStorage.getItem(dichtheidsleutel)); } catch (e) { /* privébrowser */ }
  }
  herstel();
  if (!d.body) d.addEventListener('DOMContentLoaded', herstel, { once: true });
  w.addEventListener('storage', function (e) { if (e.key === sleutel) pas(e.newValue); if (e.key === dichtheidsleutel) pasDichtheid(e.newValue || 'gebalanceerd'); });
  R.weergave = {
    menu: function (kop, meer) {
      var el = R.hulp.el, menu = el('details', 'ds-edgewerk__menu'), toggle = el('summary', '', { 'aria-label': 'Edge menu' });
      toggle.innerHTML = R.hulp.svg(R.hulp.ICONEN.menu);
      var paneel = el('div', 'ds-edgewerk__instellingen', { 'aria-label': 'Edge instellingen' });
      Array.prototype.forEach.call(kop.querySelectorAll('select'), function (select) {
        var label = el('label'), tekst = el('span'); tekst.textContent = select.getAttribute('aria-label'); label.append(tekst, select); paneel.appendChild(label);
      });
      meer.textContent = 'Meer mogelijkheden'; meer.setAttribute('aria-label', 'Meer mogelijkheden');
      meer.addEventListener('click', function () { menu.open = false; }); paneel.appendChild(meer);
      menu.append(toggle, paneel); kop.appendChild(menu);
      d.addEventListener('click', function (e) { if (menu.open && !menu.contains(e.target)) menu.open = false; });
    },
    dichtheidskeuze: function (host) {
      var keuze = R.hulp.el('select', 'ds-edgewerk__dichtheid', { 'aria-label': 'Informatiedichtheid' });
      dichtheden.forEach(function (waarde) { var optie = R.hulp.el('option', '', { value: waarde }); optie.textContent = { ruim: 'Ruim', gebalanceerd: 'Gebalanceerd', compact: 'Compact' }[waarde]; keuze.appendChild(optie); });
      function toon() { keuze.value = d.documentElement.dataset.dsDichtheid || 'gebalanceerd'; }
      toon(); w.addEventListener('rtg-dichtheid', toon);
      keuze.addEventListener('change', function () {
        pasDichtheid(keuze.value);
        try { w.localStorage.setItem(dichtheidsleutel, keuze.value); } catch (e) { /* Lokale keuze blijft bruikbaar. */ }
      }); host.appendChild(keuze);
    },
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
