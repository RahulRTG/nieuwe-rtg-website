/* EEN HANDELING DIE METEEN VASTSTAAT, OVER VASTE BAKKEN.

   Een gewoon verzoek legt met PostgreSQL pas vast bij het antwoord, tegen de stand waarmee
   het begon. Dat is te laat voor werk dat onderweg lang wacht (een taalmodel dat nadenkt,
   kern/marketing/proza.js) en te los voor werk dat twee servers tegelijk doen (de PR-klok,
   kern/salon/gepland.js). Zulk werk gaat door bewerkCollectie: een eigen korte transactie met
   een slot, die vaststaat terwijl het verzoek nog loopt.

   DE BAKKEN STAAN VAST. Een router krijgt geen bewerkCollectie (opzet/kernlaag5f.js); hij
   krijgt van de opzet een slot over precies de bakken van een domein.

   `werk(bakken)` is synchroon. GOOIT HET, dan is er niets gebeurd: de bakken gaan terug naar
   hoe ze waren en de fout komt pas na de transactie naar buiten. Ging hij er dwars doorheen,
   dan hield PostgreSQL hem voor een storing en ging de schrijfpoort voor iedereen dicht
   (db/postgres-poorten.js). */
'use strict';
const contract = require('../db/collectie-contract');

module.exports = ({ db, bewerkCollectie, bakken }) => {
  const VAST = Object.freeze({ ...bakken });
  const { controleer } = contract(VAST, () => {});

  /* De transactie weigert een bak met iets erin dat niet op te slaan is, zoals een veld met
     `undefined`: in wat er al stond (het geheugen van een proefopslag) en in wat `werk`
     schreef. Een gewone save laat zo'n veld weg bij het opslaan; dat gebeurt hier ook, voordat
     de transactie kijkt. De inhoud die bewaard wordt is dezelfde. */
  function leesbaar(data, namen) {
    for (const k of namen) {
      try { controleer(k, data[k]); } catch (e) { data[k] = JSON.parse(JSON.stringify(data[k])); controleer(k, data[k]); }
    }
  }

  return async function inSlot(werk) {
    leesbaar(db.data, Object.keys(VAST).filter((k) => db.data[k]));
    const uit = await bewerkCollectie({ ...VAST }, (data) => {
      const voor = JSON.stringify(data);
      try { const r = werk(data); leesbaar(data, Object.keys(VAST)); return { r }; }
      catch (fout) { Object.assign(data, JSON.parse(voor)); return { fout }; }
    });
    if (uit.fout) throw uit.fout;
    return uit.r;
  };
};
