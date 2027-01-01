/* De broncontroller bepaalt openen/sluiten; native dialogs bewaken focus en achtergrond. */
(function (d) {
 'use strict';
 d.querySelectorAll('dialog.scrim').forEach(function (venster) {
  var sluit = venster.querySelector('[id$="Dicht"]');
  function gelijk() {
   if (venster.classList.contains('open') && !venster.open) venster.showModal();
   else if (!venster.classList.contains('open') && venster.open) venster.close();
  }
  new MutationObserver(gelijk).observe(venster, { attributes:true, attributeFilter:['class'] });
  venster.addEventListener('cancel', function (e) {
   e.preventDefault();
   if (sluit) sluit.click();
  });
  gelijk();
 });
}(document));
