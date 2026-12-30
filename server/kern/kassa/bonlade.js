/* DE BONLADE: een kassabon erbij, op een plek.

   Negen plekken in huis legden een bon bovenop de lade van een zaak, en acht daarvan
   gooiden alles na de driehonderdste weg. Een druk restaurant haalt dat in een paar dagen.
   Dan klopt de maand niet meer, en een open kamerrekening kon ongemerkt verdwijnen. De
   winkelkassa bewaarde er al twintigduizend; die grens geldt nu voor elke zaak.

   Een open rekening op kamer of tafel valt nooit af: daar moet nog voor betaald worden.
   `volledigSinds` zegt vanaf welk moment de lade zeker compleet is, of null als er niets
   af kan zijn gevallen. Een lade met minstens de oude driehonderd bonnen kan ooit zijn
   afgekapt; dan is zij compleet vanaf haar oudste bon. */
'use strict';

const HOUDT = 20000, OUDE_GRENS = 300;
const open = (b) => !!b && (b.method === 'kamer' || b.method === 'tafel') && !b.settled;

/* Een nieuwe lijst, nieuwste vooraan. */
function bonErbij(lade, bon) {
  const alle = [bon, ...(lade || [])];
  return alle.length <= HOUDT ? alle : alle.slice(0, HOUDT).concat(alle.slice(HOUDT).filter(open));
}

function volledigSinds(lade) {
  const n = (lade || []).length;
  return n < OUDE_GRENS ? null : lade[Math.min(n, HOUDT) - 1].at || null;
}

module.exports = { HOUDT, bonErbij, volledigSinds };
