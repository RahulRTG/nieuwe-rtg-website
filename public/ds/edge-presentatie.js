/* Eén inklapgedrag voor alle DS-hosts; geen kopie van acties of domeinstaat. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R) return;
  R.edgePresentatie = function (edge, balk, blad) {
    var knop = R.hulp.el('button', 'ds-edge__ontvouw', {
      type: 'button', 'aria-label': 'Open Edge', 'aria-expanded': 'true', 'aria-controls': 'dsEdgeBalk'
    });
    knop.innerHTML = R.hulp.lippen();
    knop.hidden = true;
    balk.id = 'dsEdgeBalk';
    edge.appendChild(knop);
    var dicht = false, laatste = 0, posities = new WeakMap();
    function open(viaKnop) {
      if (!dicht) return;
      dicht = false;
      edge.removeAttribute('data-ds-ingeklapt');
      balk.inert = false;
      balk.removeAttribute('aria-hidden');
      knop.hidden = true;
      knop.setAttribute('aria-expanded', 'true');
      laatste = Date.now();
      var midden = balk.querySelector('[data-ds-edge="rahul"]') || balk.querySelector('button,a,input');
      // Een automatisch geopend blad of invoerveld heeft zijn focus al.
      // Alleen een bewuste tik op de lippen verplaatst die naar de balk.
      if (viaKnop && midden) midden.focus({ preventScroll: true });
    }
    knop.addEventListener('click', function () { open(true); });
    function scroll(ev) {
      var bron = ev.target === d ? d.scrollingElement : ev.target;
      if (!bron || edge.contains(bron)) return;
      var y = bron.scrollTop || 0, vorig = posities.get(bron) || 0;
      posities.set(bron, y);
      // Geen automatische wisseling tijdens typen, toetsenbordbediening,
      // een gesprek, objecthandeling of een open actieblad.
      if (dicht || Date.now() - laatste < 900 || y < 64 || Math.abs(y - vorig) < 12 ||
          !blad.hidden || balk.dataset.dsModus !== 'navigatie' || (edge.contains(d.activeElement) && d.activeElement.matches(':focus-visible,input,textarea'))) return;
      dicht = true;
      edge.setAttribute('data-ds-ingeklapt', 'true');
      balk.inert = true;
      balk.setAttribute('aria-hidden', 'true');
      knop.hidden = false;
      knop.setAttribute('aria-expanded', 'false');
    }
    d.addEventListener('scroll', scroll, { capture: true, passive: true });
    // Een domein kan tijdens het scrollen een bericht- of objectmodus openen.
    // Die nieuwe bediening mag niet achter de ingeklapte navigatie verdwijnen.
    new MutationObserver(function () {
      if (dicht && (balk.dataset.dsModus !== 'navigatie' || !blad.hidden)) open(false);
    }).observe(edge, { subtree: true, attributes: true, attributeFilter: ['data-ds-modus', 'hidden'] });
  };
}(window, document));
