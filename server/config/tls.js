/* HET TLS-BELEID KEUREN BIJ DE START.

   Het beleid zelf staat in ../lib/tls-beleid.js. Deze keuring zorgt dat de
   server er niet mee start als het niet klopt, en dat elke versoepeling in het
   opstartlog staat. Drie soorten uitkomst:

     - een waarde die niet bestaat of zichzelf tegenspreekt breekt ELKE start af.
       Een typefout in RTG_TLS_BELEID mag niet stil de standaard worden: wie
       `eis` bedoelde, zou dan denken dat klassiek dicht is;
     - een Node die de hybride groep niet kent is in productie een fout en
       daarbuiten een waarschuwing. Zonder deze poort daalt de sleuteluitwisseling
       na een wissel van Node of basisimage zonder dat iemand het ziet. Hetzelfde
       voor de schakelaar van Node die elke certificaatcontrole uitzet;
     - een bewuste versoepeling mag, en meldt zich bij iedere start.

   En in productie een lijn die in platte tekst over een net gaat: die haalt het
   beleid onderuit zonder er een woord aan te veranderen. */
'use strict';
const beleid = require('../lib/tls-beleid');
const { magPlat } = require('../lib/haal');

/* Onze eigen lijnen naar een andere machine; `true` = mag op het eigen netwerk in
   platte tekst (de motor in compose, een buurdoos). lib/haal.js weigert elk ander
   verzoek toch al, maar dan pas als de zaak open is. De ankerpost heeft een eigen
   keuring (./productie-anker.js). */
const EIGEN_LIJNEN = { RTG_DOOS_CLOUD: false, RTG_DOOS_BUREN: true, RTG_HOOFD_URL: false, RTG_AUDIT_ANKER_URLS: false,
  RTG_MOTOR_SHADOW: true, RTG_MOTOR_GELD_URL: true, RTG_MOTOR_REKEN_URL: true };

/* Derden met een adres dat te verzetten is. Een typefout stuurt de API-sleutel en de
   vraag van een lid in platte tekst weg, of haalt belastingtabellen op die onderweg te
   veranderen zijn. LOCAL_AI_URL staat er bewust niet bij: dat is de modelserver op de
   eigen machine of, met LOCAL_AI_LAN_TOESTAAN, het eigen netwerk. */
const DERDEN = ['ANTHROPIC_BASE_URL', 'OPENAI_BASE_URL', 'GEMINI_BASE_URL',
  'FISCAAL_BRON_URL', 'FISCAAL_BRON_TEDB', 'FISCAAL_BRON_SPIEGEL', 'RECHTSVORM_BRON_URL'];

function keurProductielijnen(env, fouten) {
  const lijnen = { ...EIGEN_LIJNEN, ...Object.fromEntries(DERDEN.map(n => [n, false])) };
  for (const [naam, eigenNet] of Object.entries(lijnen))
    for (const adres of String(env[naam] || '').split(',').map(s => s.trim()).filter(Boolean)) {
      let u; try { u = new URL(adres); } catch (e) { fouten.push(naam + ' bevat geen adres: ' + adres); continue; }
      if (u.protocol === 'http:' && !magPlat(u.hostname, eigenNet))
        fouten.push(naam + ' gaat onversleuteld naar ' + u.host + '; ' + (naam in EIGEN_LIJNEN ? 'een eigen lijn' : 'een lijn naar een derde') +
          ' over ' + (eigenNet ? 'het open internet' : 'een netwerk') + ' gaat alleen over https.');
    }
  keurMelder(env, fouten);
}

/* Een foutmelding noemt paden en codes van binnen. ERR_WEBHOOK_INTERN=1 is de bestaande
   schakelaar voor een verzamelpunt op het eigen netwerk; die maakt http naar buiten niet
   goed. Of het adres verder deugt, zegt ./productie.js, en die noemt het adres zelf niet:
   in een webhook-adres zit vaak een geheim. */
function keurMelder(env, fouten) {
  let u; try { u = new URL(env.ERR_WEBHOOK_URL); } catch (e) { return; }
  if (u.protocol === 'http:' && !magPlat(u.hostname, env.ERR_WEBHOOK_INTERN === '1'))
    fouten.push('ERR_WEBHOOK_URL gaat onversleuteld naar ' + u.host + '; een foutmelding gaat alleen over https.');
}

function keurTls(env, { fouten, waarschuwingen, hardeFouten }) {
  const k = beleid.keur(env);
  hardeFouten.push(...k.fouten);
  if (env.NODE_ENV === 'production') keurProductielijnen(env, fouten);
  if (k.fouten.length) return;
  (env.NODE_ENV === 'production' ? fouten : waarschuwingen).push(...k.inProductie);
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
