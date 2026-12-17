/* ============================================================================
   DE LUSMONSTERS VAN DE STORM, EN WAT ER NIET KWAM.

   De Beproeving (scripts/beproeving.js) vraagt tijdens de storm elke drie
   seconden de event-loop-vertraging van de server op, met lusVanServer uit
   ./belasting.js. Die geeft null bij vier seconden stilte op de socket, bij
   een ander antwoord dan 200 en bij een scrape zonder lusregels, en de storm
   liet zo'n monster stil vallen: de meters werden over de rest berekend en
   niemand zag dat er een ontbrak. Midden in de storm haalt het volgende
   monster een gemist monster voor de max in (de histogram in
   server/meting-lus.js is cumulatief sinds de start), maar het LAATSTE haalt
   niemand in. Valt dat weg, dan missen eventLoopP99Ms en eventLoopMaxMs het
   einde van de storm, waar de lus het drukst is. Een scrape in plakken
   (server/meting-lijf.js) duurt onder volle last langer dan een in een stuk,
   en de herkeuring zag er zo twee wegvallen.

   Dit TELT alleen. `monsters` is dezelfde rij als voorheen: alleen wat er
   kwam, in de volgorde van aankomst. De time-out, de rij en hoe de meters
   daaruit worden berekend blijven zoals ze waren. `laatste` zegt hoe de
   laatst gevraagde afliep: ontvangen, gemist, of nog onderweg.

   Een eigen module en niet in ./belasting.js: die meet, dit houdt alleen bij
   wat er van de metingen terugkwam. `lees` is de vraag zelf (in de storm
   lusVanServer); een fout of een gegooide aanroep telt als gemist.
   ========================================================================== */
'use strict';

function lusBemonstering(lees) {
  const monsters = [], uitkomst = [];
  let gemist = 0;
  return {
    monsters,
    vraag() {
      const nr = uitkomst.push('onderweg') - 1;
      return new Promise((ja) => ja(lees())).catch(() => null).then((v) => {
        if (v) { monsters.push(v); uitkomst[nr] = 'ontvangen'; } else { gemist++; uitkomst[nr] = 'gemist'; }
      });
    },
    stand() {
      const gevraagd = uitkomst.length;
      return { gevraagd, ontvangen: monsters.length, gemist, onderweg: gevraagd - monsters.length - gemist,
        laatste: gevraagd ? uitkomst[gevraagd - 1] : null };
    }
  };
}

module.exports = { lusBemonstering };
