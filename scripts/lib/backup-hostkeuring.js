'use strict';
/* DE SLEUTELS VAN DE BACK-UP, BEKEKEN VANAF DE HOST.

   scripts/docker/controle.js draait zonder Docker en zonder OpenSSL 3.5. Het kan
   dus niet nagaan of een sleutel ECHT is. Dat doet het back-upimage zelf, met de
   sleutels van deze server, voordat live:deploy iets wisselt (RTG_BACKUP_KEUR=1).

   Wat alleen vanaf de host te zien is: WAAR de sleutels liggen en wie erbij kan.
   Daar gaat het in de praktijk mis, want de sleutelceremonie laat alles in een
   map achter en twee van die onderdelen horen hier juist niet te blijven. Een
   wortelsleutel op de back-upserver maakt elk register en elke herstelkit
   vervalsbaar; een houdersleutel maakt van "twee mensen samen" weer een.

   De keuring leest alleen. Zij noemt paden en rechten, nooit de inhoud. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// Het back-upimage draait in de publieke opstelling als deze gebruiker (docker-compose.live.yml).
const CONTAINER_UID = 1000;
const WORTELS = /^([0-9a-f]{64}):([0-9a-f]{64})$/;
const TEKEN = ['teken.ed25519.prive.pem', 'teken.mldsa87.prive.pem'];
const PUBLIEK = ['sleutelregister', 'sleutelregister.sig.ed25519', 'sleutelregister.sig.slhdsa256s', 'wortel.ed25519.pub', 'wortel.slhdsa256s.pub'];
const HOORT_HIER_NIET = /^(wortel\.\w+\.prive\.pem|houder(\.kem)?\.prive\.pem)$/;
const HANDLEIDING = 'zie deploy/HERSTELKIT.md';

const ligtIn = (kind, ouder) => { const r = path.relative(ouder, kind); return r !== '..' && !r.startsWith('..' + path.sep) && !path.isAbsolute(r); };
const veld = (tekst, naam) => { const m = new RegExp('^' + naam + '=(.*)$', 'm').exec(tekst); return m ? m[1] : ''; };

/* Hetzelfde getal als `openssl pkey -pubin -outform DER | sha256sum`. De PEM is
   die DER in base64, dus dit vraagt geen kennis van het algoritme zelf. */
function sleutelId(pad) {
  const m = /-----BEGIN PUBLIC KEY-----([\s\S]+?)-----END PUBLIC KEY-----/.exec(fs.readFileSync(pad, 'utf8'));
  return m ? crypto.createHash('sha256').update(Buffer.from(m[1], 'base64')).digest('hex') : null;
}

// Hoogstens zo diep en zoveel als een sleutelmap ooit is; een vergissing in het pad mag geen hele schijf aflopen.
function bestandenOnder(map, diepte = 4, tot = 2000) {
  const uit = [];
  const loop = (m, d) => {
    for (const e of fs.readdirSync(m, { withFileTypes: true })) {
      if (uit.length >= tot) return;
      const p = path.join(m, e.name);
      if (e.isDirectory()) { if (d > 1) { try { loop(p, d - 1); } catch (f) { /* niet te lezen telt niet mee; de map zelf is al gekeurd */ } } }
      else uit.push(p);
    }
  };
  loop(map, diepte);
  return uit;
}

function keurBackupsleutels(live, { root, opslag = [], platform = process.platform } = {}) {
  const fouten = [], waarschuwingen = [];
  const envelop = String(live.RTG_BACKUP_ENVELOP || 'hybride');
  if (envelop === 'klassiek') {
    fouten.push('RTG_BACKUP_ENVELOP=klassiek is alleen een noodmaatregel na een rollback naar een ouder back-upimage. Een uitrol vraagt de hybride envelop; haal die regel weg (' + HANDLEIDING + ').');
    return { fouten, waarschuwingen };
  }
  if (envelop !== 'hybride') {
    fouten.push('RTG_BACKUP_ENVELOP moet hybride zijn; een publieke server maakt geen back-ups zonder die envelop.');
    return { fouten, waarschuwingen };
  }

  const opslagEcht = opslag.filter(Boolean).map(m => { try { return fs.realpathSync(m); } catch (e) { return path.resolve(m); } });
  const map = (sleutel, wat) => {
    const opgegeven = String(live[sleutel] || '');
    if (!opgegeven) { fouten.push(sleutel + ' ontbreekt: ' + wat + ' komt uit de sleutelceremonie (' + HANDLEIDING + ').'); return null; }
    if (!/^[./]/.test(opgegeven)) { fouten.push(sleutel + ' moet met / of ./ beginnen; zonder dat leest Docker het als de naam van een volume.'); return null; }
    let echt;
    try {
      echt = fs.realpathSync(path.resolve(root, opgegeven));
      if (!fs.statSync(echt).isDirectory()) throw new Error('geen map');
      fs.readdirSync(echt);
    } catch (e) { fouten.push(sleutel + ' is geen leesbare map: ' + opgegeven + '.'); return null; }
    if (opslagEcht.some(o => ligtIn(echt, o) || ligtIn(o, echt))) {
      fouten.push(sleutel + ' ligt bij de back-ups. Sleutels en back-ups horen gescheiden: wie de ene plek heeft, mag de andere niet hebben.');
    }
    const st = fs.statSync(echt);
    if (platform !== 'win32' && st.uid !== CONTAINER_UID && !(st.mode & 0o001)) {
      waarschuwingen.push(sleutel + ' is van gebruiker ' + st.uid + '; het back-upimage draait als ' + CONTAINER_UID + ' en kan de map dan waarschijnlijk niet lezen (chown ' + CONTAINER_UID + ').');
    }
    return echt;
  };
  const sleutelmap = map('RTG_BACKUP_KEYS_HOST_DIR', 'de publieke sleutelmap');
  const teken = map('RTG_BACKUP_SIGN_HOST_DIR', 'de map met de ondertekensleutels van deze server');

  const wortels = WORTELS.exec(String(live.RTG_BACKUP_ROOT_IDS || ''));
  if (!wortels) {
    fouten.push('RTG_BACKUP_ROOT_IDS ontbreekt of heeft niet de vorm <Ed25519-ID>:<SLH-DSA-ID>; neem de regel over van de vertrouwenskaart.');
  }

  if (sleutelmap) keurSleutelmap(sleutelmap);
  if (teken) keurTeken(teken);
  /* De ceremonie zet wortel/ naast sleutelmap/ en teken/. Wie de hele uitvoer naar de server
     kopieert, neemt hem dus mee zonder het te merken. */
  for (const ouder of new Set([sleutelmap, teken].filter(Boolean).map(m => path.dirname(m)))) {
    if (ouder === path.parse(ouder).root) continue;
    for (const f of bestandenOnder(ouder, 3)) if (HOORT_HIER_NIET.test(path.basename(f))) {
      fouten.push('Er ligt een sleutel op deze server die hier nooit hoort: ' + f + '. De wortel hoort offline bij de eigenaar en een houdersleutel bij zijn houder; breng hem daarheen en wis hem hier.');
    }
  }
  return { fouten, waarschuwingen };

  function keurSleutelmap(m) {
    const mist = PUBLIEK.filter(n => !fs.existsSync(path.join(m, n)));
    if (mist.length) { fouten.push('RTG_BACKUP_KEYS_HOST_DIR mist ' + mist.join(', ') + '; neem de hele sleutelmap van de ceremonie over.'); return; }
    if (bestandenOnder(m).some(f => fs.statSync(f).size < 1048576 && fs.readFileSync(f, 'latin1').includes('PRIVATE KEY'))) {
      fouten.push('RTG_BACKUP_KEYS_HOST_DIR bevat een privésleutel; daar hoort alleen publiek materiaal.');
    }
    if (wortels && (sleutelId(path.join(m, 'wortel.ed25519.pub')) !== wortels[1] || sleutelId(path.join(m, 'wortel.slhdsa256s.pub')) !== wortels[2])) {
      fouten.push('De wortelsleutels in RTG_BACKUP_KEYS_HOST_DIR zijn niet die van RTG_BACKUP_ROOT_IDS. Vergelijk met de vertrouwenskaart op papier; pas de kaart nooit aan de map aan.');
    }
    const nr = Number(veld(fs.readFileSync(path.join(m, 'sleutelregister'), 'utf8'), 'volgnummer'));
    const minimaal = String(live.RTG_BACKUP_REGISTER_MIN || '0');
    if (!/^\d{1,9}$/.test(minimaal)) fouten.push('RTG_BACKUP_REGISTER_MIN moet een getal zijn: het minimale registernummer van de vertrouwenskaart.');
    else if (!(nr >= Number(minimaal))) fouten.push('Het sleutelregister (' + (nr || 'zonder nummer') + ') is ouder dan het minimum ' + minimaal + ' van de vertrouwenskaart; een ingetrokken sleutel zou er nog in meedoen.');
    const pakketten = bestandenOnder(m).filter(f => path.basename(f) === 'pakket').map(f => fs.readFileSync(f, 'utf8'));
    if (!pakketten.length) fouten.push('RTG_BACKUP_KEYS_HOST_DIR bevat geen sleutelpakket: dan kan niemand een back-up ooit openen.');
    for (const p of pakketten) {
      const nodig = Number(veld(p, 'nodig')), aantal = Number(veld(p, 'aantal'));
      if (!(nodig >= 2)) fouten.push('Een sleutelpakket gaat open met een enkele houder. Dan kan een persoon alleen elke back-up lezen; doe de ceremonie met minstens 2 houders samen.');
      const ids = [...p.matchAll(/^houder=\d+ \S+ (\S+) (\S+)$/gm)].flatMap(h => [h[1], h[2]]);
      if (new Set(ids).size !== ids.length) fouten.push('In een sleutelpakket staat dezelfde houdersleutel meer dan eens. Die persoon telt dan dubbel en opent elke back-up met minder mensen dan afgesproken; verzegel het opnieuw met een eigen sleutelpaar per houder (herverpak).');
      if (nodig >= 2 && nodig === aantal) waarschuwingen.push('Een sleutelpakket vraagt alle ' + aantal + ' houders. Valt er een weg, dan is geen enkele back-up meer te openen; neem een houder extra.');
    }
  }

  function keurTeken(m) {
    const mist = TEKEN.filter(n => !fs.existsSync(path.join(m, n)));
    if (mist.length) fouten.push('RTG_BACKUP_SIGN_HOST_DIR mist ' + mist.join(', ') + '.');
    const extra = fs.readdirSync(m).filter(n => !TEKEN.includes(n));
    if (extra.length) fouten.push('RTG_BACKUP_SIGN_HOST_DIR bevat meer dan de twee ondertekensleutels: ' + extra.slice(0, 3).join(', ') + '.');
    if (platform === 'win32') return;
    for (const p of [m, ...TEKEN.filter(n => !mist.includes(n)).map(n => path.join(m, n))]) {
      const mode = fs.statSync(p).mode & 0o777;
      if (mode & 0o077) fouten.push(p + ' is te breed toegankelijk (' + mode.toString(8) + '); alleen de back-upgebruiker mag erbij.');
    }
  }
}

module.exports = { keurBackupsleutels, sleutelId, ligtIn };
