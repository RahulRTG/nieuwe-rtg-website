/* ============================================================================
   HET KLANTBEELD VAN EEN SERVICEZAAK -- voortgang zonder interne besturing.

   Team, eigenaar, weging en Rahul-routering blijven in het kantoorbeeld. De
   melder ziet de eigen zaak en het gesprek, zonder dat interne overdrachten als
   klantbelofte of als verborgen label naar buiten lekken.
   ========================================================================== */
'use strict';

const { STANDEN } = require('./klassen');

module.exports = function maakMelderbeeld(kort) {
  function kortMelder(z) {
    const k = kort(z);
    delete k.team;
    delete k.eigenaar;
    delete k.prioriteit;
    delete k.prioriteitNaam;
    delete k.openReactie;
    return k;
  }

  function tijdlijnVoorMelder(z) {
    const intern = new Set(['rahulTriage', 'rahulAdvies', 'team', 'eigenaar', 'prioriteit']);
    return z.tijdlijn.filter(r => !intern.has(r.wat)).map(r => {
      const regel = Object.assign({}, r);
      if (regel.wat === 'stand' && regel.door === 'systeem' &&
          /^Zaak aangemaakt en toegewezen aan /.test(regel.notitie || '')) delete regel.notitie;
      return regel;
    });
  }

  return { kortMelder, tijdlijnVoorMelder };
};

/* EEN AFGERONDE ZAAK WAAROP DE MELDER DAARNA NOG IETS SCHREEF. De stand blijft
   zoals een mens hem zette, maar de zaak telt weer als werk tot een medewerker
   antwoordt of de stand opnieuw zet. Afgeleid uit de tijdlijn, geen veld. */
const eind = z => !!(STANDEN[z.stand] || {}).eind;
function openReactie(z) {
  if (!eind(z)) return false;
  for (let i = z.tijdlijn.length - 1; i >= 0; i--) {
    const r = z.tijdlijn[i];
    if (r.wat === 'stand' || (r.wat === 'bericht' && r.van === 'mens')) return false;
    if (r.wat === 'bericht' && r.van === 'melder') return true;
  }
  return false;
}

/* Welke stand de melder hoort te horen: een einde, of dat er op hem wordt
   gewacht. De andere standen zijn werkverdeling. De notitie van de medewerker
   gaat niet mee: die is voor het kantoor geschreven. */
const STAND_BERICHT = {
  opgelost: 'Uw vraag staat op opgelost. Klopt dat niet, reageer dan in het gesprek.',
  gesloten: 'Uw vraag is gesloten. Klopt dat niet, reageer dan in het gesprek.',
  wachtOpMelder: 'RTG wacht op uw antwoord. Open het gesprek om te reageren.'
};

module.exports.openReactie = openReactie;
module.exports.werk = z => !eind(z) || openReactie(z);
module.exports.STAND_BERICHT = STAND_BERICHT;
