/* WAT EEN DUURZAME BUNDEL MOET NAKIJKEN ALS EEN save() ZIJN COLLECTIES NIET NOEMDE.

   Eén kale save() binnen bijeen() maakte de hele bundel "volledig", en een
   volledige duurzame commit serialiseert ELKE collectie om te zien wat er
   bewoog. Gemeten in De Beproeving van 16 december 2026: 432 collecties en
   5,8 MB JSON per commit, gemiddeld 38 ms synchroon op de lus, en 72% van alle
   opslagtijd in de lus-rondes boven de 65 ms. Het automatisch opladen bij een
   bestelling of een rit draagt zes van die kale saves.

   De gewone save() doet dit al jaren anders: hij kijkt na wat de
   mutatietracker aanwees, plus alle geldcollecties exact (./voorcheck.js).
   Dit bestand geeft de duurzame bundel dezelfde lijst, en verder niets:

     - wat de bundel zelf noemde (save.sleutels binnen de bundel);
     - ALLES wat de tracker sinds de laatste bevestigde commit zag bewegen,
       van wie dan ook -- dus ook wat dit verzoek vóór de bundel muteerde;
     - alle geldcollecties, exact, ongeacht de tracker. Dat is de regel
       "geld hangt nooit aan de aanwijzer" en die blijft woordelijk staan.

   Een duurzame commit slaat niets over: saveSqlite() draait hem met force, dus
   de tijdvensters van de voorcheck gelden hier niet. Een wijziging-op-zijn-
   plaats in een grote collectie staat dus in dezelfde FULL-commit.

   WANNEER HET TOCH DE VOLLEDIGE RONDE BLIJFT, en dat is steeds de voorzichtige
   kant: een andere opslag dan SQLite, een werkkopie zonder tracker, een
   collectie die verdween (een grafsteen schrijft alleen de volledige ronde),
   en een lege lijst. `undefined` betekent hier letterlijk "kijk alles na".

   WAT DIT NIET VANGT: een mutatie die de tracker niet ziet (een ruwe
   verwijzing van vóór de laatste commit, of een object dat geen gewone
   JSON-vorm heeft) in een collectie zonder geld. Die stond tot nu toe in
   dezelfde commit en komt nu met de volledige naronde, binnen het venster dat
   voor elke gewone save al gold. Daarom plant `naCommit` die naronde altijd:
   een duurzame commit deed dat zelf niet. Zie test/bundelbereik.test.js. */
'use strict';
const mutaties = require('./mutatietracker');
const { exactNodig } = require('./voorcheck');
const { collectieSleutels } = require('../opzet/begroting');

module.exports = ({ db, store, planNaronde }) => function bundelbereik(genoemd) {
  if (store !== 'sqlite' || !mutaties.isBewaakt(db.data)) return null;
  const sleutels = new Set(genoemd || []);
  for (const rij of mutaties.snapshot()) sleutels.add(rij.collectie);
  for (const k of sleutels) if (!Object.hasOwn(db.data, k)) return null;
  for (const k of collectieSleutels(db.data)) if (exactNodig(k)) sleutels.add(k);
  if (!sleutels.size) return null;
  return { sleutels: [...sleutels], naCommit: planNaronde };
};
