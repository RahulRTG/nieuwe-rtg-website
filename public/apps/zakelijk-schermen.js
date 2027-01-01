/* Edge verwijst naar de bron; aanvragen en uitrollen blijven expliciete bronhandelingen. */
(function(){
 'use strict';
 document.getElementById('main').addEventListener('click',function(e){
  var knop=e.target.closest('[data-zakelijkdoel]');if(!knop)return;
  var doel=document.getElementById(knop.dataset.zakelijkdoel);if(!doel)return;
  doel.focus();doel.scrollIntoView({block:'start'});
 });
})();
