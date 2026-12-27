/* Adresgebonden RTMAIL-postvak en leesontvangst. Alleen de ontvanger
   markeert zijn bericht als gelezen; het bestaande integriteitsbeeld blijft gelden.
   Massapost staat in de verzonden post als een regel per mailing, zonder
   ontvangers (./rtmail-massa.js).

   `wachtend` geeft de gesprekken waarin de ANDER het laatste woord heeft, nieuwste
   eerst. Hij kijkt over de hele draad en niet in de nieuwste tweehonderd: wie meer
   verstuurt dan dat, zag een beantwoorde draad anders weer als onbeantwoord. `sinds`
   (ms) begrenst alleen het bericht dat op antwoord wacht. */
'use strict';
const MASSA = require('./rtmail-massa');
module.exports = ({ normAdres, store, zelfdeBus, pub, save }) => {
  // Het postvak IN van een adres (nieuwste eerst).
  function postvak(adres, { limit = 60 } = {}) {
    const a = normAdres(adres);
    return store().berichten.filter(m => zelfdeBus(m.naar, a)).slice(0, Math.max(1, Math.min(200, limit))).map(pub);
  }
  // Wat een adres zelf verstuurd heeft.
  function verzonden(adres, { limit = 60 } = {}) {
    const a = normAdres(adres);
    return MASSA.verzonden(store().berichten, a, pub, Math.max(1, Math.min(200, limit)));
  }
  function wachtend(adres, sinds) {
    const a = normAdres(adres), laatste = new Map();
    for (const m of store().berichten) {
      if (!MASSA.inPostvak(m, a)) continue;
      const d = m.draad || m.id, oud = laatste.get(d);
      if (!oud || String(m.at) > String(oud.at)) laatste.set(d, m);
    }
    return [...laatste.values()].filter(m => zelfdeBus(m.naar, a) && !zelfdeBus(m.van, a) && !(Date.parse(m.at) < sinds))
      .sort((x, y) => String(y.at).localeCompare(String(x.at))).map(pub);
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

  /* Bij welke mailing hoort dit bericht (./rtmail-bezorg.js)? Alleen voor de kliktelling
     (./marketing/kliks.js), die per mail telt; de lezer krijgt dit nummer niet te zien. */
  function zendingVan(adres, id) {
    const a = normAdres(adres), m = store().berichten.find(x => x.id === id && zelfdeBus(x.naar, a));
    return m && m.zending ? m.zending.id : null;
  }

  return { postvak, verzonden, wachtend, ongelezen, lees, zendingVan };
};
