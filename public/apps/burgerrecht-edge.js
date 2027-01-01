/* Edge bereidt alleen het zichtbare formulier voor; de domeinowner dient in. */
(function () {
  'use strict';
  document.addEventListener('click', function (event) {
    var knop = event.target.closest('[data-burgerrecht-doel]');
    if (!knop || !knop.getClientRects().length) return;
    var veld = document.getElementById(knop.dataset.burgerrechtDoel);
    if (!veld || !veld.getClientRects().length || veld.disabled) return;
    veld.scrollIntoView({ block: 'center', behavior: 'instant' });
    veld.focus({ preventScroll: true });
  });
})();
