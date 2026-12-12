/* Leest uitsluitend de toezeggingen van Mecenaat en vertaalt hun eigen
   euro-eenheid naar de geldgraaf. Heeft geen schrijf- of opslagcapability. */
'use strict';
const { feit, LINK } = require('./hulp');
module.exports = (kijk) => {
  /* MECENAAT: de open toezeggingen. Betaalde giften blijven bij het domein
     zelf (het mecenaat-scherm toont ze al; de graaf hoeft niets dubbel te
     tonen). Alleen periode 'maand' wordt herhaling 'maandelijks': de
     feitvorm kent geen kwartaal of jaar, en een kwartaalgift als maandelijks
     projecteren zou drie keer te veel lasten verzinnen -- dan liever
     eenmalig op zijn datum. */
  function mecenaatFeiten(key) {
    /* kijk-variant: kern.rechterhandDossier.mecenaat() gaat via L() en ZET het lifestyle-dossier
       op voor wie alleen keek (zie het waarom in kern/rechterhand/mecenaat.js).
       Een graaf die belooft alleen te lezen, hoort dat ook te doen. */
    const giften = kijk(key);
    const uit = [];
    for (const g of giften) {
      if (g.betaald) continue;
      uit.push(feit({
        /* MAAL HONDERD, en dat is geen slordigheid maar de uitzondering die
           dit huis heeft: mecenaat bewaart HELE EURO'S, niet centen (zie
           kern/rechterhand/mecenaat.js en de opmerking in
           public/apps/geld/mecenaat.js). Stond het er rauw, dan telde een
           toezegging van 500 euro als vijf euro mee in de lasten, de
           vooruitblik en de verwachtingszin, en ging de gift-bevestiging van
           het beleid vrijwel nooit af. De omzetting hoort bij de bron, hier,
           een keer -- precies zoals payroll dat hierboven ook doet. */
        soort: 'toezegging', titel: g.doel, centen: Math.round((Number(g.bedrag) || 0) * 100), richting: 'uit',
        wanneer: g.datum || null,
        herhaling: g.periode === 'maand' ? 'maandelijks' : null,
        tijd: g.at, bron: 'mecenaat', link: LINK('mecenaat')
      }));
    }
    return uit;
  }

  return mecenaatFeiten;
};
