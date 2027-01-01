/* RTG School Partner: feedback inspreken bij werk van een leerling. Hoort bij
   ./opdrachtwerk.js, dat het vak tekent; opnemen doet /shared/schoolopname.js.

   De opname wacht op de server tot u het oordeel vastlegt of het werk
   terugstuurt. Eerder hoort de leerling niets. */
window.SPart = window.SPart || {};
window.SPart.gesproken = {
  vak: function (w, bijlagen) {
    if (w.stand === 'terug' && !w.gesproken.length) return '';
    var kan = window.SchoolOpname.kan();
    return '<div class="ds-inhoud-mt50" data-gesproken><div class="stil">Gesproken feedback</div><div data-gesprokenlijst>' + bijlagen(w.gesproken) + '</div>' +
      (w.stand === 'terug' ? '' : (kan ? '<div class="rij ds-inhoud-mt50"><button class="knop" type="button" data-spreek="geluid">Spreek feedback in</button>' +
        '<button class="knop" type="button" data-spreek="video">Neem een video op</button></div><div data-spreekplek></div>'
        : '<p class="stil">Dit toestel kan niet opnemen.</p>') +
        '<p class="stil" data-spreekuitleg aria-live="polite">De leerling hoort dit pas als u het oordeel vastlegt of het werk terugstuurt.</p>') + '</div>';
  },
  bind: function (vak, oid, wid, bijlagen, bindRij) {
    var P = window.SPart, hier = vak.querySelector('[data-gesproken]');
    if (!hier) return;
    var uitleg = hier.querySelector('[data-spreekuitleg]');
    hier.querySelectorAll('[data-spreek]').forEach(function (k) {
      k.addEventListener('click', function () {
        window.SchoolOpname.start(k.dataset.spreek, hier.querySelector('[data-spreekplek]'), function (dataUrl, over) {
          return P.kl('/school/opdracht/feedback-opname', { opdrachtId: oid, inzendingId: wid, dataUrl: dataUrl, over: over }).then(function (r) {
            if (r.body.error) throw new Error(r.body.error);
            return P.kl('/school/opdracht/inzending', { opdrachtId: oid, inzendingId: wid });
          }).then(function (r) {
            if (r.body.error) throw new Error(r.body.error);
            // alleen dit lijstje; wat u al aan feedback typte, blijft staan
            var lijst = hier.querySelector('[data-gesprokenlijst]');
            lijst.innerHTML = bijlagen(r.body.inzending.gesproken); bindRij(lijst);
            hier.querySelector('[data-spreekplek]').textContent = '';
            uitleg.textContent = 'De opname staat klaar. De leerling hoort hem als u het oordeel vastlegt of het werk terugstuurt.';
          });
        }, function (tekst) { uitleg.textContent = tekst; }, true);
      });
    });
  }
};
