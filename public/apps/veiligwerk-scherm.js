/* Edge verplaatst alleen de aandacht; de bestaande controllers voeren uit. */
(function(){
 'use strict';
 document.querySelectorAll('[data-veiligdoel]').forEach(function(b){
  b.addEventListener('click',function(){
   var id=b.dataset.veiligdoel,doel;
   if(window.RTGVeilig){
    if(id==='kring')doel=document.getElementById('kring');
    else{RTGVeilig.toon(id);doel=document.getElementById('paneelVak');}
   }else doel=document.getElementById(id);
   if(doel){doel.focus();doel.scrollIntoView({block:'center'});}
  });
 });
})();
