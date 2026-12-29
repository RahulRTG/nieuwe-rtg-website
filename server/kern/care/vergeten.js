/* VERGETEN BIJ EEN ZORGAANBIEDER (AVG art. 17), gevraagd door ../vergeten/bestellingen.js.

   Zijn toestemmingen, vastleggingen en wachtplekken gaan weg, met de versleutelde medische
   context die erin staat. Staat die in een aparte kluis (`vaultRef`), dan eerst daar: bevestigt
   de kluis het niet, dan faalt de wissing en blijft de verwijzing om het opnieuw te proberen.

   De afspraak blijft bij de aanbieder, zonder zijn zorgprofiel en zonder verwijzing naar de
   intake. Het antwoord zegt bij welke afspraken er iets was gedeeld, zodat de aanbieder het
   opnieuw kan vragen. Geen save(): ../vergeten.js legt een wissing in een keer vast. */
'use strict';

module.exports = ({ C, aanbiederVan, healthVault }) => function careVergeet(key) {
  if (!key) return [];
  for (const i of C.kijk('careIntake')) {
    if (i.key !== key || !i.vaultRef) continue;
    if (!healthVault || healthVault.wis({ key, aanbiederId: i.aanbiederId, intakeId: i.id, versie: i.versie },
      [...(i.vaultEerder || []), { ref: i.vaultRef, versie: i.versie }]) !== true)
      throw new Error('care/vergeten: de kluis bevestigt het wissen van een intake niet');
  }
  for (const tak of ['careIntake', 'careVastlegging', 'careWachtlijst'])
    if (C.kijk(tak).some(x => x.key === key)) C.zetBak(tak, C.kijk(tak).filter(x => x.key !== key));
  return C.kijk('careBoekingen').filter(b => b.key === key).map(b => {
    const stond = !!(b.zorg || b.intake || b.zorgGedeeld || b.intakeId);
    for (const veld of ['zorg', 'intake', 'intakeId', 'intakeVersie', 'zorgGedeeld']) delete b[veld];
    return { supplierCode: (aanbiederVan(b.aanbiederId) || {}).supplierCode, ref: b.ref, datum: b.datum, status: b.status, stond };
  }).filter(b => b.supplierCode);
};
