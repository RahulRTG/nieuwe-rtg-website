/* Edge noemt de kaart bij een leerhuisactie. De oorspronkelijke knop houdt
   zijn listener, formulier, toestemming en servercontrole. */
(function () {
  'use strict';
  var hoofd = document.getElementById('inhoud');
  if (!hoofd) return;
  function benoem() {
    hoofd.querySelectorAll('.kaart button[data-ds-actie]').forEach(function (knop) {
      var kaart = knop.closest('.kaart'), kop = kaart.querySelector('h3');
      var onderwerp = kop && kop.firstChild ? kop.firstChild.textContent.trim() : '';
      knop.setAttribute('data-ds-actie', knop.textContent.trim() + (onderwerp ? ' · ' + onderwerp : ''));
    });
  }
  benoem();
  new MutationObserver(benoem).observe(hoofd, { childList: true, subtree: true, characterData: true });
})();
