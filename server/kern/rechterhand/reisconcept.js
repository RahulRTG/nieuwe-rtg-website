/* Een bewuste overdracht naar het eigen Reisboek. Bronversie, ontvangst en
   reis landen onder één opslaggrendel. De bron blijft een tijdelijk Rahul-
   concept; het lid verwijdert de bewaarde voorbereiding in het Reisboek.
   Geen aanvraag, aanbodselectie, boeking, betaling of bericht. */
'use strict';
const { voorBewaren } = require('../fluister/reis/reisconcept');
const levensdossier = require('../levensdossier');
module.exports = ({ bewerkCollectie, rid, nu }) => async (key, b) => {
  const ref = b && b.concept;
  if (!ref || !/^RW-[0-9A-F]{10}$/.test(ref.id || '') ||
      !Number.isSafeInteger(ref.versie) || ref.versie < 1 || b.id)
    return { status: 400, error: 'Kies een eigen concept met de actuele versie.' };
  if (typeof bewerkCollectie !== 'function')
    return { status: 503, error: 'Uw reisvoorbereiding kon niet worden vastgelegd.' };
  try {
    return await bewerkCollectie({ fluister: 'kaart', lifestyle: 'kaart' }, bron => {
      const leven = levensdossier.opCollectie(bron.lifestyle).voor('rechterhand');
      const ontvangsten = leven.leesVeld(key, 'reisConceptOntvangsten');
      const reizen = leven.leesVeld(key, 'reizen'), oud = ontvangsten[ref.id];
      if (oud) {
        const reis = reizen.find(r => r.id === oud.reisId);
        if (!reis) return { status: 410, error: 'Deze voorbereiding is al bewaard en daarna verwijderd. Er is geen nieuwe reis gemaakt.' };
        if (oud.versie !== ref.versie)
          return { status: 409, error: 'Een eerdere versie staat al in uw reisboek. Open die voorbereiding om verder te werken.' };
        return { status: 200, ok: true, herhaald: true, reis };
      }
      const op = nu(), gelezen = voorBewaren(bron.fluister, key, ref, op);
      if (gelezen.error) return gelezen;
      if (reizen.length >= 100 || Object.keys(ontvangsten).length >= 500)
        return { status: 400, error: 'Uw reisboek kan nu geen nieuwe voorbereiding bewaren.' };
      const v = gelezen.waarden;
      const reis = { id: rid(), at: op, naam: 'Reis naar ' + v.bestemming,
        bestemming: v.bestemming, van: '', tot: '', notitie: '',
        legs: [], verblijven: [], documenten: [], programma: [],
        voorbereiding: { bron: { soort: 'reiswens', id: ref.id, versie: ref.versie }, waarden: v, bewaardOp: op } };
      leven.veld(key, 'reizen').unshift(reis);
      leven.veld(key, 'reisConceptOntvangsten')[ref.id] = { reisId: reis.id, versie: ref.versie };
      return { status: 200, ok: true, herhaald: false, reis };
    }, { duurzaam: true, verzoekdeelnemers: true });
  } catch (e) {
    console.warn('[reisconcept] overdracht niet bevestigd:', e.message);
    return { status: 503, error: 'Bewaren is niet bevestigd. Probeer hetzelfde concept opnieuw; er wordt geen tweede reis gemaakt.' };
  }
};
