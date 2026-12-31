/* Presentatie-adapter voor het bestaande contextregister. */
(function(w){
  'use strict';
  // Alleen gedeclareerde identiteit beslist als beide bronnen die hebben.
  // Oude bronnen zonder id behouden hun bestaande labelterugval; dit kent
  // geen nieuwe capability toe en voegt geen tweede register toe.
  w.RTGDs.edgeZelfdeActie=function(a,b){
    if(a.bron && b.bron && a.bron !== b.bron) return false;
    if(a.id && b.id) return a.id === b.id;
    function label(x){ return String(x.label || '').trim().toLowerCase(); }
    return !!label(a) && label(a) === label(b);
  };
  w.RTGDs.edgeContext=function(acties){
    // The existing contextual register owns these actions and their bindings.
    var A = w.RTGAdaptief;
    if (A && typeof A.voorNu === 'function') {
      var contextueel = A.voorNu().filter(function (item) { return !item.verhinderd; }).map(function (item) {
        return { id:item.id, bron:'scherm', label:item.naam, doe:function () {
          if (!item.binding || !item.binding.geldig()) return false;
          return A.doe(item.id);
        } };
      });
      acties = contextueel.concat(acties.filter(function (item) {
        return !contextueel.some(function (c) { return w.RTGDs.edgeZelfdeActie(c,item); });
      }));
    }
    return acties;
  };
})(window);
