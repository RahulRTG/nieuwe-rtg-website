/* De aangesloten apps bezitten hun checkpoint; Edge krijgt geen inhoud of
   token. Alleen een bevestigde ownerstatus staat werkelijk ontladen toe. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  [{id:'notities',api:'RTGNotities',receipt:'notities:bord:v1',name:'Notities'},
    {id:'vertaler',api:'RTGVertaler',receipt:'vertaler:werk:v1',name:'Vertaler'},
    {id:'foundation-cv',path:'foundation/cv',api:'RTGFoundationCV',receipt:'foundation-cv:werk:v1',name:'CV'},
    {id:'foundation-budget',path:'foundation/budget',api:'RTGFoundationBudget',receipt:'foundation-budget:werk:v1',name:'Begroting'},
    {id:'foundation-presenteren',path:'foundation/presenteren',api:'RTGFoundationPresenteren',receipt:'foundation-presenteren:werk:v1',name:'Presenteren'}].forEach(function (spec) {
  var receiptId = spec.receipt, appPath = '/apps/' + (spec.path || spec.id) + '.html';
  R.edgeAansluitingen = R.edgeAansluitingen || {};
  R.edgeAansluitingen[spec.id] = {
    version: 1,
    checkpoint: function (frame) {
      try {
        if (!frame || frame.contentWindow.location.pathname !== appPath) return { saved: false };
        var owner = frame.contentWindow[spec.api], point = owner && owner.edgeCheckpoint && owner.edgeCheckpoint();
        return point && point.saved === true && point.id === receiptId ? { saved: true, id: receiptId } : { saved: false };
      } catch (e) { return { saved: false }; }
    },
    open: function (surface, actie) {
      var frame = surface.querySelector('iframe');
      if (spec.id === 'notities' && actie === 'newList' && frame && frame.contentWindow.RTGNotities) {
        var knop = frame.contentDocument.getElementById('nieuwLijst');
        if (knop && !knop.disabled) knop.click();
      }
    },
    create: function (surface, receipt) {
      if (receipt && (receipt.saved !== true || receipt.id !== receiptId)) throw new Error('Onbekend herstelpunt voor deze app');
      var sessie = R.sessie(), frame = null, bewaard = receipt || { saved: true, id: receiptId }, dood = false, cancelLoad = null;
      function geldig() { return !dood && R.sessie() === sessie; }
      function verwijder() {
        if (cancelLoad) cancelLoad();
        if (frame) frame.remove(); frame = null;
      }
      function controleer() {
        if (!geldig()) { verwijder(); throw new Error('Sessie gewijzigd'); }
      }
      function checkpoint() {
        controleer();
        if (!frame) return bewaard || { saved: false };
        var owner = frame.contentWindow[spec.api];
        var punt = owner && owner.edgeCheckpoint && owner.edgeCheckpoint();
        if (!punt || punt.saved !== true || punt.id !== receiptId)
          throw new Error('Bewaar of sluit uw open werk voordat dit onderdeel pauzeert.');
        return { saved: true, id: receiptId };
      }
      function changed() { if (!geldig()) verwijder(); }
      w.addEventListener('storage', changed);
      return {
        resume: function () {
          controleer();
          if (frame) return Promise.resolve({ ok: true });
          return new Promise(function (resolve, reject) {
            var f = document.createElement('iframe'), timer;
            f.src = appPath + '?embed=1';
            if (w.RTGMedia && w.RTGMedia.kader) w.RTGMedia.kader(f);
            frame = f; f.className = 'ds-edgewereld__frame'; f.title = (spec.path ? 'FoundationOS' : 'LivingOS') + ' · ' + spec.name;
            // Invoer kan pas na een geslaagde mount: een timeout mag niets wissen.
            f.inert = true;
            function klaar(fout) {
              clearTimeout(timer); f.onload = null; f.onerror = null; cancelLoad = null;
              if (fout) { if (frame === f) frame = null; f.remove(); reject(fout); }
              else { f.inert = false; bewaard = null; resolve({ ok: true }); }
            }
            cancelLoad = function () { klaar(new Error('Openen van de app onderbroken')); };
            f.onload = function () {
              try {
                if (!geldig() || f.contentWindow.location.pathname !== appPath || !f.contentWindow[spec.api])
                  throw new Error('De app kon niet worden geopend');
                klaar();
              } catch (e) { klaar(e); }
            };
            f.onerror = function () { klaar(new Error('De app is niet bereikbaar')); };
            timer = setTimeout(function () { klaar(new Error('Openen van de app duurt te lang')); }, 15000);
            surface.appendChild(f);
          });
        },
        suspend: function () {
          // Synchroon controleren én verwijderen: geen invoer tussen beide stappen.
          bewaard = checkpoint(); verwijder(); return { ok: true };
        },
        checkpoint: checkpoint,
        dispose: function () { dood = true; w.removeEventListener('storage', changed); verwijder(); bewaard = null; return { ok: true }; }
      };
    }
  };
  });
})(window, document);
