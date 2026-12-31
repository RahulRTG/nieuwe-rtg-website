/* Eén gesloten ingang en één werkruimte; bestaande domeinmodi blijven bereikbaar. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R) return;
  R.edgePresentatie = function (edge, balk, blad) {
    var knop = R.hulp.el('button', 'ds-edge__ontvouw', {
      type: 'button', 'aria-label': 'Open Edge', 'aria-expanded': 'false', 'aria-controls': 'dsEdgeWerkruimte'
    });
    knop.innerHTML = R.hulp.lippen(); balk.id = 'dsEdgeBalk';
    var ingang = R.hulp.el('div', 'ds-edge__ingang'); ingang.appendChild(knop); edge.appendChild(ingang);
    var werk = R.edgeWerkruimte(edge, sluit), open = false, achtergrond = [];
    function isoleer(ja) {
      achtergrond.forEach(function (x) { x.node.inert = x.inert; }); achtergrond = [];
      if (ja) Array.prototype.forEach.call(d.body.children, function (node) {
        if (node === edge || node.contains(edge) || /^(SCRIPT|STYLE|LINK|DIALOG)$/.test(node.tagName) || node.classList.contains('ds-melding')) return;
        achtergrond.push({ node: node, inert: node.inert }); node.inert = true;
      });
    }
    new MutationObserver(function () { if (open && edge.dataset.dsEdgeStand === 'werkruimte') isoleer(true); }).observe(d.body, { childList: true });
    function sluit() {
      var menu = werk.root.querySelector('.ds-edgewerk__menu'); if (menu) menu.open = false;
      isoleer(false); open = false; werk.sluit(); edge.dataset.dsEdgeStand = 'gesloten'; edge.setAttribute('data-ds-ingeklapt', 'true'); edge.removeAttribute('data-ds-werkruimte');
      knop.hidden = false; knop.setAttribute('aria-expanded', 'false'); balk.inert = true;
      if (edge.contains(d.activeElement)) knop.focus({ preventScroll: true });
    }
    function toon(stand) {
      stand = ['balk', 'paneel', 'werkruimte'].indexOf(stand) >= 0 ? stand : 'balk';
      edge.dataset.dsEdgeStand = stand; isoleer(stand === 'werkruimte');
      open = true; edge.removeAttribute('data-ds-ingeklapt'); edge.setAttribute('data-ds-werkruimte', 'true');
      knop.hidden = true; knop.setAttribute('aria-expanded', 'true'); balk.inert = false; werk.open(stand);
      werk.root.querySelector('button').focus({ preventScroll: true });
    }
    knop.addEventListener('click', function () { toon('balk'); });
    edge.addEventListener('click', function (ev) {
      if (!ev.target.closest('[data-ds-edge="rahul"]') || balk.dataset.dsModus !== 'navigatie') return;
      ev.preventDefault(); ev.stopImmediatePropagation(); toon();
    }, true);
    d.addEventListener('keydown', function (ev) {
      var menu = werk.root.querySelector('.ds-edgewerk__menu[open]');
      if (ev.key === 'Escape' && open && menu) { ev.preventDefault(); ev.stopImmediatePropagation(); menu.open = false; menu.querySelector('summary').focus(); return; }
      if (ev.key === 'Escape' && ev.target.closest('.ds-edgewerk__widgettools[open]')) return;
      if (ev.key !== 'Escape' || !open || !blad.hidden || ev.defaultPrevented || d.querySelector('dialog[open]') || Array.prototype.some.call(d.querySelectorAll('[aria-modal="true"]'), function (node) { return node.getClientRects().length && w.getComputedStyle(node).visibility !== 'hidden'; })) return;
      ev.preventDefault(); ev.stopImmediatePropagation(); sluit();
    }, true);
    new MutationObserver(function () {
      if (balk.dataset.dsModus && balk.dataset.dsModus !== 'navigatie' || !blad.hidden) {
        edge.removeAttribute('data-ds-ingeklapt'); balk.inert = false;
        if (!knop.hidden) knop.hidden = true;
      } else if (!open && !edge.hasAttribute('data-ds-ingeklapt')) sluit();
    }).observe(edge, { subtree: true, attributes: true, attributeFilter: ['data-ds-modus', 'hidden'] });
    var token = R.sessie();
    function sessie() { if (token !== R.sessie()) { token = R.sessie(); werk.wis(); sluit(); } }
    w.addEventListener('storage', sessie); w.addEventListener('focus', sessie);
    R.edgeActiviteit.moment(edge, knop, function () { toon('balk'); werk.activiteit(); });
    R.edgePresentatie.dienst = function (id) { toon('paneel'); werk.dienst(id); };
    R.edgePresentatie.open = toon; R.edgePresentatie.sluit = sluit;
    sluit(); if (R.edgeBronnen) R.edgeBronnen();
  };
}(window, document));
