/* DE REST VAN EEN WISSING AANSLUITEN (kern/vergeten/rest.js): hoe een paspoortscan, een
   kluisbestand, een foto, een film, een account en een regel in de ledengids echt verdwijnen, en hoe
   zijn woorden uit het grootboek en het archief gaan (./vergeettransacties.js) en zijn naam uit de
   luchthaven (kern/luchthaven/vergeten.js). Wat eerst moet wachten: ./vergeetlos.js.

   Twee vragen erom: de route die een lid wist (./routes.js) en de bewaarveger die afmaakt wat
   bleef liggen (./start.js).

   ELKE WEG GOOIT ALS HET NIET LUKTE. De gewone opruimers slikken een fout, want daar is een
   achtergebleven bestand rommel. Hier is het een paspoort van iemand die vroeg om weg te mogen. */
'use strict';
const fs = require('fs');
const path = require('path');

module.exports = function vergeetRest(kern) {
  const { db, accounts, media, bestanden, UPLOAD_DIR } = kern;
  const { bewerkCollectie, STORE, ledenGidsWeg } = require('../db');
  const identiteitsmap = require('../identiteitsmap').maakIdentiteitsmap(UPLOAD_DIR);
  const uit = (map, naam) => {
    try { fs.unlinkSync(path.join(map, path.basename(String(naam)))); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  };

  // alleen de proefopslag in het geheugen kent geen duurzame commit
  const slot = (soorten, werk) => bewerkCollectie(soorten, werk, STORE === 'geheugen' ? undefined : { duurzaam: true });
  const wachtend = () => require('./vergeetlos')(kern, slot);

  const rest = require('../kern/vergeten/rest')({ db,
    inSlot: (werk) => slot({ vergeetRest: 'lijst' }, werk),
    weg: {
      scans(id) {
        // strikt: een onleesbare map of een mislukte wissing gooit, en dan blijft de opdracht staan
        identiteitsmap.wisGepland(id, identiteitsmap.planWissen(id));
        if (identiteitsmap.heeftNog(id)) throw new Error('er staat nog een identiteitsbewijs');
      },
      account: (id) => accounts.deleteUser(id),
      media: (ref) => media.wis(ref),
      kluis: (naam) => uit(bestanden.bestandenMap, naam),
      theater: (naam) => uit(require('../kern/theater/map')(), naam),
      gids: (key) => ledenGidsWeg(key),
      luchthaven: (key) => kern.lucht.luchtVergeetLid(key),
      transacties: (key) => require('./vergeettransacties')(kern).wis(key),
      loskoppelen: (key, sinds) => wachtend().los(key, sinds),
      post: (codenaam) => wachtend().post(codenaam)
    } });
  bestanden.koppelRest(rest);   // een bestand uit de kluis gaat langs dezelfde weg
  return rest;
};
