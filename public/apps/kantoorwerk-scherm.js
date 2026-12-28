/* Contextacties openen bestaande lees- en invoerplekken; zij voeren niets uit. */
(function(){
 'use strict';
 document.addEventListener('click',function(e){
  var b=e.target.closest('[data-kantoordoel]');if(!b)return;
  var id=b.dataset.kantoordoel,doel=document.getElementById(id);
  if(!doel)return;
  var deel={fase:'gereedheid',journaal:'het-journaal',oVraag:'de-onderzoeker'};
  if(deel[id]&&window.RTGDeel)RTGDeel.open(deel[id]);
  doel.focus();doel.scrollIntoView({block:'center'});
 });
})();
