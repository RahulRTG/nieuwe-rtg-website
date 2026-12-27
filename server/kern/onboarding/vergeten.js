/* Onboarding (deelmodule): VERGETEN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   WEG GAAT WAT HET LID ZELF INVULDE: naam, adres, telefoon, en wat er uit zijn paspoort kwam.
   Dat bleef na "verwijder mijn gegevens" onder zijn sleutel staan.

   DE GETEKENDE OVEREENKOMST BLIJFT, MET DE NAAM DIE HIJ TYPTE. Dat is het bewijs van zijn
   akkoord, en hoe lang RTG dat bewaart is niet vastgelegd. Weggooien kan niet terug, dus dat
   besluit neemt de eigenaar; tot dan staat deze plek als open punt in test/vergeten.test.js.
   Van wie nooit tekende blijft hier niets over. */
'use strict';
const doorgang = require('../vergeten/doorgang');
const BEWIJS = ['ondertekend', 'ondertekeningen'];

module.exports = ({ db }) => function onboardingVergeet(key) {
  const tak = doorgang(db);
  const profielen = tak('onboarding') && tak('onboarding').profielen;
  const p = profielen && profielen[key];
  if (!p) { if (profielen) delete profielen[key]; return; }
  const bewijs = Object.fromEntries(BEWIJS.filter((v) => p[v] && Object.keys(p[v]).length).map((v) => [v, p[v]]));
  if (Object.keys(bewijs).length) profielen[key] = { velden: {}, ...bewijs };
  else delete profielen[key];
};
