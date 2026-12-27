/* Presentatie-adapter voor het bestaande contextregister. */
(function(w){
  'use strict';
  w.RTGDs.edgeContext=function(acties){
    // The existing contextual register owns these actions and their bindings.
    var A = w.RTGAdaptief;
    if (A && typeof A.voorNu === 'function') {
      var contextueel = A.voorNu().filter(function (item) { return !item.verhinderd; }).map(function (item) {
        return { id:item.id, label:item.naam, doe:function () {
          if (!item.binding || !item.binding.geldig()) return false;
          return A.doe(item.id);
        } };
      });
      var labels = contextueel.map(function (item) { return item.label; });
      acties = contextueel.concat(acties.filter(function (item) { return labels.indexOf(item.label) < 0; }));
    }
    return acties;
  };
})(window);
