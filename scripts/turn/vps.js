#!/usr/bin/env node
/* EEN TURN-VPS BIJ HETZNER CLOUD, in een opdracht (docs/turn-server.md par. 2a).

   Draai dit op een machine die api.hetzner.cloud mag bereiken (de Mac mini,
   je laptop) met het token in de omgeving -- nooit als argument:

     HCLOUD_TOKEN=... node scripts/turn/vps.js --domein=turn.<domein> \
       --email=<adres voor Let's Encrypt> --geheim-uit=$HOME/rtg-turn-secret \
       [--anker=anker.<domein> --anker-geheim-uit=$HOME/rtg-anker-sleutel] \
       [--locatie=nbg1] [--type=<naam>] [--ssh-sleutel=<naam bij Hetzner>] \
       [--beheer-ip=<jouw IPv4>] [--uitvoeren]

   Met --anker komt op dezelfde server ook de ontvanger voor het auditspoor
   (par. 2c). Die eist de app bij elke publieke start, ook als bellen uit staat.
   Zonder --type kiest het script het goedkoopste type dat nu te bestellen is
   (x86, 2 kernen, 4 GB) en noemt het de maandprijs voordat er iets ontstaat.

   Zonder --uitvoeren is het een DROGE RUN: er gaat niets naar Hetzner, er
   wordt geen geheim gemaakt, en je ziet precies wat er zou gebeuren.

   Wat er met --uitvoeren gebeurt, in deze volgorde:
   1. een openbaar IPv4-adres reserveren (eerst, want de coturn-configuratie
      moet zijn eigen adres kennen voordat de server bestaat);
   2. een vers geheim (256 bit) maken en ALLEEN naar --geheim-uit schrijven (0600);
   3. een firewall: 3478 udp+tcp, 5349/tcp, 49160-49999/udp, 80/tcp (alleen
      voor het certificaat) en SSH alleen vanaf --beheer-ip (zonder: geen SSH);
   4. de server (Ubuntu 24.04) met die firewall, dat adres en de cloud-init
      van scripts/turn/cloudinit.js.
   Daarna drukt hij af wat er nog moet: het DNS-record (scripts/turn/dns.js)
   en de twee regels voor de app-secret. Het geheim wordt nooit afgedrukt.

   Wat dit NIET bewijst: dat het relais werkt. Dat doet pas de relayproef van
   de app (GET /api/rtc/stand) en `npm run turnproef`. */
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { extern } = require('../../server/lib/haal');
const { maakConfig } = require('./maak-config');
const { bouwCloudInit, zonderGeheim } = require('./cloudinit');
const { POORT, DOMEIN: ANKERDOMEIN } = require('./anker-init');

const API = 'https://api.hetzner.cloud/v1';
/* Een primair IP hoort bij een locatie; de server komt op DEZELFDE locatie. Hetzner
   kent hier geen `datacenter` meer: dat veld is in 2026 uit de API gehaald. */
const LOCATIES = Object.freeze(['nbg1', 'fsn1', 'hel1']);
const WORTEL = path.resolve(__dirname, '..', '..');
const CERT = '/etc/rtg-turn/tls/fullchain.pem', SLEUTEL = '/etc/rtg-turn/tls/privkey.pem';

function args(argv) {
  const o = {};
  for (const a of argv) { const m = a.match(/^--([a-z-]+)(?:=(.*))?$/); if (m) o[m[1]] = m[2] === undefined ? true : m[2]; }
  return o;
}

function firewallRegels(beheerIp, anker) {
  const overal = ['0.0.0.0/0', '::/0'];
  const r = (protocol, port, description) => ({ direction: 'in', protocol, port, source_ips: overal, description });
  const regels = [r('udp', '3478', 'STUN/TURN udp'), r('tcp', '3478', 'STUN/TURN tcp'), r('tcp', '5349', 'TURN over TLS'),
    r('udp', '49160-49999', 'TURN-relaypoorten'), r('tcp', '80', 'alleen voor het Let\'s Encrypt-certificaat')];
  if (anker) regels.push(r('tcp', String(POORT), 'ontvanger van het auditanker'));
  if (beheerIp) regels.push({ direction: 'in', protocol: 'tcp', port: '22', source_ips: [beheerIp + '/32'], description: 'SSH vanaf beheer' });
  return regels;
}

function controleer(o) {
  const fouten = [];
  if (!/^turn\.[a-z0-9.-]+\.[a-z]{2,}$/.test(String(o.domein || ''))) fouten.push('--domein moet turn.<domein> zijn');
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(o.email || ''))) fouten.push('--email ontbreekt (Let\'s Encrypt)');
  const keurPad = vlag => {
    const uit = String(o[vlag] || '');
    if (!path.isAbsolute(uit)) fouten.push('--' + vlag + ' moet een absoluut pad zijn');
    else if (path.resolve(uit).startsWith(WORTEL + path.sep)) fouten.push('--' + vlag + ' mag niet in de repository liggen');
    else if (o.uitvoeren && fs.existsSync(uit)) fouten.push('--' + vlag + ' bestaat al; kies een nieuw pad (een geheim wordt niet overschreven)');
  };
  keurPad('geheim-uit');
  if (o.anker) {
    if (!ANKERDOMEIN.test(String(o.anker))) fouten.push('--anker moet anker.<domein> zijn');
    keurPad('anker-geheim-uit');
    if (o['anker-geheim-uit'] === o['geheim-uit']) fouten.push('--anker-geheim-uit en --geheim-uit moeten twee bestanden zijn');
  }
  if (o['beheer-ip'] && !/^\d{1,3}(\.\d{1,3}){3}$/.test(o['beheer-ip'])) fouten.push('--beheer-ip moet een IPv4-adres zijn');
  return fouten;
}

/* Het goedkoopste type dat op deze locatie echt te bestellen is. Zuiver: krijgt wat
   de API geeft. Een vaste naam veroudert (cx22 is uitgefaseerd) en faalt dan pas
   nadat het adres al is gereserveerd. */
function kiesType(types, locatie) {
  const keuze = [];
  for (const t of types || []) {
    const prijs = (t.prices || []).find(p => p.location === locatie);
    const plek = Array.isArray(t.locations) ? t.locations.find(l => l.name === locatie) : null;
    if (!prijs || t.architecture !== 'x86' || t.cores < 2 || t.memory < 4) continue;
    if (t.deprecation || t.deprecated || (Array.isArray(t.locations) && (!plek || plek.deprecation))) continue;
    const maand = Number(prijs.price_monthly && prijs.price_monthly.gross);
    if (Number.isFinite(maand)) keuze.push({ naam: t.name, maand });
  }
  return keuze.sort((a, b) => a.maand - b.maand)[0] || null;
}

async function hetzner(token, methode, pad, lijf) {
  const r = await extern(API + pad, { method: methode,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: lijf ? JSON.stringify(lijf) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Hetzner ' + methode + ' ' + pad + ': ' + r.status + ' ' + ((d.error && d.error.message) || ''));
  return d;
}

async function main() {
  const o = args(process.argv.slice(2));
  const naam = 'rtg-turn', locatie = o.locatie || 'nbg1';
  if (!LOCATIES.includes(locatie)) { console.error('vps: --locatie moet een van ' + LOCATIES.join(', ') + ' zijn'); return 1; }
  const fouten = controleer(o);
  if (fouten.length) { for (const f of fouten) console.error('vps: ' + f); return 1; }
  const compose = fs.readFileSync(path.join(WORTEL, 'docker-compose.turn.yml'), 'utf8');

  if (!o.uitvoeren) {
    const ip = '<adres van Hetzner>';
    const config = maakConfig({ realm: o.domein, 'extern-ip': '8.8.8.8', /* alleen om de vorm te tonen */ geheim: crypto.randomBytes(32).toString('hex') /* weggegooid, nooit getoond */, cert: CERT, sleutel: SLEUTEL });
    console.log('DROGE RUN -- er gaat niets naar Hetzner.\n');
    console.log('server   : ' + naam + ', ' + (o.type || 'goedkoopste type met 2 kernen en 4 GB') + ', ubuntu-24.04, ' + locatie);
    console.log('firewall :'); for (const r of firewallRegels(o['beheer-ip'], o.anker)) console.log('  ' + r.protocol + ' ' + r.port + '  ' + r.description);
    console.log('\ncloud-init (geheim verborgen, voorbeeldadres):\n');
    console.log(zonderGeheim(bouwCloudInit({ domein: o.domein, email: o.email, ip: '8.8.8.8', config, compose,
      anker: o.anker && { domein: o.anker, sleutel: crypto.randomBytes(32).toString('hex') /* ook weggegooid */ } }))
      .replace(/8\.8\.8\.8/g, ip));
    console.log('Voer uit met --uitvoeren en HCLOUD_TOKEN in de omgeving.');
    return 0;
  }

  const token = process.env.HCLOUD_TOKEN;
  if (!token) { console.error('vps: HCLOUD_TOKEN ontbreekt in de omgeving (nooit als argument meegeven).'); return 1; }
  let type = o.type;
  if (!type) {
    const k = kiesType((await hetzner(token, 'GET', '/server_types?per_page=50')).server_types, locatie);
    if (!k) { console.error('vps: geen geschikt servertype gevonden op ' + locatie + '; er is niets aangemaakt. Noem er een met --type.'); return 1; }
    type = k.naam;
    console.log('Servertype ' + k.naam + ': ' + k.maand.toFixed(2) + ' euro per maand inclusief btw, plus het IPv4-adres.');
  }
  const pip = (await hetzner(token, 'POST', '/primary_ips', { name: naam + '-ipv4', type: 'ipv4',
    assignee_type: 'server', location: locatie, auto_delete: false })).primary_ip;
  const ip = pip.ip;
  const geheim = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(o['geheim-uit'], geheim + '\n', { mode: 0o600, flag: 'wx' });
  const ankerSleutel = o.anker ? crypto.randomBytes(32).toString('hex') : null;
  if (ankerSleutel) fs.writeFileSync(o['anker-geheim-uit'], ankerSleutel + '\n', { mode: 0o600, flag: 'wx' });
  const config = maakConfig({ realm: o.domein, 'extern-ip': ip, geheim, cert: CERT, sleutel: SLEUTEL });
  const fw = (await hetzner(token, 'POST', '/firewalls', { name: naam, rules: firewallRegels(o['beheer-ip'], o.anker) })).firewall;
  const server = (await hetzner(token, 'POST', '/servers', { name: naam, server_type: type, image: 'ubuntu-24.04',
    location: locatie, firewalls: [{ firewall: fw.id }], ssh_keys: o['ssh-sleutel'] ? [o['ssh-sleutel']] : [],
    public_net: { ipv4: pip.id, enable_ipv4: true, enable_ipv6: false },
    user_data: bouwCloudInit({ domein: o.domein, email: o.email, ip, config, compose,
      anker: o.anker && { domein: o.anker, sleutel: ankerSleutel } }) })).server;

  console.log('Aangemaakt: server ' + server.id + ' (' + type + ', ' + locatie + '), adres ' + ip + '.');
  console.log('Het geheim staat in ' + o['geheim-uit'] + ' (0600) en is nergens afgedrukt.\n');
  console.log('Nog te doen:');
  console.log('1. DNS: CLOUDFLARE_API_TOKEN=... node scripts/turn/dns.js --naam=' + o.domein + ' --ip=' + ip + ' --uitvoeren');
  if (o.anker) console.log('   en hetzelfde met --naam=' + o.anker);
  console.log('   De host wacht tot dit record er is en haalt dan zelf het certificaat (een paar minuten).');
  console.log('2. In de app-secret (deploy/live.env of rtg.env):');
  console.log('   TURN_URL=turns:' + o.domein + ':5349?transport=tcp,turn:' + o.domein + ':3478?transport=udp');
  console.log('   TURN_SECRET=<de inhoud van ' + o['geheim-uit'] + '>');
  if (o.anker) {
    console.log('   RTG_ANKERPOST_URL=https://' + o.anker + ':' + POORT + '/');
    console.log('   RTG_ANKERPOST_SLEUTEL=<de inhoud van ' + o['anker-geheim-uit'] + '>');
    console.log('   Bellen nog niet aan? Laat de twee TURN-regels weg en zet RTG_RTC_UIT=1.');
  }
  console.log('3. App herstarten; met bellen aan: binnen ~4 minuten zegt GET /api/rtc/stand geverifieerd: true.');
  return 0;
}

if (require.main === module) main().then(c => { process.exitCode = c; }, e => { console.error('vps: ' + e.message);
  if (process.argv.includes('--uitvoeren')) console.error('Kijk bij Hetzner of er al een adres, firewall of server "rtg-turn" staat: die kosten geld tot je ze verwijdert.'); process.exitCode = 1; });

module.exports = { firewallRegels, controleer, kiesType, args };
