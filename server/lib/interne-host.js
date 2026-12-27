/* WELKE DATABASEHOST IS "INTERN"? Eén antwoord voor PostgreSQL (../pgwire/transport.js)
   en Redis (../redis.js).

   Alleen naar een interne host mag een lijn in productie zonder TLS. Dat zijn de
   lokale machine en de vaste servicenamen uit docker-compose.yml, elk voor zijn eigen
   dienst: die hangen aan een netwerk waar niets van buiten bij kan. Dit is bewust geen
   env-allowlist: een omgevingsvariabele waarmee elke willekeurige host "intern" kan
   worden genoemd zou dezelfde poort weer openen. */
'use strict';
const net = require('net');

const DIENSTEN = { postgres: ['postgres', 'keurpostgres'], redis: ['redis', 'keurredis'] };

function hostSchoon(host) {
  let h = String(host || '').trim().toLowerCase();
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
  return h.replace(/\.$/, '');
}

function isInterneHost(host, dienst) {
  const h = hostSchoon(host);
  if (h === 'localhost' || h === '::1' || DIENSTEN[dienst].includes(h)) return true;
  return net.isIP(h) === 4 && h.split('.')[0] === '127';
}

module.exports = { hostSchoon, isInterneHost };
