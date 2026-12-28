/* Eén waarheid voor synthetische RTG-data.

   De vier echte werelden kennen geen demo-stand. Voor geautomatiseerde
   toetsen bestaat één expliciete, geïsoleerde omgeving: Magnaat Test. De
   nieuwe vlag is RTG_MAGNAAT_TEST=1. RTG_DEMO=1 blijft uitsluitend binnen
   NODE_ENV=test als tijdelijke compatibiliteit voor oudere toetsen werken;
   op een gewone lokale, staging- of productie-start doet die vlag niets.

   Daardoor kan een vergeten omgevingsvariabele nooit voorbeeldaccounts,
   voorbeeldzaken of fictieve betalingen in de echte versie openen. */
'use strict';

function actief(env) {
  env = env || process.env;
  if (env.NODE_ENV === 'production') return false;
  if (env.RTG_MAGNAAT_TEST === '1') return true;
  return env.NODE_ENV === 'test' && env.RTG_DEMO === '1';
}

/* DE DEMOWACHTWOORDEN, van de eigenaar en van het personeel, op EEN plek. Zij staan in de broncode en
   zijn dus geen geheim: buiten Magnaat Test openen zij niets, ook niet als een database ooit als demo
   draaide en het account er nog mee staat (accounts/wachtwoord.js). Een echt wachtwoord kunnen zij niet
   zijn: dat telt minstens zes tekens. De eigenaar zet dan een eigen wachtwoord via "wachtwoord vergeten". */
const DEMO_WACHTWOORD = 'Imran', DEMO_PERSONEEL = 'werk';
const demoPersoneelswachtwoord = () => process.env.DEMO_STAFF_PASS || DEMO_PERSONEEL;
const demoWachtwoorden = env => [DEMO_WACHTWOORD, DEMO_PERSONEEL, env.DEMO_PASS, env.DEMO_STAFF_PASS].filter(Boolean);
function demoWachtwoordDicht(wachtwoord, env) {
  env = env || process.env;
  return !actief(env) && demoWachtwoorden(env).includes(String(wachtwoord));
}
// De demo-eigenaar (opzet/demo-eigenaar.js), met een verzonnen telefoonnummer. Is de demo voorbij, dan gaat dit account dicht.
const DEMO_EIGENAAR = Object.freeze({ username: 'Rahul', realName: 'Rahul Imran Ismail' });
const DEMO_TELEFOON = '+31612345678';

function status(env) {
  const test = actief(env);
  return { omgeving: test ? 'magnaat-test' : 'echt', testomgeving: test };
}

module.exports = { actief, status, DEMO_WACHTWOORD, DEMO_TELEFOON, DEMO_EIGENAAR, demoPersoneelswachtwoord, demoWachtwoordDicht };
