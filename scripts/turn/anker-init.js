/* HET ANKERDEEL van de cloud-init (docs/turn-server.md par. 2c).

   De app start in publieke productie niet zonder een ankerbestemming op een
   TWEEDE machine (server/config/productie-anker.js). De kleine server van
   scripts/turn/vps.js is zo'n machine; dit deel zet er de ontvanger op:

   1. de ontvanger met precies de vier bestanden die hij laadt, ingepakt (de
      user-data van Hetzner mag hooguit 32 KiB zijn);
   2. zijn sleutel in /etc/rtg-anker/env (0600);
   3. het ankerbestand met `chattr +a`: de ontvanger kan alleen bijschrijven, en
      wissen kan pas als root op de server die eigenschap eerst weghaalt;
   4. een eigen certificaat, en SIGHUP bij elke vernieuwing.

   Net als bij TURN staat de sleutel in de user-data van de hoster. Wie hem heeft
   kan nog geen vals blok plaatsen: de handtekening van het eerste blok is
   vastgepind. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const WORTEL = path.resolve(__dirname, '..', '..');
const BESTANDEN = Object.freeze(['scripts/ankerontvanger.js', 'scripts/lib/ankerherstel-ontvanger.js',
  'server/lib/tls-beleid.js', 'server/lib/tls-uitkomst.js']);
const COMPOSE = 'docker-compose.anker.yml';
const POORT = 8443;
const DOMEIN = /^anker\.[a-z0-9.-]+\.[a-z]{2,}$/;

// Een certificaat vragen voor een naam die nog nergens heen wijst, mislukt.
const wachtOpDns = (domein, ip) => 'for i in $(seq 1 360); do [ "$(getent ahostsv4 ' + domein + " | awk 'NR==1{print $1}')\" = \"" + ip +
  '" ] && break; sleep 10; done';

function bestand(pad, inhoud, rechten) {
  return ['  - path: ' + pad, '    permissions: "' + rechten + '"', '    encoding: gz+b64',
    '    content: ' + zlib.gzipSync(inhoud, { level: 9 }).toString('base64')];
}
const tekst = (pad, inhoud, rechten) => ['  - path: ' + pad, '    permissions: "' + rechten + '"', '    content: |',
  ...inhoud.replace(/\n+$/, '').split('\n').map(r => '      ' + r)];

function ankerDeel({ domein, sleutel, email, ip }) {
  if (!DOMEIN.test(String(domein || ''))) throw new Error('anker-init: het adres moet anker.<domein> zijn');
  if (!/^[0-9a-f]{64}$/.test(String(sleutel || ''))) throw new Error('anker-init: de sleutel moet 64 hex-tekens zijn');
  const live = '/etc/letsencrypt/live/' + domein, tls = '/etc/rtg-anker/tls';
  // Certbot draait elke deploy-haak bij elk certificaat, dus ook bij dat van TURN.
  const haak = '#!/bin/sh\nset -e\n[ -f ' + live + '/privkey.pem ] || exit 0\n' +
    'install -m 0644 ' + live + '/fullchain.pem ' + tls + '/fullchain.pem\n' +
    'install -m 0640 -g 1000 ' + live + '/privkey.pem ' + tls + '/privkey.pem\n' +
    'docker compose -f /opt/rtg-anker/' + COMPOSE + ' kill -s SIGHUP anker 2>/dev/null || true\n';
  const boek = '/var/lib/rtg-anker/ankers.jsonl';
  return {
    bestanden: [
      ...BESTANDEN.flatMap(b => bestand('/opt/rtg-anker/' + b, fs.readFileSync(path.join(WORTEL, b)), '0644')),
      ...bestand('/opt/rtg-anker/' + COMPOSE, fs.readFileSync(path.join(WORTEL, COMPOSE)), '0644'),
      ...tekst('/etc/rtg-anker/env', 'RTG_ANKERPOST_SLEUTEL=' + sleutel, '0600'),
      ...tekst('/etc/letsencrypt/renewal-hooks/deploy/rtg-anker.sh', haak, '0755')
    ],
    opdrachten: [
      '  - [ufw, allow, ' + POORT + '/tcp]',
      '  - [install, -d, -m, "0750", -g, "1000", ' + tls + ']',
      '  - [install, -d, -m, "0750", -o, "1000", -g, "1000", /var/lib/rtg-anker]',
      '  - [sh, -c, "[ -e ' + boek + ' ] || install -m 0600 -o 1000 -g 1000 /dev/null ' + boek + '; chattr +a ' + boek + '"]',
      '  - [sh, -c, ' + JSON.stringify(wachtOpDns(domein, ip)) + ']',
      '  - [certbot, certonly, --standalone, --non-interactive, --agree-tos, -m, ' + JSON.stringify(email) + ', -d, ' + JSON.stringify(domein) + ']',
      '  - [sh, /etc/letsencrypt/renewal-hooks/deploy/rtg-anker.sh]',
      '  - [docker, compose, -f, /opt/rtg-anker/' + COMPOSE + ', up, -d]'
    ]
  };
}

module.exports = { ankerDeel, wachtOpDns, BESTANDEN, POORT, DOMEIN };
