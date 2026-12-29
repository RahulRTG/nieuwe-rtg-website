/* LOOPT ER NOG WERK VAN DIT VERZOEK?

   Een route antwoordt vaak voordat haar functie klaar is: na res.json() komt nog een
   finally die een slot teruggeeft of een regel die iets opruimt. Wie een verzoek een
   tweede keer laat lopen (../db/herkans.js) mag pas beginnen als de eerste keer echt
   voorbij is, anders lopen ze door elkaar.

   De twee plekken die een route aanroepen (./foutisolatie.js en ../web/routing.js) geven
   hier de belofte door die zij terugkregen. Zonder houBij() telt er niets: buiten
   PostgreSQL bestaat er geen tweede keer en kost dit een blik op een veld. */
'use strict';

const LOOPT = Symbol('rtg.loopt');

function houBij(req) { req[LOOPT] = { aantal: 0, wachters: [] }; }

function volg(req, belofte) {
  const s = req && req[LOOPT];
  if (!s) return;
  s.aantal++;
  const af = () => { if (--s.aantal === 0) for (const w of s.wachters.splice(0)) w(); };
  belofte.then(af, af);
}

/* true zodra er niets meer loopt; false als dat na `ms` nog niet zo is. */
function stil(req, ms) {
  const s = req && req[LOOPT];
  if (!s || !s.aantal) return Promise.resolve(true);
  return new Promise((klaar) => {
    const klok = setTimeout(() => klaar(false), ms);
    s.wachters.push(() => { clearTimeout(klok); klaar(true); });
  });
}

/* Wacht op `belofte`, maar hoogstens `ms`. */
async function binnen(belofte, ms) {
  let klok;
  try { await Promise.race([belofte, new Promise(k => { klok = setTimeout(k, ms); })]); } finally { clearTimeout(klok); }
}

module.exports = { houBij, volg, stil, binnen };
