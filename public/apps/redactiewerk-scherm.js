/* Edge bereidt alleen een invoer- of leesplek voor; de bronknoppen voeren uit. */
(function(){
 'use strict';
 document.addEventListener('click',function(e){
  var knop=e.target.closest('[data-redactiedoel]');if(!knop)return;
  var doel=document.getElementById(knop.dataset.redactiedoel);if(!doel)return;
  doel.focus();doel.scrollIntoView({block:'center'});
 });
})();
