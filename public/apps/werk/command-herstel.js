(function () {
  'use strict';
  var K = window.RTGWerk;
  window.RTGWerkCommandHerstel = function (plan, geldig) {
    if (!geldig()) return;
    var ctx = document.getElementById('wkRahulContext');
    ctx.textContent = 'De uitkomst is niet bevestigd. Controleer de actiebon voordat u een nieuw plan maakt. ';
    var knop = document.createElement('button');
    knop.type = 'button'; knop.className = 'knop'; knop.textContent = 'Controleer uitvoering';
    ctx.appendChild(knop);
    knop.onclick = function () {
      if (!geldig() || !knop.isConnected || knop.disabled) return;
      knop.disabled = true;
      K.api('/handeling/bonnen', { planId: plan.id }).then(function (r) {
        if (!geldig() || !r.isActueel()) return;
        var d = r.body || {}, b = (d.bonnen || []).find(function (x) { return x.planId === plan.id; });
        if (r.status !== 200 || !d.ok) {
          ctx.textContent = d.error || 'De controle is niet gelukt. De uitkomst blijft onbekend.';
        } else if (d.uitkomst === 'vastgelegd' && b) {
          ctx.textContent = (b.gelukt ? 'Uitgevoerd: ' : 'Niet geslaagd: ') + b.samenvatting +
            '. Actiebon ' + b.id + (b.reden ? '. ' + b.reden : '.') + ' Er is niets opnieuw uitgevoerd.';
        } else {
          ctx.textContent = 'Geen toegankelijke actiebon gevonden. De uitkomst blijft onbekend; controleer het dossier voordat u opnieuw handelt.';
        }
      }).catch(function () {
        if (geldig()) ctx.textContent = 'De controle kwam niet aan. De uitkomst blijft onbekend; er is niets opnieuw uitgevoerd.';
      });
    };
  };
})();
