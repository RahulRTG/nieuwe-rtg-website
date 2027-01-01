/* Edge verwijst naar aanwezige informatie; wijzigen en intrekken blijven bronhandelingen. */
(function(){
 'use strict';
 var root=document.getElementById('hoofd');if(!root)return;
 var knoppen=Array.from(root.querySelectorAll('[data-inzichtdoel]'));
 function bijwerken(){knoppen.forEach(function(b){var d=document.getElementById(b.dataset.inzichtdoel);var weg=!d||!d.textContent.trim()||d.classList.contains('weg');if(b.hidden!==weg)b.hidden=weg;});}
 root.addEventListener('click',function(e){var b=e.target.closest('[data-inzichtdoel]');if(!b)return;var d=document.getElementById(b.dataset.inzichtdoel);if(d){d.focus();d.scrollIntoView({block:'start'});}});
 new MutationObserver(bijwerken).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
 bijwerken();
})();
