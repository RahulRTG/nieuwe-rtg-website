/* Adresgebonden RTMAIL-postvak en leesontvangst. Alleen de ontvanger
   markeert zijn bericht als gelezen; het bestaande integriteitsbeeld blijft gelden. */
'use strict';
module.exports = ({ normAdres, store, opslag, zelfdeBus, pub, save }) => {
  // Het postvak IN van een adres (nieuwste eerst).
  function postvak(adres, { limit = 60 } = {}) {
    const a = normAdres(adres);
    return store().berichten.filter(m => zelfdeBus(m.naar, a)).slice(0, Math.max(1, Math.min(200, limit))).map(pub);
  }
  // Wat een adres zelf verstuurd heeft.
  function verzonden(adres, { limit = 60 } = {}) {
    const a = normAdres(adres);
    return store().berichten.filter(m => zelfdeBus(m.van, a)).slice(0, Math.max(1, Math.min(200, limit))).map(pub);
  }
  function ongelezen(adres) {
    const a = normAdres(adres);
    return store().berichten.reduce((n, m) => n + (zelfdeBus(m.naar, a) && !m.gelezen ? 1 : 0), 0);
  }
  // Een bericht als gelezen markeren -- alleen als het echt aan dit adres is.
  function lees(adres, id) {
    const a = normAdres(adres);
    const m = store().berichten.find(x => x.id === id && zelfdeBus(x.naar, a));
    if (!m) return { error: 'Dit bericht staat niet in dit postvak.' };
    if (!m.gelezen) { m.gelezen = true; save(); }
    return pub(m);
  }

  function overzicht(adres, manager = false) {
    const { isBeperkt, zonderLeiding } = require('./rtmail-leiding');
    const a = normAdres(adres), r = opslag.kijk();
    const gewone = r.berichten.filter(m => !isBeperkt(m) && zelfdeBus(m.naar, a));
    const beperkt = manager === true ? r.leiding.concat(r.berichten.filter(isBeperkt))
      .filter(m => zelfdeBus(zonderLeiding(m.naar), a)) : [];
    return { berichten: gewone.concat(beperkt).sort((x, y) => String(y.at).localeCompare(String(x.at))).slice(0, 4)
      .map(m => ({ onderwerp: m.onderwerp, at: m.at, gelezen: !!m.gelezen })) };
  }
  return { overzicht, postvak, verzonden, ongelezen, lees };
};
