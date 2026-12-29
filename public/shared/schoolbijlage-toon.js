/* Een bijlage bij schoolwerk tonen, voor leerling en leraar hetzelfde: een foto
   als beeld, een pdf altijd als download en nooit op de pagina zelf. */
window.toonSchoolbijlage = function (r, plek) {
  'use strict';
  if (r.soort === 'pdf') {
    var a = document.createElement('a');
    a.href = r.dataUrl; a.download = 'bijlage.pdf';
    document.body.appendChild(a); a.click(); a.remove();
    return;
  }
  var img = document.createElement('img');
  img.className = 'ds-schoolfoto'; img.alt = 'Foto bij het ingeleverde werk'; img.src = r.dataUrl;
  plek.appendChild(img);
};
