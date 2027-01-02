/* ============================================================================
   DE GEREEDSCHAPSKIST VAN DE LUSWERELDEN (idemwereld-lus-*.js).

   Een lus is een keten: bestellen, aannemen, bezorgen, niemand thuis, besluit. De
   herhaalproef wil steeds EEN schakel meten en heeft daarvoor alles ervoor nodig,
   vers en langs de echte routes. Dit bestand draagt alleen wat elke keten deelt:

     doe(rol, pad, lijf)   een stap; alles behalve 200 stopt de keten met de
                           melding van de route zelf, zodat in het register staat
                           WELKE schakel brak
     eens(w, naam, maak)   een opstelling die maar een keer hoeft (een bezorgzone,
                           een voertuig); lukt hij niet, dan probeert de volgende
                           voorziening het opnieuw
     keten(versSleutel)    maakt van een gewone functie een voorziening

   Een keten die breekt geeft { fout }: de meting loopt dan door op het gewone
   lijf en de route blijft eerlijk ongemeten.
   ========================================================================== */
'use strict';

const WACHT = Number(process.env.RTG_LUSWACHT || 61000);

class Ketenbreuk extends Error {}

function keten(versSleutel) {
  return (maak) => async (ctx) => {
    const doe = async (rol, pad, lijf) => {
      const token = ctx.tokenVoor(rol);
      if (!token) throw new Ketenbreuk('geen sessie voor de rol ' + rol);
      const lijfMet = { idem: versSleutel('lus'), ...(lijf || {}) };
      let r = await ctx.post(pad, lijfMet, token);
      // een minutenrem (20 per minuut op de partnerdeur) is geen antwoord op de vraag: een keer wachten
      if (r && r.status === 429) { await new Promise(klaar => setTimeout(klaar, WACHT)); r = await ctx.post(pad, lijfMet, token); }
      const d = r && r.data;
      if (!r || r.status !== 200 || !d || d.error) {
        throw new Ketenbreuk(pad + ' gaf ' + (r && r.status) + ': ' + ((d && d.error) || 'geen bruikbaar antwoord'));
      }
      return d;
    };
    try { return await maak({ ...ctx, doe }); }
    catch (e) { if (e instanceof Ketenbreuk) return { fout: e.message }; throw e; }
  };
}

const moet = (waarde, wat) => { if (waarde == null || waarde === '') throw new Ketenbreuk('ontbreekt: ' + wat); return waarde; };

async function eens(w, naam, maak) {
  const kast = w.lusKast || (w.lusKast = {});
  if (!(naam in kast)) kast[naam] = await maak();
  return kast[naam];
}

/* De dag over n dagen, als jjjj-mm-dd. */
const dag = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

/* Het diepste object met deze tekst in een van zijn eigen velden. */
function metTekst(x, tekst) {
  if (!x || typeof x !== 'object') return null;
  for (const v of Object.values(x)) { const raak = metTekst(v, tekst); if (raak) return raak; }
  return x.id && Object.values(x).includes(tekst) ? x : null;
}

module.exports = { metTekst, keten, eens, moet, dag, Ketenbreuk };
