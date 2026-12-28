/* Een destructief geheugencommando vraagt een losse, expliciete opdracht.
   Beoordeel de oorspronkelijke invoer: de gesprekslimiet mag een ontkenning
   achteraan niet afsnijden. Citaten en vragen zijn geen toestemming. */
'use strict';
module.exports = async function wisopdracht(invoer, key, vergeet) {
  if (typeof invoer !== 'string') return { status: 400, error: 'Typ uw vraag als tekst.' };
  const tekst = invoer.trim();
  if (/^vergeet[ \t]+alles[.!]?$/i.test(tekst)) {
    const r = await vergeet(key, 'alles');
    if (r.error) return r.opslagUitkomst === 'onzeker' ? { ...r, gewist: true } : r;
    return { ok: true, antwoord: 'Dit Rahul-geheugen is gewist: weetjes, gesprek, gebruikstellers, sparonderwerpen, open voorstellen en onze beurten in uw chat. Wat u aan RTG zelf schreef, blijft staan. We beginnen met een schone lei.', geleerd: true, gewist: true, pakte: true };
  }
  if (/\bvergeet\s+alles\b/i.test(tekst)) return {
    ok: true, pakte: true,
    antwoord: 'Ik heb niets gewist. Alleen de losse opdracht "vergeet alles" wist dit Rahul-geheugen. Een vraag, citaat of langere zin voert die opdracht niet uit.'
  };
  return null;
};
