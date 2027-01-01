/* Publieke presentatiedoelen: behoud de bestaande node, focus en luisteraars.
   Geen stylesheet- of scriptloader; verkeerde elementtypen blijven ongemoeid. */
(function(w){'use strict';
 function image(targetImage,source){
  if(!(targetImage instanceof HTMLImageElement))return;
  targetImage.src=source;
 }
 function link(targetLink,destination){
  if(!(targetLink instanceof HTMLAnchorElement))return;
  targetLink.href=destination;
 }
 w.RTGPublicTargets=Object.freeze({image:image,link:link});
})(window);
