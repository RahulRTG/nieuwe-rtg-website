/* Foundation OS, deel "vergeet": wat er bij de RTFoundation weggaat als een lid zijn account
   laat wissen (../vergeten.js), en wat er in de download van zijn gegevens hoort
   (../identiteit/gegevensuitvoer.js). Elk deel weet zelf wat van het lid is en wat van een
   ander blijft; hier staat alleen wie er aan de beurt is. */
'use strict';
module.exports = ({ gift, aanmelding }) => ({
  vergeet(key, codenaam) {
    if (codenaam) { gift.maand.vergeet(codenaam); gift.plan.vergeet(codenaam); gift.machtiging.vergeet(codenaam); }
    if (key) aanmelding.vergeet(key);
  },
  uitvoer: (key, codenaam) => ({
    vrijwilligerswerk: key ? aanmelding.mijn(key).dossiers || [] : [],
    maandgift: codenaam ? gift.maand.mijn(codenaam) : null,
    meerjarigeGiften: codenaam ? gift.plan.uitvoer(codenaam) : [],
    machtigingen: codenaam ? gift.machtiging.mijn(codenaam).machtigingen : []
  })
});
