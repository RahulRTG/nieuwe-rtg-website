#!/usr/bin/env node
'use strict';
/* WAT KOST POST-QUANTUM? Vertraging, rekentijd, geheugen en netwerkverkeer van de
   klassieke en de hybride kant naast elkaar, met dezelfde code die in productie
   draait: server/lib/tls-beleid.js, server/lib/hybride-handtekening.js en, met
   --image, de envelop uit het back-upimage.

     npm run pqc:meting [-- --image=rtg-backup:live] [-- --rondes=40]

   De twee kanten wisselen elkaar af. Wordt de machine onderweg druk, dan raakt
   dat allebei even veel. Bij elke handdruk wordt nagekeken of hij werkelijk
   klassiek of hybride was: een meting die stil twee keer hetzelfde meet, geeft een
   net getal en de verkeerde conclusie.

   Dit is de lus van deze machine. De vertraging van een echte lijn komt daar
   bovenop; die hangt niet aan het rekenwerk maar aan de extra bytes. */
const fs = require('node:fs'), net = require('node:net'), os = require('node:os'), path = require('node:path'), tls = require('node:tls');
const crypto = require('node:crypto');
const { fork, spawnSync } = require('node:child_process');
const beleid = require('../server/lib/tls-beleid');
const KANTEN = { klassiek: { RTG_TLS_BELEID: 'klassiek' }, hybride: { RTG_TLS_BELEID: 'voorkeur' } };

/* De serverkant is een eigen proces: alleen dan is zijn rekentijd te scheiden van
   die van de client. */
if (process.argv[2] === '--deur') {
  const deur = tls.createServer({ ...beleid.inkomend(KANTEN[process.argv[3]]), cert: process.env.METING_CERT, key: process.env.METING_KEY },
    s => { s.on('error', () => {}); s.write('.'); });
  process.on('message', () => { globalThis.gc(); process.send({ cpu: process.cpuUsage(), rss: process.memoryUsage().rss }); });
  process.on('disconnect', () => process.exit(0));
  deur.listen(0, '127.0.0.1', () => process.send({ poort: deur.address().port }));
  return;
}

const opties = Object.fromEntries(process.argv.slice(2).map(a => /^--([a-z]+)=(.+)$/.exec(a)).filter(Boolean).map(m => [m[1], m[2]]));
const RONDES = Number(opties.rondes || 40), PER_RONDE = 20;
const deel = (lijst, p) => { const s = [...lijst].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const antwoord = kind => new Promise(klaar => kind.once('message', klaar));
const vraag = kind => { const a = antwoord(kind); kind.send('stand'); return a; };

function handdruk(poort, kant, ca) {
  return new Promise((klaar, stuk) => {
    const lijn = net.connect(poort, '127.0.0.1');
    lijn.once('error', stuk);
    lijn.once('connect', () => {
      const begin = process.hrtime.bigint();
      const s = tls.connect({ socket: lijn, servername: 'localhost', ...beleid.extern(KANTEN[kant]), ca });
      s.once('error', stuk);
      s.once('data', () => {
        const u = beleid.uitkomst(s);
        if ((kant === 'hybride') === (u.hybride === false)) return stuk(new Error('de handdruk aan de kant "' + kant + '" was ' + JSON.stringify(u)));
        klaar({ ms: Number(process.hrtime.bigint() - begin) / 1e6, uit: lijn.bytesWritten, in: lijn.bytesRead, socket: s });
      });
    });
  });
}

async function meetTls() {
  const cert = require('../server/lib/x509').selfSigned({ names: ['localhost'], cn: 'localhost' });
  const stand = {};
  for (const kant of Object.keys(KANTEN)) {
    const kind = fork(__filename, ['--deur', kant], { execArgv: ['--expose-gc'], env: { ...process.env, METING_CERT: cert.certPem, METING_KEY: cert.keyPem } });
    stand[kant] = { kind, poort: (await antwoord(kind)).poort, ms: [], cpu: 0 };
  }
  for (let r = -2; r < RONDES; r++) {   // twee rondes warmdraaien tellen niet mee
    for (const kant of r % 2 ? ['klassiek', 'hybride'] : ['hybride', 'klassiek']) {
      const k = stand[kant], voor = (await vraag(k.kind)).cpu;
      for (let i = 0; i < PER_RONDE; i++) {
        const h = await handdruk(k.poort, kant, cert.certPem);
        h.socket.destroy();
        if (r >= 0) k.ms.push(h.ms);
        Object.assign(k, { uit: h.uit, in: h.in });
      }
      const na = (await vraag(k.kind)).cpu;
      if (r >= 0) k.cpu += na.user + na.system - voor.user - voor.system;
    }
  }
  const OPEN = 300;
  for (const [kant, k] of Object.entries(stand)) {
    const voor = (await vraag(k.kind)).rss, open = [];
    for (let i = 0; i < OPEN; i++) open.push((await handdruk(k.poort, kant, cert.certPem)).socket);
    k.open = ((await vraag(k.kind)).rss - voor) / OPEN / 1024;
    for (const s of open) s.destroy();
    k.kind.disconnect();
  }
  return Object.entries(stand).map(([kant, k]) => ({ kant, 'p50 ms': deel(k.ms, 0.5), 'p95 ms': deel(k.ms, 0.95),
    'server-cpu ms': k.cpu / 1000 / k.ms.length, 'client stuurt B': k.uit, 'server stuurt B': k.in, 'geheugen per open lijn kB': k.open }));
}

function meetHandtekening() {
  const hybride = require('../server/lib/hybride-handtekening');
  const bericht = crypto.randomBytes(4096), ed = crypto.generateKeyPairSync('ed25519');
  const duur = (n, doe) => { const t = []; for (let i = 0; i < n; i++) { const b = process.hrtime.bigint(); doe(); t.push(Number(process.hrtime.bigint() - b) / 1e6); } return deel(t, 0.5); };
  const los = crypto.sign(null, bericht, ed.privateKey);
  const uit = [{ kant: 'Ed25519', 'tekenen ms': duur(300, () => crypto.sign(null, bericht, ed.privateKey)),
    'controleren ms': duur(300, () => crypto.verify(null, bericht, ed.publicKey, los)), 'handtekening B': los.length }];
  let ml;
  try { ml = crypto.generateKeyPairSync('ml-dsa-87'); } catch (e) { return { uit, over: 'Deze Node kan niet met ML-DSA-87 tekenen (dat kan vanaf 24.7); alleen de klassieke kant is gemeten.' }; }
  const naam = 'ed25519+ml-dsa-87', set = hybride.sleutelset(naam, [ed.publicKey, ml.publicKey]);
  const prive = hybride.privaten(set, [ed, ml].map((k, i) => ({ naam: 'sleutel ' + i, waarde: k.privateKey.export({ type: 'pkcs8', format: 'pem' }) })));
  const regel = hybride.teken({ domein: 'RTG:METING:v1', set, prive }, bericht);
  uit.push({ kant: 'Ed25519 en ML-DSA-87', 'tekenen ms': duur(300, () => hybride.teken({ domein: 'RTG:METING:v1', set, prive }, bericht)),
    'controleren ms': duur(300, () => hybride.verifieer({ domein: 'RTG:METING:v1', set }, bericht, regel)), 'handtekening B': Buffer.byteLength(regel) });
  return { uit };
}

/* De envelop van de back-up op 256 MB willekeurige gegevens, die niet te
   comprimeren zijn. Klassiek is laag 1 alleen, hybride is de functie die de
   back-up zelf gebruikt. */
function meetEnvelop(image) {
  const script = `set -eu
. /usr/local/bin/rtg-backup-envelop
envelop_werkmap strikt
cd "$ENVELOP_WERK"
openssl req -x509 -newkey rsa:3072 -nodes -keyout rsa.pem -out cert.pem -days 1 -subj /CN=meting 2>/dev/null
openssl genpkey -algorithm ML-KEM-1024 -out kem.pem; openssl pkey -in kem.pem -pubout -out kem.pub
dd if=/dev/urandom of=/tmp/bron bs=1M count=256 2>/dev/null
nu() { awk '{ print $1 * 1000 }' /proc/uptime; }
klassiek() { openssl cms -encrypt -binary -stream -aes-256-gcm -in /tmp/bron -outform DER -recip cert.pem -keyopt rsa_padding_mode:oaep -keyopt rsa_oaep_md:sha256 -keyopt rsa_mgf1_md:sha256 -out /tmp/k; }
hybride() { envelop_verzegel_stroom /tmp/h cert.pem kem.pub 64 < /tmp/bron; }
for i in 1 2 3; do for kant in klassiek hybride; do a=$(nu); $kant; b=$(nu); echo "$kant $a $b"; done; done
echo "bytes klassiek $(cat /tmp/k | wc -c)"; echo "bytes hybride $(cat /tmp/.h.* | wc -c)"
`;
  const r = spawnSync('docker', ['run', '--rm', '-i', '--network', 'none', '--cap-drop=ALL', '--tmpfs', '/tmp:rw,noexec,nosuid,size=1400m', '--entrypoint', 'sh', image, '-s'], { input: script, encoding: 'utf8', timeout: 180000 });
  if (r.status !== 0) throw new Error('de meting in ' + image + ' mislukte: ' + (r.stderr || r.error));
  return ['klassiek', 'hybride'].map(kant => {
    const s = [...r.stdout.matchAll(new RegExp('^' + kant + ' (\\d+) (\\d+)$', 'gm'))].map(m => (m[2] - m[1]) / 1000);
    return { kant, 'seconden voor 256 MB': deel(s, 0.5), 'MB per seconde': 256 / deel(s, 0.5), 'extra B': Number(r.stdout.match(new RegExp('^bytes ' + kant + ' (\\d+)$', 'm'))[1]) - 256 * 1048576 };
  });
}

const getal = v => typeof v !== 'number' ? v : Number.isInteger(v) ? v.toLocaleString('nl-NL') : v.toLocaleString('nl-NL', { maximumFractionDigits: v < 10 ? 2 : 0 });
function tabel(titel, rijen) {
  const kop = Object.keys(rijen[0]);
  console.log('\n### ' + titel + '\n\n| ' + kop.join(' | ') + ' |\n|---|' + '---:|'.repeat(kop.length - 1));
  for (const r of rijen) console.log('| ' + kop.map(k => getal(r[k])).join(' | ') + ' |');
}

(async () => {
  if (!beleid.kanHybride()) throw new Error(beleid.runtime() + ' kent de hybride groep niet; er is niets te vergelijken.');
  console.log(`Gemeten op ${new Date().toISOString().slice(0, 10)}: ${beleid.runtime()}, ${os.cpus().length} x ${os.cpus()[0].model.trim()}, belasting ${os.loadavg()[0].toFixed(1)}.`);
  tabel(`TLS 1.3-handdruk over de eigen lus, ${RONDES * PER_RONDE} per kant`, await meetTls());
  const h = meetHandtekening();
  tabel('Handtekening onder 4 kB', h.uit);
  if (h.over) console.log('\n' + h.over);
  if (opties.image) tabel('Envelop van de back-up, 256 MB', meetEnvelop(opties.image));
})().catch(e => { console.error('[pqc-meting] ' + e.message); process.exit(1); });
