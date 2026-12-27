/* DE BEOORDELINGEN VAN EEN ZAAK (db.data.reviews): wat er te lezen is, en wat er
   overblijft als de schrijver zijn gegevens laat verwijderen.

   HET CIJFER BLIJFT, DE MENS NIET (AVG art. 17). Zijn codenaam, zijn sleutel, zijn woorden
   en de bestelling waar het over ging gaan eruit; zijn score blijft meetellen. Het
   gemiddelde van een zaak hoort niet te verschuiven omdat iemand weggaat, en het staat als
   lopende som apart (reviewStats, ./rating.js).

   ZO'N BEOORDELING STAAT OP GEEN LIJST MEER. Er valt niets aan te lezen: een rij sterren
   zonder naam en zonder woorden, met op het scherm van de zaak een leeg invoerveld om erop
   te reageren. Wat de zaak eronder schreef verdwijnt dus mee van het scherm. Het blijft van
   haar en blijft bewaard, zonder de naam. Elke lijst leest daarom `vanZaak` (het openbare
   overzicht, de pagina van RTG Eten, het scherm van de zaak, het opzoeken van een
   beoordeling om op te reageren) of zeeft met `leesbaar` (de lijsten op kantoor).

   De schrijvers staan in ./leden/waardering.js en routes/gast/eten.js. */
'use strict';
const heelnaam = require('../../lib/heelnaam');

const leesbaar = (r) => !!r && !r.gewist;
/* Wat er bij deze zaak te lezen is, de nieuwste eerst. */
const vanZaak = (db, code) => (db.data.reviews || []).filter((r) => leesbaar(r) && r.supplierCode === code);

/* Op sleutel, en op codenaam alleen waar een oude rij geen sleutel draagt. In het antwoord
   van een zaak, onder wiens beoordeling ook, gaat alleen de naam eruit. */
function vergeet(db, key, codenaam) {
  const naam = heelnaam(codenaam);
  let geraakt = 0;
  for (const r of db.data.reviews || []) {
    if (!r) continue;
    if (r.reactie && naam.noemt(r.reactie.tekst)) r.reactie.tekst = naam.zonder(r.reactie.tekst, heelnaam.WEG);
    if (r.gewist || (!(key && r.key === key) && !(codenaam && !r.key && r.codename === codenaam))) continue;
    Object.assign(r, { key: null, codename: null, tekst: '', ref: null, gewist: true });
    geraakt++;
  }
  return geraakt;
}

module.exports = { leesbaar, vanZaak, vergeet };
