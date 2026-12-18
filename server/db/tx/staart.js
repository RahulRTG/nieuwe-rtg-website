// Uit ./index.js verhuisd, ongewijzigd: wat buiten de grens valt, eerst bewaren.
'use strict';
const fs = require('fs');
const path = require('path');
const opslag = require('../opslag');

/* HIER VERDWEEN BOEKING 50.001. Zonder grootboek (de json- en geheugen-standen)
   was dit de enige plek waar de staart uit het RAM ging: `st.arr.length = cap`,
   geen regel in de log, geen kopie ergens. De grens zelf is terecht -- een
   ongebonden collectie loopt in die standen op den duur tegen de maximale
   stringlengte aan -- maar een bevestigde boeking hoort niet weg te vallen
   omdat er een nieuwere bij kwam.
   De staart gaat daarom eerst duurzaam (fsync) naar dezelfde archiefmap die
   archief.js gebruikt en die de backup al meeneemt. Lukt dat schrijven niet,
   dan kappen we NIET: liever een te grote collectie dan een boeking die
   nergens meer staat. Faalt het bij volle schijf, dan zou elke volgende
   boeking het opnieuw proberen, dus geldt er een minuut rust tussen pogingen. */
let kapPauzeTot = 0;
function bewaarStaart(naam, weg) {
  if (Date.now() < kapPauzeTot) return false;
  try {
    const map = path.join(opslag.DATA_DIR, 'archief');
    fs.mkdirSync(map, { recursive: true, mode: 0o700 });
    const fd = fs.openSync(path.join(map, naam + '-afgekapt.jsonl'), 'a', 0o600);
    try { fs.writeSync(fd, weg.map(t => JSON.stringify(t)).join('\n') + '\n'); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    console.warn('[tx] ' + naam + ': ' + weg.length + ' item(s) buiten de grens weggeschreven naar archief/' +
      naam + '-afgekapt.jsonl en uit het werkgeheugen gehaald.');
    return true;
  } catch (e) {
    kapPauzeTot = Date.now() + 60000;
    console.error('[tx] ' + naam + ': de af te kappen staart kon niet weggeschreven worden (' +
      e.message + '); niets gekapt, de collectie blijft groter dan de grens.');
    return false;
  }
}

module.exports = { bewaarStaart };
