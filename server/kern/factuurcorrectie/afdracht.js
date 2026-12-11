/* Een factuurcorrectie aantekenen bij een eerdere Foundation-afdracht.
   Het bewijs zegt expliciet dat de afdracht niet teruggehaald of verplaatst is. */
'use strict';
module.exports = ({ fonds, db }) => {
  /* De correctieregel op de afdracht. Hij zet GEEN status om en haalt niets
     weg: de afdracht is echt gebeurd. */
  function merkAfdracht(inv, regel) {
    if (!fonds || !fonds.isAbonnement || !fonds.isAbonnement(inv.desc)) return;
    const rijen = (db.data && db.data.fondsAfdrachten) || [];
    const a = rijen.find(x => x && x.invoiceId === inv.id);
    if (!a) return;
    a.correctie = {
      factuurCorrectieId: regel.id, grond: regel.grond, reden: regel.reden,
      door: regel.door, at: regel.at,
      geld: {
        stand: 'nietGeregeld',
        uitleg: 'De factuur onder deze afdracht is gecorrigeerd en het lid heeft zijn geld terug. ' +
          'De afdracht zelf is NIET teruggehaald: er is geen positie van de RTFoundation om aan te ' +
          'betalen (GIFT.md). Een mens handelt dit af met de stichting; dit systeem heeft hiervoor ' +
          'niets verplaatst.'
      }
    };
  }

  return { merkAfdracht };
};
