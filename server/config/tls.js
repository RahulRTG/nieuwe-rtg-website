/* HET TLS-BELEID KEUREN BIJ DE START.

   Het beleid zelf staat in ../lib/tls-beleid.js. Deze keuring zorgt dat de
   server er niet mee start als het niet klopt, en dat elke versoepeling in het
   opstartlog staat. Drie soorten uitkomst:

     - een waarde die niet bestaat of zichzelf tegenspreekt breekt ELKE start af.
       Een typefout in RTG_TLS_BELEID mag niet stil de standaard worden: wie
       `eis` bedoelde, zou dan denken dat klassiek dicht is;
     - een Node die de hybride groep niet kent is in productie een fout en
       daarbuiten een waarschuwing. Zonder deze poort daalt de sleuteluitwisseling
       na een wissel van Node of basisimage zonder dat iemand het ziet;
     - een bewuste versoepeling mag, en meldt zich bij iedere start. */
'use strict';
const beleid = require('../lib/tls-beleid');

function keurTls(env, { fouten, waarschuwingen, hardeFouten }) {
  const k = beleid.keur(env);
  hardeFouten.push(...k.fouten);
  if (k.fouten.length) return;
  if (k.runtimeFout) (env.NODE_ENV === 'production' ? fouten : waarschuwingen).push(k.runtimeFout);
  if (k.stand === 'klassiek') waarschuwingen.push('RTG_TLS_BELEID=klassiek: de hybride sleuteluitwisseling staat UIT. ' +
    'Verkeer dat nu wordt opgenomen, is later te openen. Zet hem terug op voorkeur of eis zodra het kan.');
  if (k.vloer === 'TLSv1.2') waarschuwingen.push('RTG_TLS_MIN=1.2: de voordeur laat TLS 1.2 weer toe, en TLS 1.2 is nooit hybride. ' +
    'Haal de regel weg zodra de laatste oude client over is.');
  const los = String(env.RTG_TLS_INTERN_VOORKEUR || '').trim();
  if (los) waarschuwingen.push('RTG_TLS_INTERN_VOORKEUR=' + los + ': een eigen lijn naar deze host(s) mag klassiek zijn. ' +
    'Haal een host eruit zodra hij hybride kan.');
}

module.exports = { keurTls };
