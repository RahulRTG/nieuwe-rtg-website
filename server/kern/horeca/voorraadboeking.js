/* Horeca (kern): DE VOORRAAD VAN EEN REKENING -- een keer eraf, en een keer terug.

   Een rekening kan op drie plekken betaald raken: aan de kassa, door de gast
   zelf (bon, tegoed, kamer) en online bij RTG Eten. Alleen de kassa boekte de
   ingredienten af. Dezelfde maaltijd ging dus wel of niet van de voorraad,
   afhankelijk van wie er op betalen drukte.

   HET SPOOR IS WAT ER WERKELIJK AF GING, per artikel, en niet het recept. Een
   recept kan tussen de bestelling en de annulering veranderen; dan zou de
   voorraad met een ander getal terugkomen dan er afging. Het spoor is meteen
   het bewijs dat er geboekt is, ook als er niets te boeken viel. */
'use strict';

module.exports = ({ keuken, nu }) => {
  function boekRekeningAf(rek, zaak, bron) {
    if (!zaak || !keuken || !keuken.boekVerkoopAf) return false;
    if (rek.voorraadSpoor || rek.voorraadGeboekt) return false;
    const spoor = [];
    rek.voorraadGeboekt = keuken.boekVerkoopAf(zaak, (rek.regels || [])
      .filter(r => !r.bezorgkosten && !r.gecorrigeerd).map(r => ({ name: r.naam, qty: r.aantal })),
    bron || 'horeca ' + (rek.tafel || rek.kanaal), spoor) || 0;
    rek.voorraadSpoor = spoor;
    return true;
  }

  /* Alleen voor een bestelling die de keuken nooit heeft aangeraakt. Wat al in
     de pan ging, is gebruikt; dat komt niet terug door een knop. */
  function zetRekeningTerug(rek, zaak, bron) {
    if (!zaak || !keuken || !keuken.boekVerkoopTerug || !rek.voorraadSpoor || rek.voorraadTerugAt) return false;
    keuken.boekVerkoopTerug(zaak, rek.voorraadSpoor, bron);
    rek.voorraadTerugAt = nu();
    return true;
  }

  return { boekRekeningAf, zetRekeningTerug };
};
