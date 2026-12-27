'use strict';
/* WELKE COLLECTIES LIGGEN OP DE SLEUTEL VAN EEN LID? Gelezen uit de broncode, voor de laatste
   toets van test/vergeten-eigen.test.js.

   De bezem van test/vergeten.test.js ziet alleen waar zijn proeflid kwam. Deze regel ziet ook
   de lade van een functie waar geen enkele wandeling langs loopt. Zij is met opzet eenvoudig:

   1. ergens staat db.data.X[key], of met de sleutel van de sessie: db.data.X[sess.key]; of
   2. er wordt in db.data.X gezocht naar een rij waarvan een veld gelijk is aan die sleutel:
      db.data.X.find((r) => r.van === key); of
   3. een bestand verklaart met `bezit: { X: 'kaart' }` dat X van hem is
      (server/kern/eigencollectie.js), en heeft een functie die als eerste het lid krijgt. Dat
      heet hier key, mij, lidKey of sess.

   WAT ZIJ NIET ZIET, en wie een lade bijzet dus zelf moet nagaan:
   - een collectie zonder `bezit` achter een tussennaam (const d = db.data.X, of een functie
     die hem doorgeeft, zoals `winkel: () => db.data.bijles` in server/server.js);
   - een domein met een eigen opslagbestand: `bezit` staat dan ergens anders dan de functies
     (server/kern/care/opslag.js), of er is een REGISTER in plaats van `bezit`
     (server/kern/connect/opslag.js, server/kern/gemeente/opslag.js);
   - een lid dat anders heet (van, wie, userId) of pas als tweede komt;
   - een lade een laag dieper (vonk.profielen): zij noemt dan alleen de buitenste naam;
   - een lijst die in zijn geheel naar een functie gaat, met de sleutel ernaast: het
     stemregister, heeftGestemd(db.data.rijkStemmen, id, key). Die lijst blijft staan na
     'verwijder mijn gegevens', zoals de rest van het overheidsdomein;
   - een kaart met twee soorten bewoners. Onder `klok` staan de gewerkte uren van een zaak, met
     een bewaartermijn, en de wekkers van een lid; zo'n naam telt al als bekend;
   - een lade op iets anders dan de kale sleutel: met een voorvoegsel ('lid:', 'mall:'), op de
     codenaam, op het nummer van het account of op een hash.

   Zij vindt ook wat alleen op een lid lijkt: elders is `key` een medewerker of een zaak. Dat
   hoort met een reden op de lijst in de toets. */
const fs = require('node:fs');
const path = require('node:path');

const LID = 'key|mij|lidKey|sess';
const OP_SLEUTEL = /db\.data\.(\w+)\s*(?:\|\|\s*\{\}\s*\))?\s*\[\s*(?:String\()?(?:(?:req\.)?sess(?:ion)?\.)?key\b/g;
const RIJ = /db\.data\.(\w+)\s*(?:\|\|\s*\[\]\s*\))?\s*\.(?:find|findIndex|filter|some|every)\(\s*\(?(\w+)\)?\s*=>([^\n]{0,220})/g;
const isVanLid = (rij, wat) => new RegExp('\\b' + rij + '\\.\\w+\\s*===\\s*(?:(?:req\\.)?sess(?:ion)?\\.)?(?:' + LID + ')\\b').test(wat);
const BEZIT = /bezit:\s*(?:Object\.freeze\()?\{([^}]*)\}/g;
const NAAM = /(?:'([^']+)'|"([^"]+)"|([A-Za-z_]\w*))\s*:\s*['"](?:kaart|lijst)['"]/g;
const FUNCTIE = new RegExp('function\\s*\\w*\\s*\\(\\s*(?:' + LID + ')\\s*[,)=]' +         // function zet(key, ...
  '|\\(\\s*(?:' + LID + ')\\s*(?:,[^()]*)?\\)\\s*=>' +                                     // (key, wat) => ...
  '|[=(,:]\\s*(?:async\\s+)?(?:' + LID + ')\\s*=>');                                       // key => ...

const zonderCommentaar = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/[^\n]*/g, '$1');

/* De broncode van de server als { pad: tekst }. De data zelf, de lege beginstand en de
   contracten van de routes noemen elke collectie zonder er iets mee te doen. */
function leesBronnen(map, uit = {}) {
  for (const e of fs.readdirSync(map, { withFileTypes: true })) {
    const p = path.join(map, e.name);
    if (e.isDirectory()) { if (!/server[\\/]data$/.test(p)) leesBronnen(p, uit); }
    else if (e.name.endsWith('.js') && !/server[\\/](kern[\\/]initdata|lib[\\/]mutatiecontracten)/.test(p)) uit[p] = fs.readFileSync(p, 'utf8');
  }
  return uit;
}

/* Per collectie de bestanden waar het uit blijkt. */
function ledenladen(bronnen) {
  const uit = new Map(), zet = (naam, pad) => uit.set(naam, [...new Set([...(uit.get(naam) || []), pad])]);
  for (const [pad, bron] of Object.entries(bronnen)) {
    const t = zonderCommentaar(bron);
    for (const m of t.matchAll(OP_SLEUTEL)) zet(m[1], pad);
    for (const m of t.matchAll(RIJ)) if (isVanLid(m[2], m[3])) zet(m[1], pad);
    if (!FUNCTIE.test(t)) continue;
    for (const m of t.matchAll(BEZIT)) for (const n of m[1].matchAll(NAAM)) zet(n[1] || n[2] || n[3], pad);
  }
  return uit;
}

module.exports = { leesBronnen, ledenladen, zonderCommentaar };
