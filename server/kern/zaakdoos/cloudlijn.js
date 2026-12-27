/* Hoort bij de Zaakdoos (./index.js, die de adressen en de staat `st` aanreikt).

   DE LIJN NAAR DE CLOUD draagt alles: de sessies van de schermen, de kloon, de
   inlog waarmee het journaal wordt nagespeeld en de doossleutel. Beide kanten zijn
   van RTG, dus: een hybride sleuteluitwisseling of geen verbinding, en over http
   alleen naar deze machine zelf (lib/haal.js, intern). */
'use strict';
const { intern } = require('../../lib/haal');

module.exports = ({ CLOUDS, CLOUD, st, nu }) => {
  const naarCloud = (pad, opties) => intern(CLOUD() + pad, opties);

  // Kies de eerste bereikbare cloud, van de primaire af. Zo springt de doos naar
  // een replica als de primaire wegvalt (zonder onnodig naar lokaal te gaan) en
  // keert hij vanzelf terug naar de primaire zodra die er weer is.
  async function kiesCloud() {
    let geweigerd = null;
    for (let i = 0; i < CLOUDS.length; i++) {
      const start = nu();
      try {
        const r = await intern(CLOUDS[i] + '/api/sat/ping', { signal: AbortSignal.timeout(8000) });
        if (r.ok) { st.lijnGeweigerd = null; return { idx: i, rtt: nu() - start }; }
      } catch (e) { if (/^RTG_TLS_/.test(e && e.code)) geweigerd = e.message; /* en door naar de volgende */ }
    }
    /* Een weigering op het beleid is geen lijn die wegviel: die komt niet vanzelf
       terug, en in het log leek het op een gewone storing. */
    if (geweigerd && geweigerd !== st.lijnGeweigerd) console.error('[doos] GEEN CLOUD, en wachten helpt niet: ' + geweigerd);
    st.lijnGeweigerd = geweigerd;
    return null;
  }

  return { naarCloud, kiesCloud };
};
