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
     - een bewuste versoepeling mag, en meldt zich bij iedere start.

   En in productie twee dingen die het beleid onderuit halen zonder er een woord
   aan te veranderen: een schakelaar van Node die de certificaatcontrole van elke
   uitgaande lijn uitzet, en een eigen lijn die in platte tekst over een net gaat. */
'use strict';
const beleid = require('../lib/tls-beleid');
const { magPlat } = require('../lib/haal');

/* Onze eigen lijnen naar een andere machine; `true` = mag op het eigen netwerk in
   platte tekst (de motor in compose, een buurdoos). lib/haal.js weigert elk ander
   verzoek toch al, maar dan pas als de zaak open is. De ankerpost heeft een eigen
   keuring (./productie-anker.js). */
const EIGEN_LIJNEN = { RTG_DOOS_CLOUD: false, RTG_DOOS_BUREN: true,
  RTG_MOTOR_SHADOW: true, RTG_MOTOR_GELD_URL: true, RTG_MOTOR_REKEN_URL: true };

function keurProductielijnen(env, fouten) {
  if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0')
    fouten.push('NODE_TLS_REJECT_UNAUTHORIZED=0 zet de certificaatcontrole uit voor het hele proces; elke uitgaande verbinding praat dan met wie er antwoordt. Haal hem weg.');
  for (const [naam, eigenNet] of Object.entries(EIGEN_LIJNEN))
    for (const adres of String(env[naam] || '').split(',').map(s => s.trim()).filter(Boolean)) {
      let u; try { u = new URL(adres); } catch (e) { fouten.push(naam + ' bevat geen adres: ' + adres); continue; }
      if (u.protocol === 'http:' && !magPlat(u.hostname, eigenNet))
        fouten.push(naam + ' gaat onversleuteld naar ' + u.host + '; een eigen lijn over ' + (eigenNet ? 'het open internet' : 'een netwerk') + ' gaat alleen over https.');
    }
}

function keurTls(env, { fouten, waarschuwingen, hardeFouten }) {
  const k = beleid.keur(env);
  hardeFouten.push(...k.fouten);
  if (env.NODE_ENV === 'production') keurProductielijnen(env, fouten);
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

/* Voor het techniekbord (TLS-01). Een versoepeling meldt zich bij de start, maar
   dat log rolt door; op het bord blijft hij staan. Het bord zegt wat hier is
   ingesteld. Wat een bezoeker krijgt, meet alleen de publieke proef. */
function tlsStand(env = process.env) {
  const u = { fouten: [], waarschuwingen: [], hardeFouten: [] };
  keurTls(env, u);
  const fout = u.hardeFouten.concat(u.fouten);
  if (fout.length) return { status: 'fout', detail: fout.join(' ') };
  if (u.waarschuwingen.length) return { status: 'waarschuwing', detail: u.waarschuwingen.join(' ') };
  const { stand, vloer } = beleid.keur(env);
  const wat = 'beleid "' + stand + '", vloer ' + vloer + ', ' + beleid.runtime() + ' kent ' + beleid.HYBRIDE[0] + '.';
  if (env.RTG_TLS === '1') return { status: 'ok', detail: 'De app handelt TLS zelf af: ' + wat };
  return { status: 'waarschuwing', detail: 'De voordeur valt hier buiten: TLS staat voor de app (tunnel, proxy of CDN) of ontbreekt. ' +
    'Meet hem met npm run rand. Voor de eigen verbindingen geldt: ' + wat };
}

module.exports = { keurTls, tlsStand };
