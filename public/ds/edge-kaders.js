/* Levende appkaders van Edge: inklappen verbergt, accountwisseling wist. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R) return;
  R.edgeKaders = function (werk, rooster, knop) {
    var el = R.hulp.el, frames = {};
    function kader(url, naam) { return el('iframe', 'ds-edgewerk__kader', { src: url, title: naam, allow: 'microphone; camera; fullscreen' }); }
    function openApp(app, actie) {
      var doel = new URL(app.url, w.location.origin);
      if (doel.origin !== w.location.origin || !doel.pathname.startsWith('/apps/')) return;
      doel.searchParams.set('embed', '1');
      var sleutels = { appointmentId: 'afspraak', noteId: 'notitie', fileId: 'bestand', reisId: 'reis', conversationId: 'gesprek' };
      Object.keys(sleutels).forEach(function (k) { if (actie && typeof actie[k] === 'string') doel.searchParams.set(sleutels[k], actie[k]); });
      var key = doel.pathname + doel.search;
      function bereid(frame) {
        if (actie !== 'newList' || app.id !== 'notities' || !R.token()) return;
        var b = frame.contentDocument && frame.contentDocument.getElementById('nieuwLijst');
        if (b && !b.disabled) b.click();
      }
      if (!frames[key]) {
        var paneel = el('section', 'ds-edgewerk__werkpaneel'), terug = knop('Terug naar widgets', '‹ Widgets', function () { werk.hidden = true; rooster.hidden = false; });
        var direct = el('a', 'ds-edgewerk__direct', { href: doel.pathname + doel.search, target: '_blank', rel: 'noopener' }); direct.textContent = 'Open in nieuw tabblad';
        var frame = kader(key, app.name); frame.addEventListener('load', function () { bereid(frame); }, { once: true });
        paneel.append(terug, direct, frame); werk.appendChild(paneel); frames[key] = paneel;
      }
      else bereid(frames[key].querySelector('iframe'));
      Object.keys(frames).forEach(function (k) { frames[k].hidden = k !== key; });
      werk.hidden = false; rooster.hidden = true;
    }
    return { open: openApp, wis: function () { werk.textContent = ''; frames = {}; } };
  };
}(window, document));
