/* Edge bereidt voor; de bestaande school- en lescontrollers voeren uit. */
(function () {
 'use strict';
 document.querySelectorAll('[data-school-focus]').forEach(function (knop) {
  knop.addEventListener('click', function () {
   var doel=document.getElementById(knop.dataset.schoolFocus);
   if(doel){doel.focus();doel.scrollIntoView({block:'center'});}
  });
 });
})();
