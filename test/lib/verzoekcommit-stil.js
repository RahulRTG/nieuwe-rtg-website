/* VOORLADER VOOR EEN PROEFSERVER (NODE_OPTIONS=-r <dit bestand>).

   Zolang het bestand in RTG_PROEF_STIL bestaat bewaart de requestcommit niets
   meer. Alles ervoor blijft echt: de poort weegt elk antwoord en weigert een
   wijziging zonder save() (server/db/postgres-verzoeken.js). Zo ziet elk van de
   duizenden adressen in test/verse-database.pg.test.js dezelfde lege database, en
   maakt het niet uit welk adres toevallig eerder aan de beurt was. Een eigen
   collectietransactie midden in een verzoek landt nog wel; die loopt niet langs
   deze stap.

   De drukte-grens van De Wacht ligt hier hoger. De proef stelt vanaf een machine meer
   vragen dan die grens per tien seconden toelaat (server/kern/wacht/flood.js), en achter
   een deur die op een kier staat valt niets te meten.

   En hij schrijft op welk adres nog wil bewaren als zijn antwoord al weg is. Zo'n save()
   vindt geen open verzoek meer en gaat langs de achtergrond (server/db/index.js): de opslag
   gaat een tiende seconde dicht voor iedereen. Het adres zelf ziet er in de ronde gezond
   uit; de proef leest dit bestand aan het eind (teLaat).

   Dit is een draad van buiten en geen schakelaar in de server: de productcode kent
   geen stand waarin zij niet bewaart. */
'use strict';
const fs = require('node:fs');
const vlag = process.env.RTG_PROEF_STIL;
if (!vlag) throw new Error('verzoekcommit-stil.js zonder RTG_PROEF_STIL: welk bestand zet de bewaarstap stil?');
const pad = require.resolve('../../server/db/verzoekcommit');
const maak = require(pad);
require.cache[pad].exports = opties => {
  const echt = maak(opties);
  return { ...echt, teCommitten: ctx => !fs.existsSync(vlag) && echt.teCommitten(ctx) };
};
const wacht = require('../../server/kern/wacht/staat');
if (!(wacht.L7_DREMPEL > 0)) throw new Error('verzoekcommit-stil.js: de drukte-grens van De Wacht staat niet meer in L7_DREMPEL');
wacht.L7_DREMPEL = 1e9;
const context = require('../../server/db/verzoekcontext'), noteer = context.noteerSave;
context.noteerSave = () => {
  const binnen = noteer(), { req } = context.huidige() || {};
  if (!binnen && req) fs.appendFileSync(vlag + '-te-laat', req.method + ' ' + String(req.originalUrl || req.url).split('?')[0] + '\n');
  return binnen;
};
