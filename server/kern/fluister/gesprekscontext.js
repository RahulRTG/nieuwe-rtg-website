/* Overgangsgrens voor algemeen gespreksgeheugen na de herstelronde voor
   automatische gezondheidscontext. Oude records hebben geen herkomstmarkering:
   niet wissen, raden op woorden of achteraf opwaarderen, maar niet naar het
   model sturen. Na een onbekende beurt gaat ook oudere context niet mee, zodat
   de modelgeschiedenis geen gaten krijgt. De huidige vraag blijft apart.

   De generatie wordt uitsluitend bij nieuwe serverbeurten gezet. Dit is een
   schema-/codegeneratie, GEEN toestemming, medische classificatie, handtekening
   of bescherming tegen iemand die de opslag kan herschrijven. Vrije invoer en
   overige contextbronnen vragen nog eigen controles. */
'use strict';
const GENERATIE = 1;
function geldig(b) {
  return b && typeof b === 'object' && !Array.isArray(b) &&
    Object.hasOwn(b, 'contextGeneratie') && b.contextGeneratie === GENERATIE &&
    Object.hasOwn(b, 'u') && typeof b.u === 'string' &&
    Object.hasOwn(b, 'a') && typeof b.a === 'string';
}
function voorModel(gesprek) {
  if (!Array.isArray(gesprek)) return [];
  let begin = gesprek.length;
  const bodem = Math.max(0, begin - 5);
  while (begin > bodem && geldig(gesprek[begin - 1])) begin--;
  return gesprek.slice(begin).flatMap(b => [
    { role: 'user', content: b.u }, { role: 'assistant', content: b.a }
  ]);
}
// Elke geslaagde wisopdracht vervangt de weetjeslijst. Vergelijk ook met de
// actuele collectie: een verwijderd profiel mag niet opnieuw verschijnen.
function bewaak(p, key, kijk) {
  const weetjes = p.weetjes;
  return () => kijk(key).weetjes !== weetjes || p.weetjes !== weetjes
    ? { status: 409, error: 'Uw geheugen is gewijzigd. Stel uw vraag opnieuw.' } : null;
}
// De gedeelde bron is een leesbasis, niet de werkkopie van deze beurt.
// Geheugen en de bronrijen voor stand/seintjes blijven aan dezelfde beurt
// gebonden. Handmatige voorstellen blijven bij hun eigen mutatie-eigenaar.
function bindGedeeld({ lees = () => undefined, ververs, leesContext }) {
  const beeld = p => JSON.stringify([p?.weetjes || [], p?.gesprek || [], p?.focus || {}, p?.wisOntvangst || null, leesContext?.()]);
  const eerste = lees(), bestond = !!eerste, basis = beeld(eerste);
  const authority = () => true;
  authority.ververs = async () => {
    if (typeof ververs !== 'function') return false;
    await ververs();
    return require('../../db/verzoekcontext').zonder(() => {
      const huidig = lees();
      return (!bestond || !!huidig) && beeld(huidig) === basis;
    });
  };
  return require('../consent').bindContext({ authority });
}
module.exports = { GENERATIE, voorModel, bewaak, bindGedeeld };
