/* Classificeert de zelf opgegeven installatieadressen. De publieke
   productiekeuring en lokale toegangspoorten lezen dezelfde drie uitkomsten. */
'use strict';
const { adresSoort } = require('./adressoort');

/* De soort van deze installatie, afgeleid uit het adres dat zij zelf opgeeft.
   APP_URL is daarvoor de juiste bron en niet de Host-header: productie mag
   gevoelige links niet uit die header afleiden (../config/productie.js), dus
   APP_URL is al het vaste publieke adres van dit huis. */
function installatieSoort(env) {
  /* EEN TWEEDE OPGAVE: een publiek certificaat. Wie RTG_ACME=1 met een
     RTG_TLS_DOMAIN zet, vraagt Let's Encrypt om een certificaat voor die naam --
     en dat lukt alleen als de wereld die naam op deze machine kan bereiken. Dat
     is dus net zo goed een bewering "ik ben openbaar" als APP_URL, en hij gaat
     voor: een lokaal APP_URL naast een publiek certificaat is een installatie
     die zichzelf tegenspreekt, en bij twijfel telt de openbare kant.

     RTG_DOMAINS ook. Die variabele draagt meestal de namen van CODEdomeinen
     (member, social -- server/opzet/routes.js), en die hebben geen punt en
     blijven dus 'onbekend'. Maar een openbare naam erin wordt de HOSTNAAM
     voor de links in een e-mail (../lib/linkbasis.js vasteBasis, met dezelfde
     adresSoort), dus staat er een publieke naam in, dan beweert de installatie
     daarmee dat ze daar woont. */
  const lijst = (v) => String(v || '').split(',').map(d => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/:].*$/, '')).filter(Boolean);
  const opgaven = [
    ...(env && env.RTG_ACME === '1' ? lijst(env.RTG_TLS_DOMAIN).map(h => [h, 'RTG_TLS_DOMAIN (RTG_ACME=1)']) : []),
    ...lijst(env && env.RTG_DOMAINS).map(h => [h, 'RTG_DOMAINS'])
  ];
  const publiek = opgaven.find(([h]) => adresSoort(h) === 'openbaar');
  if (publiek) return { soort: 'openbaar', host: publiek[0], reden: null, bron: publiek[1] };
  const ruw = String((env && env.APP_URL) || '').trim();
  if (!ruw) return { soort: 'onbekend', host: null, reden: 'APP_URL is niet gezet' };
  let host = null;
  try { host = new URL(ruw).hostname; } catch (e) { host = null; }
  if (!host) return { soort: 'onbekend', host: null, reden: 'APP_URL is geen leesbaar adres' };
  return { soort: adresSoort(host), host: host.toLowerCase(), reden: null };
}

/* "Is dit adres aantoonbaar openbaar?" voor poorten die alleen dat vragen (de
   inlogrem). Bij twijfel false: een storing maakt een adres nooit openbaar. */
function isOpenbaar(env) {
  try { return installatieSoort(env || process.env).soort === 'openbaar'; } catch (e) { return false; }
}

module.exports = { adresSoort, installatieSoort, isOpenbaar };
