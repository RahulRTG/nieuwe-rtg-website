/* Edge bereidt alleen de plek voor; de bestaande labcontroller doet de handeling. */
(function(){
 'use strict';
 document.querySelectorAll('[data-labdoel]').forEach(function(knop){
  knop.addEventListener('click',function(){
   var doel=document.getElementById(knop.dataset.labdoel);
   if(!doel)return;
   var delen={nTitel:'nieuw-onderzoek',lijst:'onderzoeken',obs:'observatorium',pasVeld:'uw-labpas',bVraag:'vragen-uit-de-buurt',oLijst:'wat-er-in-dit-lab-onderzocht-wordt'};
   if(window.RTGDeel)RTGDeel.open(delen[knop.dataset.labdoel]);
   doel.focus();doel.scrollIntoView({block:'start'});
  });
 });
})();
