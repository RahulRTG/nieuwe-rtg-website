/* Externe Reisboek-mutaties bevestigen pas na de bestaande collectiecommit.
   Dezelfde synchrone domeinschrijvers werken op een geïsoleerd levensdossier;
   interne aanroepers behouden hun eigen transactieverantwoordelijkheid. */
'use strict';
const maakReisboek = require('./reisboek');
const levensdossier = require('../levensdossier');
module.exports = (ctx, bewerkCollectie) => async (handeling, key, b) => {
  if (!['reisZet', 'reisWeg', 'reisItem', 'reisItemWeg'].includes(handeling))
    return { status: 400, error: 'Onbekende reisboekhandeling.' };
  if (typeof bewerkCollectie !== 'function')
    return { status: 503, error: 'Uw reisboek kan nu niet worden bewaard.' };
  try {
    return await bewerkCollectie({ lifestyle: 'kaart' }, bron => {
      const leven = levensdossier.opCollectie(bron.lifestyle).voor('rechterhand');
      const boek = maakReisboek({ ...ctx, save: () => {}, L: k => {
        leven.veld(k, 'reizen'); return leven.lees(k);
      } });
      return boek[handeling](key, handeling === 'reisWeg' ? String(b.id || '') : b);
    }, { duurzaam: true, verzoekdeelnemers: true });
  } catch (e) {
    console.warn('[reisboek] schrijven niet bevestigd:', e.message);
    return { status: 503, error: 'Deze wijziging is niet bevestigd. Lees uw reisboek opnieuw voordat u verdergaat.' };
  }
};
