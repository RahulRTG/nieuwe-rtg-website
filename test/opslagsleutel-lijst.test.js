/* STAAT ELKE SCHRIJVER ONDER RTG_ENC_KEY IN DE LIJST VAN HET HERSLEUTELEN?

   scripts/opslagsleutel.js zegt of een oude sleutel weg mag, en dat oordeel gaat over
   de plekken in scripts/lib/opslagsleutel-lijst.js. Komt er een plek bij die daar niet
   in staat, dan ligt die na het hersleutelen nog onder de oude sleutel. Het commando
   zoekt zelf ook naar vreemde zegels, maar kan niet alles vinden (een map buiten de
   datamap, een andere dienst). Deze toets legt de lijst daarom naast de code.

   Zakt hij op een nieuw bestand: geef de plek een regel in de lijst en laat
   test/lib/opslagsleutel-rit.js haar vullen, met de echte schrijver.

   MUTATIES die zijn gedraaid (LAT.md regel 2): een schrijver uit de lijst halen, een
   plek verzinnen die niets schrijft, en een kopie van een zegelend bestand onder een
   nieuwe naam laten elk een toets zakken. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { zonderCommentaar } = require('../scripts/lib/bron');
const { SCHRIJVERS } = require('../scripts/lib/opslagsleutel-lijst');

const SERVER = path.join(__dirname, '..', 'server');
// Zegelen met server/kluis.js of db/geheugen-kluis.js; de identiteitskluis gebruikt andere namen (enc, zegel).
// Ook een functie die alleen wordt doorgegeven telt; vragen of ze er is (typeof) niet.
const zegelt = bron => /\bversleutel(Buf|Bestand)?\b/.test(zonderCommentaar(bron).replace(/typeof\s+[\w.]+/g, ''));

test('elk bestand dat met de opslagsleutel zegelt staat in de lijst, en andersom', () => {
  const gevonden = fs.readdirSync(SERVER, { recursive: true }).map(String).filter(rel => /\.[cm]?js$/.test(rel) && !rel.startsWith('data' + path.sep))
    .filter(rel => zegelt(fs.readFileSync(path.join(SERVER, rel), 'utf8')))
    .map(rel => 'server/' + rel.split(path.sep).join('/')).filter(f => f !== 'server/kluis.js');
  assert.deepEqual(gevonden.sort(), [...SCHRIJVERS].sort());
});
