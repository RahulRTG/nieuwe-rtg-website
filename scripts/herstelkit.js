#!/usr/bin/env node
'use strict';
/* DE HERSTELKIT: alles om een back-up terug te zetten op een machine die niets
 * van RTG heeft. Geen internet, geen Docker, geen pakketregister.
 *
 *   npm run herstelkit -- --image=<image> --sleutelmap=<map> --wortel=<ID>:<ID> --uit=<map>
 *
 * Doe dit op de machine van de eigenaar en niet op de server: een gekraakte
 * server zou je een vervalste kit kunnen laten ondertekenen. Hoe en wanneer
 * staat in deploy/HERSTELKIT.md.
 *
 * In de kit zit:
 *   LEESMIJ.md             de handleiding voor iemand die RTG niet kent
 *   herstel-offline.sh     controleert de kit en doet de herstelproef of het herstel
 *   omgeving.tar.gz        het bestandssysteem van precies dit back-upimage: OpenSSL,
 *                          PostgreSQL met zijn extensies en de herstelscripts
 *   sleutelmap/            de publieke sleutels en de verzegelde sleutelpakketten
 *   KIT.manifest           welke bestanden erin horen, met hun SHA-256
 *
 * Met opzet NIET in de kit: de vertrouwenskaart (dan zou een vervalste kit
 * zichzelf goedkeuren), een back-up, de sleutelset en elke open privésleutel.
 *
 * De kit is pas af als de wortel hem heeft ondertekend, met
 * `rtg-backup-sleutel teken-kit`. Dat doet dit script met opzet niet zelf: het
 * vraagt nooit om een privésleutel. De opdracht staat onderaan de uitvoer.
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { createHash } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
const { Transform } = require('node:stream');
const { sleutelId, ligtIn } = require('./lib/backup-hostkeuring');

const KOP = 'RTG-HERSTELKIT 1';
const IN_IMAGE = '/usr/local/share/rtg-herstelkit';
const LOS = ['LEESMIJ.md', 'herstel-offline.sh'];
const WORTELS = /^([0-9a-f]{64}):([0-9a-f]{64})$/;
const fout = (code, tekst) => Object.assign(new Error(tekst), { code });

function docker(args) {
  const r = spawnSync('docker', args, { encoding: 'utf8', timeout: 300000, maxBuffer: 4 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw fout(70, 'docker ' + args[0] + ' mislukt: ' + (r.error ? r.error.message : (r.stderr || r.stdout).trim()));
  return r.stdout.trim();
}
const inImage = (image, argv, extra = []) => docker(['run', '--rm', '--network', 'none', '--cap-drop=ALL', '--security-opt=no-new-privileges:true',
  '--read-only', '--tmpfs', '/tmp:rw,noexec,nosuid,size=64m', ...extra, '--entrypoint', 'sh', image, ...argv]);

/* Eén keer lezen: inpakken en tellen gebeurt in dezelfde stroom. */
async function pakOmgeving(container, doel) {
  const som = createHash('sha256');
  const tel = new Transform({ transform(d, _, klaar) { som.update(d); klaar(null, d); } });
  const p = spawn('docker', ['export', container], { stdio: ['ignore', 'pipe', 'inherit'] });
  const einde = new Promise((goed, stuk) => {
    p.on('error', stuk);
    p.on('close', code => (code === 0 ? goed() : stuk(fout(70, 'docker export stopte met code ' + code))));
  });
  await Promise.all([pipeline(p.stdout, zlib.createGzip({ level: 1 }), tel, fs.createWriteStream(doel, { mode: 0o644, flags: 'wx' })), einde]);
  return som.digest('hex');
}

/* Streng: een koppeling of een map die niet te lezen is, is een fout en geen stil gat in de kit. */
function alleBestanden(map) {
  return fs.readdirSync(map, { withFileTypes: true }).flatMap(e => {
    const p = path.join(map, e.name);
    if (e.isDirectory()) return alleBestanden(p);
    if (!e.isFile()) throw fout(65, 'hier horen alleen gewone bestanden en mappen: ' + p);
    return [p];
  });
}

/* [naam, inhoud] van alles in de sleutelmap: alleen publiek of verzegeld materiaal. */
function leesSleutelmap(map) {
  return alleBestanden(map).map(p => {
    const inhoud = fs.readFileSync(p);
    if (inhoud.includes('PRIVATE KEY')) throw fout(65, 'de sleutelmap bevat een open privésleutel (' + p + '); die hoort hier niet en zeker niet in een kit');
    return [path.relative(map, p), inhoud];
  });
}

async function maakKit({ image, sleutelmap, wortel, uit, registerMin = '0', nu = new Date() }) {
  if (!image) throw fout(64, 'geef het back-upimage op');
  if (!WORTELS.test(wortel || '')) throw fout(78, 'geef de twee wortel-ID\'s van de vertrouwenskaart op, in de vorm <Ed25519-ID>:<SLH-DSA-ID>');
  if (!sleutelmap || !fs.existsSync(path.join(sleutelmap, 'sleutelregister'))) throw fout(66, 'de publieke sleutelmap ontbreekt of heeft geen sleutelregister: ' + sleutelmap);
  const bron = fs.realpathSync(sleutelmap), doel = path.resolve(uit || '');
  if (!uit || fs.existsSync(doel)) throw fout(73, 'geef een map op die nog niet bestaat; een kit wordt nooit over een andere heen geschreven');
  if (ligtIn(doel, bron)) throw fout(78, 'de kit hoort niet in de sleutelmap');
  const [, ed, slh] = WORTELS.exec(wortel);
  if (sleutelId(path.join(bron, 'wortel.ed25519.pub')) !== ed || sleutelId(path.join(bron, 'wortel.slhdsa256s.pub')) !== slh) {
    throw fout(65, 'de wortelsleutels in de sleutelmap zijn niet die van de vertrouwenskaart; van deze map wordt geen kit gemaakt');
  }

  const sleutels = leesSleutelmap(bron);

  const beeld = docker(['image', 'inspect', '--format', '{{.Id}}', image]);
  if (!/^sha256:[0-9a-f]{64}$/.test(beeld)) throw fout(70, 'het image heeft geen herkenbaar ID');
  // De kit krijgt alleen gereedschap dat het hier en nu doet, en een register dat echt van de wortel is.
  const soort = inImage(beeld, ['-c', 'uname -m; openssl version | cut -d" " -f1-5; pg_restore --version | awk "{print \\$NF}"; rtg-backup-controle zelftest']).split('\n');
  const [architectuur, openssl, postgres] = soort;
  if (!/^[a-z0-9_]+$/.test(architectuur) || !/^OpenSSL [\w. ]+$/.test(openssl) || !/^\d+(\.\d+)*$/.test(postgres)) {
    throw fout(70, 'het image noemt geen herkenbare versies: ' + soort.slice(0, 3).join(' / '));
  }

  fs.mkdirSync(doel, { mode: 0o755 });
  let container = '';
  try {
    for (const [naam, inhoud] of sleutels) {
      const p = path.join(doel, 'sleutelmap', naam);
      fs.mkdirSync(path.dirname(p), { recursive: true, mode: 0o755 });
      fs.writeFileSync(p, inhoud, { mode: 0o644, flag: 'wx' });
    }
    inImage(beeld, ['-c', 'rtg-backup-controle sleutelmap /kit/sleutelmap'], ['--volume', path.join(doel, 'sleutelmap') + ':/kit/sleutelmap:ro',
      '-e', 'RTG_BACKUP_ROOT_IDS=' + wortel, '-e', 'RTG_BACKUP_REGISTER_MIN=' + registerMin]);
    container = docker(['create', '--network', 'none', '--entrypoint', 'sh', beeld, '-c', 'true']);
    for (const naam of LOS) {
      docker(['cp', container + ':' + IN_IMAGE + '/' + naam, path.join(doel, naam)]);
      fs.chmodSync(path.join(doel, naam), 0o644);
    }
    const omgeving = await pakOmgeving(container, path.join(doel, 'omgeving.tar.gz'));

    const register = /^volgnummer=(\d+)$/m.exec(fs.readFileSync(path.join(doel, 'sleutelmap', 'sleutelregister'), 'utf8'))[1];
    const stempel = nu.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const kit = stempel + '-' + beeld.slice(7, 19);
    const regels = alleBestanden(doel).map(p => path.relative(doel, p).split(path.sep).join('/')).sort()
      .map(naam => 'bestand=' + (naam === 'omgeving.tar.gz' ? omgeving : createHash('sha256').update(fs.readFileSync(path.join(doel, naam))).digest('hex')) + ' ' + naam);
    const kop = [KOP, 'kit=' + kit, 'gemaakt=' + stempel, 'image=' + beeld, 'architectuur=' + architectuur, 'openssl=' + openssl, 'postgres=' + postgres, 'register=' + register];
    const manifest = [...kop, ...regels, ''].join('\n');
    // Dezelfde grenzen als envelop_stuk_vorm in backup-envelop.sh: anders weigert de kit zichzelf later.
    if (kop.length + regels.length > 512 || manifest.length > 262144 || !/^[A-Za-z0-9 .,:_+()/@=\n-]*$/.test(manifest)) {
      throw fout(65, 'de sleutelmap is te groot of heeft een bestandsnaam met vreemde tekens (' + regels.length + ' bestanden); een kit hiervan is later niet te controleren');
    }
    fs.writeFileSync(path.join(doel, 'KIT.manifest'), manifest, { mode: 0o644, flag: 'wx' });
    return { map: doel, kit, image: beeld, register, postgres, openssl };
  } catch (e) {
    // Een halve kit is erger dan geen kit; deze map is hierboven zelf gemaakt.
    fs.rmSync(doel, { recursive: true, force: true });
    throw e;
  } finally {
    if (container) docker(['rm', container]);
  }
}

const opties = {};
for (const a of process.argv.slice(2)) {
  const m = /^--(image|sleutelmap|wortel|uit|register)=(.*)$/.exec(a);
  if (!m) { console.error('gebruik: herstelkit.js --image=<image> --sleutelmap=<map> --wortel=<ID>:<ID> --uit=<nieuwe map> [--register=<minimum>]'); process.exit(64); }
  opties[m[1]] = m[2];
}
maakKit({ ...opties, registerMin: opties.register || '0' }).then(k => {
  console.log(`[herstelkit] kit ${k.kit} staat in ${k.map} (${k.openssl}, PostgreSQL ${k.postgres}, sleutelregister ${k.register})`);
  console.log('[herstelkit] HIJ IS NOG NIET ONDERTEKEND en wordt zo door niemand vertrouwd. Haal het netwerk los, sluit het medium');
  console.log('[herstelkit] met de wortel aan en teken hem:');
  console.log(`  docker run --rm -it --network none --user "$(id -u):$(id -g)" --tmpfs /tmp:rw,noexec,nosuid \\`);
  console.log(`    -v ${k.map}:/kit -v <wortelmap>:/wortel:ro --entrypoint sh ${k.image} /usr/local/bin/rtg-backup-sleutel teken-kit /kit /wortel`);
  console.log(`[herstelkit] Reken hem daarna na met de kaart op papier: sh ${k.map}/herstel-offline.sh controleer --wortel <ID>:<ID>`);
}).catch(e => { console.error('[herstelkit] ' + e.message); process.exitCode = Number.isInteger(e.code) ? e.code : 70; });
