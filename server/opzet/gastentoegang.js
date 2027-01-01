/* Gastdiensten hebben een afzonderlijke ingang per afnemer. Het lid kan
   eigen verzoeken en gegevens bedienen; de zaak voert uit, en alleen kantoor
   beoordeelt incidenten. Deze interfaces vervangen nooit de autorisatie in
   routes en domeinfuncties. Levensloop en puntenplafond zijn interne koppelingen.
   De broncontext en functies zonder afnemer blijven buiten de gedeelde kern. */
'use strict';
const gastdeur = require('./dienstinterface');
module.exports = ({ ervaring, paspoort, directpay, modebezorg }) => {
  const paspoortPubliek = { ...paspoort, PASPOORT_NIVEAUS: Object.freeze([...paspoort.PASPOORT_NIVEAUS]) };
  return Object.freeze({
    ervaringLid: gastdeur(ervaring, [
      'agendaVoor', 'annuleerItem', 'annuleerReservering', 'betaalNaloop', 'betaalSplits', 'favorietenVan',
      'isFavoriet', 'maakSplits', 'mijnReserveringen', 'mijnSplitsen', 'mijnWachtlijst', 'plaatsReview',
      'puntenVan', 'reserveerTafel', 'reviewsVoor', 'rsvpAnnuleer', 'tafelHerstel', 'toggleFavoriet', 'uitjesVergeet', 'verdienPunten',
      'verzilverPunten', 'voorkeurVan', 'zetOpWachtlijst', 'zetVoorkeur'
    ]),
    ervaringZaak: gastdeur(ervaring, [
      'annuleerItem', 'beslisReservering', 'isFavoriet', 'reserveringKomst', 'reserveringTafel', 'reviewReageer',
      'stortTerugNaarLid', 'tafelplanning', 'walkIn'
    ]),
    paspoortLid: gastdeur(paspoortPubliek, [
      'PASPOORT_NIVEAUS', 'paspoortBeslis', 'paspoortMijn', 'paspoortStatus', 'paspoortTrekIn'
    ]),
    paspoortZaak: gastdeur(paspoortPubliek, [
      'PASPOORT_NIVEAUS', 'paspoortBekijk', 'paspoortIncident', 'paspoortPartner', 'paspoortVraag'
    ]),
    paspoortKantoor: gastdeur(paspoortPubliek, [
      'paspoortBeoordeel', 'paspoortIncidenten'
    ]),
    directpayLid: gastdeur(directpay, [
      'dpBetaalDirect', 'dpBetaalVerzoek', 'dpMijnBetalingen', 'dpVerzoekenVoor'
    ]),
    directpayZaak: gastdeur(directpay, [
      'dpOntvangsten', 'dpVerzoekIntrek', 'dpVerzoekMaak'
    ]),
    modebezorgLid: gastdeur(modebezorg, [
      'mbAanvraag', 'mbAnnuleer', 'mbBetaal', 'mbCode', 'mbGeld', 'mbMijn', 'mbOntvangst', 'mbVergeet'
    ]),
    modebezorgZaak: gastdeur(modebezorg, [
      'mbGps', 'mbNeem', 'mbOverhandig', 'mbRetour', 'mbRoute', 'mbSetup', 'mbVerstuur', 'mbWinkelOverzicht'
    ]),
    ervaringReservering: gastdeur(ervaring, [
      'reserveerTafel'
    ]),
    puntenPlafond: gastdeur(ervaring, [
      'puntenKoppelPlafond'
    ]),
    paspoortLevensloop: gastdeur(paspoortPubliek, [
      'paspoortVervaldatumVan', 'paspoortGeboortejaarVan'
    ])
  });
};
