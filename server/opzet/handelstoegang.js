/* Handels- en beveiligingsdiensten geven iedere afnemer uitsluitend zijn
   bestaande bevoegdheden. Geen afnemer krijgt de interne opslagcontext of de
   beheerfuncties van een andere afnemer. De plaats- en leveringskoppelingen
   zijn afzonderlijke broninterfaces en zijn niet toegestaan aan routes. */
'use strict';
module.exports = ({ retail, autoverkoop, beveiliging }) => {
  const handelsdeur = (bron, namen) => Object.freeze(Object.fromEntries(namen.map(naam => {
    if (!Object.hasOwn(bron, naam) || bron[naam] === undefined)
      throw new Error('Handelsinterface mist ' + naam);
    return [naam, bron[naam]];
  })));
  return Object.freeze({
    retailLid: handelsdeur(retail, [
      'mijnApart', 'mijnStyling', 'retailCatalogus', 'retailIsRetail', 'vraagPaskamer', 'wishlistToggle'
    ]),
    retailZaak: handelsdeur(retail, [
      'ANNULEERGRONDEN', 'RETAIL_MATEN', 'RETAIL_SEIZOENEN', 'klantProfiel', 'legApart', 'pasVoorraad',
      'paskamerBreng', 'releaseDrop', 'retailAnnuleer', 'retailBon', 'retailState', 'retailVerkoop',
      'retailVerkoopTerug', 'stuurStyling', 'voegKlantnotitie', 'voorraadZoek', 'zetArtikel',
      'zetCollectie', 'zetKlantMaten'
    ]),
    autoverkoopLid: handelsdeur(autoverkoop, [
      'avAanbevolen', 'avInruil', 'avKoop', 'avMijnDeals', 'avProefrit', 'avShowroom', 'avTeken'
    ]),
    autoverkoopZaak: handelsdeur(autoverkoop, [
      'AUTOVERKOOP_BRANDSTOF', 'avBeslis', 'avDealerInbox', 'avVerwijderAuto', 'avZetAan', 'avZetAuto'
    ]),
    beveiligingZaak: handelsdeur(beveiliging, [
      'BEVEILIGING_ERNST', 'BEVEILIGING_SHIFTS', 'bevAanvraag', 'bevAanvraagLijst', 'bevBeslisAanvraag',
      'bevBeslisIncident', 'bevBudget', 'bevCommand', 'bevInklok', 'bevIsBeveiliging', 'bevMeldIncident',
      'bevMijnDiensten', 'bevPlanAuto', 'bevRondeCheckpoint', 'bevRondeKlaar', 'bevRondeStart',
      'bevRooster', 'bevSchrapDienst', 'bevSos', 'bevUitklok', 'bevVerwijderPost', 'bevZetBudget',
      'bevZetDienst', 'bevZetFunctie', 'bevZetPost'
    ]),
    retailLevering: handelsdeur(retail, [
      'retailIsRetail'
    ]),
    beveiligingPlaatsen: handelsdeur(beveiliging, [
      'bevPosten', 'bevIsBeveiliging', 'bevKoppelPlaats'
    ])
  });
};
