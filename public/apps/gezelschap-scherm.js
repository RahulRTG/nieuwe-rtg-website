/* Edge opent een plek in dit scherm; de domeincontroller blijft eigenaar. */
(function(){
 'use strict';
 document.querySelectorAll('.ds-gezelschap-actie').forEach(function(a){
  a.addEventListener('click',function(e){
   var doel=document.querySelector(a.getAttribute('href'));
   if(doel){e.preventDefault();doel.focus();doel.scrollIntoView({block:'start'});}
  });
 });
})();
