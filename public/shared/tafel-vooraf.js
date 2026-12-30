/* VOORAF BETALEN VOOR EEN TAFEL: dezelfde twee stappen op elk scherm waar een lid een
   tafel vraagt (RTG Eten, de zaakkaart in de app, het aanbod bij een reis).

   Het bedrag en de voorwaarden komen van de server en staan er VOOR het lid ja zegt.
   De server weigert als het bedrag niet klopt (server/kern/ervaring/tafel-aanbetaling.js). */
(function (w) {
  'use strict';
  /* Gaf de server terug dat deze zaak vooraf iets vraagt? Dan het akkoord ophalen. */
  function akkoord(fout) {
    var d = (fout && fout.data) || {};
    if (d.code !== 'BEVESTIG_AANBETALING' || !d.aanbetaling) throw fout;
    if (!w.confirm(d.aanbetaling.voorwaarden + '\n\nWilt u deze tafel zo aanvragen?')) throw new Error('U heeft niets aangevraagd en niets betaald.');
    return d.aanbetaling.centen;
  }
  /* `api(pad, body)` van het scherm zelf, met het hele pad. Lukt betalen niet, dan blijft
     de tafel even vast en staat de knop om te betalen bij Uw tafels in RTG Eten. */
  function betaal(api, reservering) {
    var r = reservering || {};
    if (r.status !== 'wacht-op-betaling') return Promise.resolve(r);
    return api('/api/reservering/betaal', { id: r.id, centen: r.aanbetaling.centen }).then(function (d) { return d.reservering; }, function (e) {
      var f = new Error(e.message + ' De tafel staat nog even voor u vast. Betaal hem bij Uw tafels in RTG Eten.');
      f.status = e.status; f.data = e.data; f.onbekend = e.onbekend; throw f;
    });
  }
  function vraag(api, body) {
    return api('/api/reserveer', body).catch(function (e) {
      return api('/api/reserveer', Object.assign({}, body, { aanbetalingCenten: akkoord(e) }));
    }).then(function (d) { return betaal(api, d.reservering); });
  }
  w.RTGTafelVooraf = { akkoord: akkoord, betaal: betaal, vraag: vraag };
})(window);
