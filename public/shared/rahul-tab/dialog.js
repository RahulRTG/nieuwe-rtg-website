/* Een app-dialoog heeft voorrang op de globale Rahul-tab. */
(function(w,d){
  'use strict';
  var z=w.__rahulTabDialoog;
  if(!z)return;
  function wijk(){
    var vensters=d.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]'),open=false;
    for(var i=0;i<vensters.length;i++){
      var v=vensters[i];
      if(v!==z.page&&!v.hidden&&v.getClientRects().length){open=true;break}
    }
    if(z.tab.hidden!==open)z.tab.hidden=open;
  }
  /* Hooguit een keer per beeldje: het meten dwingt een volledige herberekening af. */
  var gepland=false;
  function straks(){if(gepland)return;gepland=true;w.requestAnimationFrame(function(){gepland=false;wijk()})}
  if(w.MutationObserver)new MutationObserver(straks).observe(d.body,{subtree:true,childList:true,
    attributes:true,attributeFilter:['class','hidden','style','open','role','aria-modal']});
  wijk();
})(window,document);
