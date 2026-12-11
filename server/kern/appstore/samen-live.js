/* Begrensd wachten op een nieuw volledig leesbeeld. Geen tweede gebeurtenissen-
   opslag: de bestaande lijst rekent zichtbaarheid en toegang bij iedere lezing. */
'use strict';
function maakSamenLive(lijst) {
  const actief = new Set();
  return async function wacht(key, sleutel, args = {}) {
    const id = JSON.stringify([key, sleutel]);
    if (actief.has(id) || actief.size >= 128) return { status: 429, error: 'Er wacht al een leesverzoek. Probeer het later opnieuw.' };
    actief.add(id);
    try {
      const einde = Date.now() + 4000;
      for (;;) {
        const r = lijst(key, sleutel, { na: args.na });
        if (r.error || r.gewijzigd || Date.now() >= einde) return r;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    } finally { actief.delete(id); }
  };
}
module.exports = { maakSamenLive };
