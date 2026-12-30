/* Payroll OS: IS WIE TEKENT EEN ANDER MENS DAN DE MANAGER? (30 december 2026)

   Zonder deze vraag maakt een manager een tweede RTG-account en tekent daarmee zijn eigen
   loon. Wie met een code tekent, is daarom door RTG op identiteit gekeurd (A3) en is
   aantoonbaar iemand anders dan elke manager in de run. Dat antwoord komt uit de
   identiteitskluis (accounts/zelfdemens.js): 'ander', 'zelfde' of 'onbekend', en alleen
   'ander' telt. Er gaat geen naam, datum of nummer de kluis uit.

   DE PRIJS: twee mensen met dezelfde geboortedatum zijn voor de kluis 'onbekend'. Dan
   tekent een andere accountant, of RTG. */
'use strict';

module.exports = ({ accounts, fout }) => {
  const leden = (r, alleenManagers) => r.stroken.map(s => accounts.getStaffByIdAny(Number(s.staffId)))
    .filter(st => st && st.member_id != null && (!alleenManagers || st.role === 'manager')).map(st => Number(st.member_id));
  const vergelijk = (lid, ander) => accounts.zelfdeMens('user-' + lid, 'user-' + ander);

  const ikZelfInRun = (r, lid) => lid != null && leden(r).some(x => x === Number(lid) || vergelijk(lid, x) === 'zelfde');
  /* Zonder gekeurde manager valt er niets te vergelijken en werkt geen enkele code. */
  const managersGekeurd = r => leden(r, true).every(x => accounts.isVergelijkbaar(x));

  /* Waarom dit account deze run niet mag tekenen, of null. */
  function bezwaarTegen(r, lid) {
    if (ikZelfInRun(r, lid)) return fout(403, 'U staat zelf in deze loonrun. Iemand anders moet tekenen.');
    if (!accounts.isGekeurd(lid))
      return fout(403, 'RTG heeft uw identiteit nog niet gekeurd. Doe dat eerst in de RTG-app. Daarna kunt u tekenen.', 'KEURING_ONTBREEKT');
    if (leden(r, true).some(x => vergelijk(lid, x) !== 'ander'))
      return fout(403, 'Wij kunnen niet vaststellen dat u iemand anders bent dan de manager in deze loonrun. Laat een ander tekenen, of vraag RTG.', 'ANDER_MENS_ONBEWEZEN');
    return null;
  }
  return { ikZelfInRun, bezwaarTegen, managersGekeurd };
};
