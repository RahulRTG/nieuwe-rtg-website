/* De meldingenlaag bezit de verwijdering van haar eigen afgeleide records.
   Geen losse save: de aanroeper bewaart dit samen met de geheugenmutatie via
   de bestaande opslagweg. Dit is geen duurzame commit- of wisgarantie. */
'use strict';
module.exports = ({ db, DEMO, gedeeldePassen }) => key => {
  if (typeof key !== 'string' || !key || (!DEMO && gedeeldePassen.has(key)))
    return { status: 403, error: 'Geen persoonlijke meldingenbak.' };
  const bakken = db.data.notifications;
  if (bakken === undefined) return { ok: true, verwijderd: 0 };
  if (!bakken || typeof bakken !== 'object' || Array.isArray(bakken))
    return { status: 503, error: 'De meldingen kunnen nu niet worden gewist.' };
  if (!Object.hasOwn(bakken, key)) return { ok: true, verwijderd: 0 };
  const bron = bakken[key];
  if (!Array.isArray(bron)) return { status: 503, error: 'De meldingen kunnen nu niet worden gewist.' };
  // Geen trefwoordfilter: de bronrelatie van oude herinneringen ontbreekt.
  // Andere domeinen en andere ontvangers zijn geen onderdeel van deze actie.
  const over = bron.filter(n => n?.scope !== 'fluister');
  if (over.length !== bron.length) bakken[key] = over;
  return { ok: true, verwijderd: bron.length - over.length };
};
