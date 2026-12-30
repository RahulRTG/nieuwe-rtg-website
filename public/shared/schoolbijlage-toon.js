function schoolDownloadBron(anker, bron) {
  if (!(anker instanceof HTMLAnchorElement)) return;
  anker.href = bron;
}
function schoolOpnameBron(speler, bron) {
  if (!(speler instanceof HTMLMediaElement)) return;
  speler.src = bron;
}
/* Een bijlage bij schoolwerk tonen, voor leerling en leraar hetzelfde: een foto
   als beeld, een opname met een speler, een pdf altijd als download en nooit op
   de pagina zelf. */
window.toonSchoolbijlage = function (r, plek) {
  'use strict';
  if (r.soort === 'pdf') {
    var a = document.createElement('a');
    schoolDownloadBron(a, r.dataUrl); a.download = 'bijlage.pdf';
    document.body.appendChild(a); a.click(); a.remove();
    return;
  }
  if (r.soort === 'foto') {
    var img = document.createElement('img');
    img.className = 'ds-schoolfoto'; img.alt = 'Foto bij het ingeleverde werk'; img.src = r.dataUrl;
    plek.appendChild(img);
    return;
  }
  var deel = r.dataUrl.split(','), ruw = atob(deel[1]), bytes = new Uint8Array(ruw.length);
  for (var i = 0; i < ruw.length; i++) bytes[i] = ruw.charCodeAt(i);
  window.toonSchoolopname(r.soort, new Blob([bytes], { type: deel[0].slice(5).split(';')[0] }), plek);
};

/* De speler. Een net opgenomen bestand zegt vaak niet hoe lang het is; een keer
   naar het einde springen laat de browser dat uitzoeken, en dan werkt de balk. */
window.toonSchoolopname = function (soort, blob, plek) {
  'use strict';
  var url = URL.createObjectURL(blob), el = soort === 'video' ? document.createElement('video') : document.createElement('audio');
  el.controls = true; el.preload = 'metadata'; el.className = 'ds-schoolopname';
  el.setAttribute('aria-label', soort === 'video' ? 'Video bij het werk' : 'Geluidsopname bij het werk');
  if (soort === 'video') el.playsInline = true;
  el.addEventListener('loadedmetadata', function () {
    if (el.duration !== Infinity) return;
    el.addEventListener('durationchange', function terug() {
      if (el.duration === Infinity) return;
      el.removeEventListener('durationchange', terug); el.currentTime = 0;
    });
    el.currentTime = 1e7;
  });
  el.addEventListener('error', function () {
    var p = document.createElement('p'), a = document.createElement('a');
    p.className = 'mini stil'; p.textContent = 'Dit toestel kan deze opname niet afspelen. ';
    schoolDownloadBron(a, url); a.download = 'opname.' + (blob.type.split('/')[1] || 'webm'); a.textContent = 'Download de opname';
    p.appendChild(a); if (el.parentNode) el.replaceWith(p);
  });
  schoolOpnameBron(el, url);
  plek.appendChild(el);
  return el;
};
