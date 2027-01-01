/* RTG Reality Engine runtime
   Houdt klok, zichtbare signalen, netwerkstatus en commandodeck levend. */
(function () {
  'use strict';

  function isCommandKey(event) {
    return !!(event && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k');
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { isCommandKey: isCommandKey };
  if (typeof document === 'undefined') return;

  function run() {
    var view = window.RTGRealityEngine;
    if (!view) return;
    document.documentElement.classList.add('rtg-intelligence');
    view.mountGraph();
    view.mountTelemetry();
    var scrim = view.deck();
    var opener = document.querySelector('.rtg-intel-command');
    var closeButton = scrim.querySelector('.rtg-intel-close');
    var lastFocus;

    function openDeck() {
      lastFocus = document.activeElement;
      scrim.hidden = false;
      if (scrim.showModal && !scrim.open) scrim.showModal();
      opener.setAttribute('aria-expanded', 'true');
      document.body.classList.add('rtg-intel-open');
      closeButton.focus();
      document.dispatchEvent(new CustomEvent('rtg:intel-open'));
    }
    function closeDeck() {
      if (scrim.close && scrim.open) scrim.close();
      scrim.hidden = true;
      opener.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('rtg-intel-open');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    /* Adaptive Edge is de zichtbare systeemrand. De technische context blijft
       beschikbaar, maar pas nadat iemand er in het Edge-blad bewust om vraagt.
       Het is EEN declaratie in RTGAdaptief (EDGE.md, ronde 2): hier stond een
       lus die op de Edge wachtte en de handeling in diens tweede register zette,
       en een herstart van de Edge gooide hem weg. Welke handelingen er NU spelen
       zegt elk scherm zelf, in zijn eigen context -- de runtime weet niet waar je
       bent, en publiceert dat dus ook niet. Een herstel is er niet: het deck
       openen verandert niets, en dan verzinnen we geen terugweg. */
    function declareer() {
      var A = window.RTGAdaptief;
      if (!A) return;
      A.declareer({ id: 'sociaal.context', naam: 'Sociale context bekijken', telefoon: ['paneel'],
        tablet: ['paneel'], bureau: ['paneel'], gewicht: 'licht', effect: 'lokaal', doe: openDeck });
    }
    function update() {
      var time = document.getElementById('rtgIntelTime');
      var signals = document.getElementById('rtgIntelSignals');
      var network = document.getElementById('rtgIntelNetwork');
      if (time) time.textContent = new Intl.DateTimeFormat('nl-NL', {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
      }).format(new Date());
      if (signals) signals.textContent = view.visibleSignals() + ' VISIBLE';
      if (network) network.textContent = navigator.onLine
        ? (location.protocol === 'https:' ? 'ONLINE / TLS' : 'ONLINE / LOCAL')
        : 'OFFLINE / LOCAL';
    }

    scrim.addEventListener('cancel', function (event) { event.preventDefault(); closeDeck(); });
    opener.addEventListener('click', openDeck);
    closeButton.addEventListener('click', closeDeck);
    scrim.addEventListener('click', function (event) { if (event.target === scrim) closeDeck(); });
    document.addEventListener('keydown', function (event) {
      if (isCommandKey(event)) {
        event.preventDefault();
        if (scrim.hidden) openDeck(); else closeDeck();
      }
      if (event.key === 'Escape' && !scrim.hidden) closeDeck();
    });
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    new MutationObserver(function (mutations) {
      var relevant = mutations.some(function (mutation) {
        return !mutation.target.closest || !mutation.target.closest('.rtg-intel-strip, .rtg-intel-scrim');
      });
      if (!relevant) return;
      window.clearTimeout(run.signalTimer);
      run.signalTimer = window.setTimeout(update, 100);
    }).observe(document.body, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ['hidden', 'aria-hidden', 'class']
    });
    update();
    declareer();
    window.setInterval(update, 1000);

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      var host = document.querySelector('.rtg-intel-host');
      if (host) host.addEventListener('pointermove', function (event) {
        var rect = host.getBoundingClientRect();
        host.style.setProperty('--rtg-graph-x', ((event.clientX - rect.left) / rect.width - .5).toFixed(3));
        host.style.setProperty('--rtg-graph-y', ((event.clientY - rect.top) / rect.height - .5).toFixed(3));
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
})();
