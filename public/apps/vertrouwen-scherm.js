/* Edge verwijst naar uitleg en actuele gegevens; nooit naar een mutatieknop. */
(function () {
 'use strict';
 document.querySelectorAll('[data-vertrouwen-doel]').forEach(function (knop) {
  knop.addEventListener('click', function () {
   var doel=document.getElementById(knop.dataset.vertrouwenDoel);
   if(doel){doel.focus();doel.scrollIntoView({block:'start'});}
  });
 });
})();
