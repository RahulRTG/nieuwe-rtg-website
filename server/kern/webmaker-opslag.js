/* Waar de sites van leden wonen (db.data.ledenSites), en de twee deuren ernaar.

   LEZEN EN SCHRIJVEN ZIJN TWEE DEUREN. Er was er een: store() maakte de lege
   bak aan zodra iemand keek. Op een verse database deed het openen van een
   scherm dus een schrijfactie zonder save(), en PostgreSQL weigert dat terecht
   (PG_SAVE_ONTBREEKT, een 500). Zo gaf het marketingscherm van elke zaak een
   foutmelding zolang nog niemand een site had gemaakt, terwijl de lokale opslag
   er niets van liet zien.

   - `store()` maakt aan. Alleen voor wie daarna iets neerzet en bewaart.
   - `kijk()` maakt niets aan. Zonder bak krijgt de lezer een vluchtige lege, die
     nergens blijft. Bestaat de bak wel, dan is het de echte: wat een lezer
     daarin vindt en verandert (een bezoekteller) staat dus gewoon in de opslag.

   Wie een lijst wil VERVANGEN gebruikt store(): op een vluchtige bak verdwijnt
   die vervanging terwijl het antwoord "gelukt" zegt. */
'use strict';

module.exports = ({ db }) => {
  const isKaart = (w) => !!w && typeof w === 'object';

  function store() {
    if (!db.data.ledenSites || !Array.isArray(db.data.ledenSites.lijst)) db.data.ledenSites = { lijst: [] };
    if (!isKaart(db.data.ledenSites.fotos)) db.data.ledenSites.fotos = {};
    return db.data.ledenSites;
  }

  function kijk() {
    const s = db.data.ledenSites;
    if (!s || !Array.isArray(s.lijst)) return { lijst: [], fotos: {} };
    return isKaart(s.fotos) ? s : Object.assign({}, s, { fotos: {} });
  }

  return { store, kijk };
};
