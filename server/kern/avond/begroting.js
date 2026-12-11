/* Begroting van een avond: bekende prijzen, onbekende stappen en het
   plafond per persoon. De planlaag bezit opslag, klok en boekingen. */
'use strict';
  /* ---------- het budget ----------
     Per persoon, want zo denkt een gezelschap erover. De fooi zit er als RUIMTE
     in en niet als bedrag: fooi wordt nooit voorgevuld (dezelfde regel als in
     de horeca-kern), maar een budget dat er geen plek voor laat, klopt niet. */
  function budget(stappen, { plafondPP, personen }) {
    const som = stappen.reduce((t, s) => t + (s.centenPP || 0), 0);
    const onbekend = stappen.filter(s => s.centenPP == null).length;
    const p = Math.max(1, Math.min(40, parseInt(personen, 10) || 1));
    const plafond = Math.max(0, parseInt(plafondPP, 10) || 0);
    return {
      perPersoon: som, totaal: som * p, personen: p, onbekend,
      /* Van hoeveel stappen we de prijs NIET weten. Zonder dit getal leest een
         bedrag onder een plan als "dit is wat het kost", terwijl er een club in
         zit waarvan we geen kaart hebben. */
      let: onbekend ? 'Van ' + onbekend + ' stap(pen) weten we de prijs niet; die zitten hier niet in.' : null,
      plafondPP: plafond || null,
      past: !plafond || som <= plafond,
      overPP: plafond && som > plafond ? som - plafond : 0,
      ruimtePP: plafond ? Math.max(0, plafond - som) : null
    };
  }


module.exports = budget;
