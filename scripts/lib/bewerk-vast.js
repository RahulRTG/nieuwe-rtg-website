/* EEN BEHEEROPDRACHT ZEGT PAS "KLAAR" ALS HET OP SCHIJF STAAT.

   De gewone collectiebewerking mag uitgesteld schrijven: de json-stand bundelt wat
   binnen een kwart seconde komt, en een los proces is dan al weg. Een opdracht over
   drie collecties meldde er drie en schreef er een. `duurzaam` wacht op de opslag en
   gooit als die niets bevestigt; de geheugenstand kent dat niet en schrijft hier zelf. */
'use strict';
module.exports = async function bewerkVast(opslag, naam, werk) {
  if (opslag.STORE !== 'geheugen') return opslag.bewerkCollectie(naam, werk, { duurzaam: true });
  const uit = await opslag.bewerkCollectie(naam, werk);
  require('../../server/db/geheugen').schrijfGeheugenNu();
  return uit;
};
