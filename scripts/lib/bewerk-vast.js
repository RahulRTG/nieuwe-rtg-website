/* EEN BEHEEROPDRACHT ZEGT PAS "KLAAR" ALS HET OP SCHIJF STAAT.

   De gewone collectiebewerking mag uitgesteld schrijven: de json-stand bundelt wat
   binnen een kwart seconde komt, en een los proces is dan al weg. Een opdracht over
   drie collecties meldde er drie en schreef er een. In json en de geheugenstand
   schrijft dit dus zelf, meteen, en json gooit als dat niet lukt. SQLite en
   PostgreSQL leggen elke bewerking al in een eigen transactie vast. */
'use strict';
module.exports = async function bewerkVast(opslag, naam, werk) {
  const uit = await opslag.bewerkCollectie(naam, werk);
  if (opslag.STORE === 'json') require('../../server/db/snapshot').schrijfSnapshotNu({ vereist: true });
  if (opslag.STORE === 'geheugen') require('../../server/db/geheugen').schrijfGeheugenNu();
  return uit;
};
