/* Routes "concern" (deel): EEN WERKRUIMTE LOSMAKEN VAN UW ENTITEIT, van buiten.

   De eigenaar koppelt een werkruimte aan zijn entiteit vanuit die werkruimte
   (server/bedrijf/tekengrens.js). Is hij daar uit dienst, dan komt hij er niet meer
   in, en stond de koppeling er voor altijd: met de tekengrenzen van zijn entiteit,
   en tot 22 december 2026 ook met betalingen van haar rekening.

   Hier maakt hij haar los vanaf de kant waar hij wel de baas is: zijn concern. Alleen
   de eigenaar van de entiteit (`mijn()`), en alleen een werkruimte die er nu aan
   hangt. Hij krijgt niets uit die werkruimte te zien; het journaal daar meldt dat hij
   dit deed. Welke werkruimtes er aan hangen, staat in ./rekening.js. */
'use strict';

module.exports = (kern, { mijn, stuur, nietGevonden }) => {
  const { app, auth, concern } = kern;

  app.post('/api/concern/entiteit/werkruimte/los', auth, async (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    stuur(res, await concern.concernWerkruimteLos(e, (req.body || {}).werkruimte));
  });
};
