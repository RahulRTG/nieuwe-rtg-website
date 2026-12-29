/* Kaartuitgifte en reisteruggave volgen dezelfde bevestigde Pay-boeking.
   Dit leest bewijs van Pay; het maakt geen boeking of tweede administratie. */
'use strict';

// Pay gebruikt epochmilliseconden; een ontvangen ISO-tijd blijft ook exact behouden.
const boekingstijdGeldig = at => typeof at === 'number'
  ? Number.isSafeInteger(at) && at >= 0 && Number.isFinite(new Date(at).getTime())
  : typeof at === 'string' && Number.isFinite(Date.parse(at)) && new Date(at).toISOString() === at;

function bevestigdeBoeking(antwoord, beweging) {
  const bewijs = antwoord?.boeking;
  return antwoord?.ok === true && !antwoord.error && bewijs &&
    typeof bewijs.id === 'string' && bewijs.id.trim() && boekingstijdGeldig(bewijs.at) &&
    ['van', 'naar', 'centen', 'soort', 'ref'].every(veld => bewijs[veld] === beweging[veld])
    ? bewijs : null;
}

module.exports = { bevestigdeBoeking, boekingstijdGeldig };
