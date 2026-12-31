(function (w) {
'use strict';
/* De vragen van het scherm Vluchten aan de server.

   EEN ANTWOORD KAN WEGVALLEN TERWIJL HET WERK AL VASTLIGT. De verbinding hapert, de
   opslag botst of de server start opnieuw. Dan vraagt dit bestand het zelf nog eens, met
   precies hetzelfde verzoek. Dat mag alleen waar de server een herhaling herkent aan de
   sleutel erin: die boekt niet dubbel, maar maakt af wat er nog lag. Lukt het dan nog
   niet, dan zeggen we dat we het niet weten, en niet dat het mislukte. */
w.RTGVluchtNet = function ({ token: TOKEN, wacht = ms => new Promise(k => setTimeout(k, ms)) }) {
  const MET_SLEUTEL = ['/api/member/vluchten/order/maak', '/api/member/vluchten/order/wijzig', '/api/member/vluchten/charter', '/api/mob/heelreis/boek'];
  /* Zonder sleutel. Nog eens vragen we deze twee alleen als de opslag zelf zegt dat zijn
     vastlegging niet doorging; anders kijkt het lid eerst hoe het nu staat. */
  const KIJKT_ZELF = ['/api/mob/heelreis/loslaten', '/api/mob/heelreis/bijwerken'];
  const PAUZES = [500, 2000], DRUK = 2000;   // zegt de server dat hij even niet kan, dan meteen de lange
  const opslag = d => !!d && ['opslag-botsing', 'opslag-weg'].includes(d.reden);
  /* Er kwam niets leesbaars terug, of de server vraagt er zelf om. */
  const hapert = (r, d) => !d || opslag(d) || (r.status === 503 && r.headers.get('Retry-After') === '2');
  const nogEens = (pad, r, d) => (MET_SLEUTEL.includes(pad) ? hapert(r, d) : KIJKT_ZELF.includes(pad) && opslag(d));
  /* Wat niet te lezen is, is geen antwoord. Een browser meldt een weggevallen verbinding
     als TypeError; een andere fout is van onszelf en gaat door. */
  const stuur = (pad, lijf) => fetch(pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN }, body: lijf })
    .then(async r => [r, await r.json().catch(() => null)], e => { if (e.name !== 'TypeError') throw e; return [null, null]; });
  /* `onbekend`: misschien is het toch gelukt. Een scherm zegt dan nooit "mislukt". */
  const weetNiet = t => Object.assign(new Error(t), { onbekend: true });
  const api = async (pad, body, herkans) => {
    const lijf = JSON.stringify(body || {});
    let [r, d] = await stuur(pad, lijf);
    for (const ms of PAUZES) if (nogEens(pad, r, d)) { await wacht(r && r.status === 503 ? DRUK : ms); [r, d] = await stuur(pad, lijf); }
    if (nogEens(pad, r, d)) throw weetNiet('Het antwoord kwam niet goed door. Kijk eerst of het gelukt is voordat u het opnieuw probeert.');
    if (!r || (r.ok && !d)) throw weetNiet('Er kwam geen antwoord. Controleer uw verbinding.');
    d = d || {};
    const poort = herkans ? null : window.RTGGegevensPoort && window.RTGGegevensPoort.vang(d, r.status, () => api(pad, body, true), api);
    if (poort) return poort;
    if (!r.ok) throw Object.assign(new Error(d.error || 'Er ging iets mis.'), { data: d });
    return d;
  };
  return api;
};
})(window);
