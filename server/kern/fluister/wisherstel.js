/* Herbevestigt een voltooide wisbewerking, voert haar NOOIT opnieuw uit.
   De ontvangst staat bij het eigen profiel, in dezelfde opslag als de mutatie.
   De bestaande collectiepoort bewaart de actuele toestand inclusief later werk.
   Een ontvangst bewijst geen huidige leegte, backupverwijdering of autorisatie.
   Alleen via een actuele eigen sessie aanroepen; geen publieke statuszoeker. */
'use strict';
const { onzeker } = require('../../lib/opslagfout');
const geldig = v => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
module.exports = ({ store, bewerkCollectie }) => async (key, ontvangst) => {
  if (!geldig(ontvangst)) return { status: 400, error: 'De wisontvangst is ongeldig.' };
  if (!['json', 'sqlite'].includes(store) || typeof bewerkCollectie !== 'function')
    return { status: 503, error: 'Herbevestiging is voor deze opslag nog niet beschikbaar.' };
  let gecontroleerd = false;
  const onbekend = new Error('Wisontvangst niet gevonden.');
  try {
    await bewerkCollectie({ fluister: 'kaart', notifications: 'kaart' }, waarden => {
      const p = Object.hasOwn(waarden.fluister, key) && waarden.fluister[key];
      if (!p || !Object.hasOwn(p, 'wisOntvangst') || p.wisOntvangst !== ontvangst) throw onbekend;
      gecontroleerd = true;
      // Niets vervangen of wissen. Ook nieuwe meldingen blijven bestaan.
    }, { duurzaam: true });
    return gecontroleerd ? { ok: true, herbevestigd: true } : onzeker();
  } catch (e) {
    if (e === onbekend) return { status: 409, error: 'Deze wisontvangst is niet meer beschikbaar. Er is niets opnieuw gewist.' };
    return onzeker();
  }
};
