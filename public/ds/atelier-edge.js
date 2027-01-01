/* Edge-presentatie voor de lokale ontwerpreview; geen zakelijke uitvoering. */
(() => {
  'use strict';
  const formulier = document.getElementById('reisformulier');
  // Edge: lokale presentatiestanden; domeinacties blijven bij de bestaande schermen.
  const edge = document.getElementById('edgePaneel');
  const edgeDock = document.querySelector('.ds-reisregie__edge');
  const edgeHint = document.getElementById('edgeMelding');
  let edgeTrigger;
  const edgeNav = edgeDock.querySelector('[data-edge-view="nav"]');
  const edgeLips = edgeNav.querySelector('[data-edge-mode="rahul"]');
  let edgeCompact = false, edgeScrollDistance = 0, edgeScrollY = window.scrollY, edgeHoldUntil = 0;
  edgeNav.id = 'edgeNavigatie';
  edgeLips.setAttribute('aria-controls', 'edgeNavigatie');
  edgeLips.setAttribute('aria-expanded', 'true');
  function compactEdge(compact) {
    edgeCompact = compact;
    edgeDock.classList.toggle('ds-reisregie__edge--compact', compact);
    edgeLips.setAttribute('aria-label', compact ? 'Edge openen' : 'Rahul · reiswens vastleggen');
    edgeLips.setAttribute('title', compact ? 'Edge openen' : 'Rahul');
    edgeLips.setAttribute('aria-expanded', String(!compact));
    edgeNav.querySelectorAll('.ds-edge__knop').forEach(button => {
      if (button === edgeLips) return;
      if (compact && button.contains(document.activeElement)) edgeLips.focus({ preventScroll: true });
      button.inert = compact;
    });
  }
  function resetEdgeScroll() {
    edgeScrollDistance = 0;
    edgeScrollY = window.scrollY;
    edgeHoldUntil = performance.now() + 700;
  }
  window.addEventListener('scroll', () => {
    const y = window.scrollY, distance = Math.abs(y - edgeScrollY);
    edgeScrollY = y;
    // Invoer en modale keuzes blijven stabiel; ook tijdens het mobiele toetsenbord.
    if (edgeCompact || edge.open || document.querySelector('dialog[open]') ||
        !edgeDock.querySelector('[data-edge-view="rahul"]').hidden || performance.now() < edgeHoldUntil) {
      edgeScrollDistance = 0; return;
    }
    edgeScrollDistance += distance;
    if (edgeScrollDistance < 24) return;
    edgeMode('nav', false);
    compactEdge(true);
    edgeScrollDistance = 0;
  }, { passive: true });
  function edgeMode(mode, focus = true) {
    compactEdge(false);
    resetEdgeScroll();
    edgeDock.querySelectorAll('[data-edge-view]').forEach(view => { view.hidden = view.dataset.edgeView !== mode; });
    edgeHint.hidden = mode !== 'rahul';
    if (mode === 'rahul') edgeHint.textContent = 'Uw wens blijft in dit reisconcept. Nog niets verstuurd.';
    if (focus) (mode === 'rahul' ? document.getElementById('edgeVraagTekst') : edgeDock.querySelector(`[data-edge-view="${mode}"] :is(button,a)`)).focus({ preventScroll: true });
  }
  document.querySelectorAll('[data-edge-mode]').forEach(button => button.addEventListener('click', () => {
    if (edgeCompact && button === edgeLips) {
      compactEdge(false);
      resetEdgeScroll();
      return;
    }
    edgeMode(button.dataset.edgeMode);
  }));
  edgeDock.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); edgeMode('nav'); } });
  edgeDock.querySelectorAll('a').forEach(link => link.addEventListener('click', () => edgeMode('nav', false)));
  window.addEventListener('hashchange', () => edgeMode('nav', false));
  const sluitEdge = () => edge.close();
  document.querySelectorAll('[data-edge-open]').forEach(knop => knop.addEventListener('click', () => {
    edgeTrigger = knop;
    document.querySelectorAll('[data-edge-tab]').forEach(tab => { tab.hidden = tab.dataset.edgeTab !== knop.dataset.edgeOpen; });
    const titels = { acties: 'Verder met uw reis', menu: 'Uw reisruimte' };
    document.getElementById('edgeTitel').textContent = titels[knop.dataset.edgeOpen];
    const huidigeKop = document.querySelector('[data-paneel]:not([hidden]) h1').textContent;
    document.getElementById('edgeContext').textContent = formulier.elements.bestemming.value + ' · ' + huidigeKop;
    knop.setAttribute('aria-expanded', 'true');
    edge.showModal();
  }));
  document.getElementById('edgeSluiten').addEventListener('click', sluitEdge);
  edge.addEventListener('close', () => {
    document.querySelectorAll('[data-edge-open]').forEach(knop => knop.setAttribute('aria-expanded', 'false'));
    edgeTrigger?.focus({ preventScroll: true });
  });
  document.querySelectorAll('[data-edge-nav]').forEach(link => link.addEventListener('click', sluitEdge));
  document.getElementById('edgeVraag').addEventListener('submit', event => {
    event.preventDefault();
    const veld = document.getElementById('edgeVraagTekst');
    const wens = veld.value.trim();
    if (!wens) return;
    formulier.elements.wensen.value = `${formulier.elements.wensen.value.trim()}\n${wens}`.trim();
    edgeHint.textContent = 'Meegenomen in uw reisconcept. Nog niets verstuurd.';
    veld.value = '';
    veld.focus();
  });
})();
