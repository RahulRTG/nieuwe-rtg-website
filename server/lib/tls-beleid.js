/* HET TLS-BELEID: de ene plek waar staat welke sleuteluitwisseling, versievloer
   en suites dit huis spreekt, naar binnen en naar buiten.

   WAAROM. Wie nu een verbinding opneemt, kan hem later openen als de
   sleuteluitwisseling klassiek was (X25519, P-256). Een hybride groep legt ML-KEM
   naast zo'n kromme: beide moeten breken. OpenSSL 3.5 zet zo'n groep zelf al
   voorop, maar dat was een standaard van een ander: niets legde hem hier vast en
   niets mat hem.

   NAAR BINNEN, RTG_TLS_BELEID:
     voorkeur   hybride zodra de client het kan, klassiek voor wie het niet kan
     eis        uitsluitend hybride
     klassiek   geen hybride: een bewuste keuze, bij elke start luid gemeld
   TLS 1.3 is de vloer; TLS 1.2 kan nooit hybride zijn. RTG_TLS_MIN=1.2 is de
   weg terug, en die meldt zich ook. Post van buiten heeft een eigen profiel:
   daar moet elke mailserver kunnen afleveren.

   NAAR BUITEN:
     intern     beide kanten zijn van RTG: TLS 1.3 en alleen hybride, anders geen
                verbinding. RTG_TLS_INTERN_VOORKEUR noemt de hosts die nog niet
                kunnen; die mogen terugvallen en dat wordt gemeld
     extern     een derde partij: hybride voorop, klassiek als zij niet anders
                kan, en onder TLS 1.3 alleen ECDHE met AEAD

   WAT DIT NIET DOET. Het certificaat, en dus het bewijs WIE er antwoordt, blijft
   klassiek (WebPKI). En waar iets anders de TLS afhandelt (tunnel, CDN, eigen
   proxy) telt dit beleid niet: daar zegt alleen scripts/publieke-tls-proef.js wat.

   Zet nooit tls.DEFAULT_ECDH_CURVE of DEFAULT_MIN_VERSION. Die gelden voor het
   hele proces, ook voor een inkomende deur die zijn eigen lijst niet noemt. */
'use strict';
const tls = require('tls');
const net = require('net');
const { SSL_OP_NO_TICKET } = require('crypto').constants;

const HYBRIDE = ['X25519MLKEM768', 'SecP256r1MLKEM768', 'SecP384r1MLKEM1024'];
const KLASSIEK = ['X25519', 'prime256v1', 'secp384r1'];
const STANDEN = ['voorkeur', 'eis', 'klassiek'];

const SUITES13 = ['TLS_AES_256_GCM_SHA384', 'TLS_CHACHA20_POLY1305_SHA256'];
const SUITES12 = ['ECDHE-ECDSA-AES256-GCM-SHA384', 'ECDHE-RSA-AES256-GCM-SHA384',
  'ECDHE-ECDSA-CHACHA20-POLY1305', 'ECDHE-RSA-CHACHA20-POLY1305',
  'ECDHE-ECDSA-AES128-GCM-SHA256', 'ECDHE-RSA-AES128-GCM-SHA256'];
// Voor wie wij niet kiezen: AES-128 mag nog mee, maar altijd als laatste.
const SUITES_RUIM = SUITES13.concat('TLS_AES_128_GCM_SHA256', SUITES12).join(':');

/* Kan deze Node het? Meten en niet aan een versienummer afleiden: het hangt aan
   de OpenSSL eronder. Een onbekende groep laat createSecureContext werpen. */
let gemeten = null;
function hybrideGroepen() {
  if (!gemeten) gemeten = HYBRIDE.filter(g => {
    try { tls.createSecureContext({ ecdhCurve: g }); return true; } catch (e) { return false; }
  });
  return gemeten;
}
const kanHybride = () => hybrideGroepen().includes(HYBRIDE[0]);
const runtime = () => 'Node ' + process.versions.node + ' met OpenSSL ' + process.versions.openssl;
const kanNiet = () => runtime() + ' kent de groep ' + HYBRIDE[0] + ' niet.';
const weiger = tekst => { throw Object.assign(new Error('[tls] ' + tekst), { code: 'RTG_TLS_BELEID' }); };

const hosts = v => String(v || '').split(',').map(h => h.trim().toLowerCase()).filter(Boolean);

/* Leest en keurt de instelling. `fouten` breken elke start af. `inProductie`
   alleen daar, en is daarbuiten een waarschuwing (config/tls.js): deze Node kent
   geen hybride groep (`runtimeFout`), of een schakelaar die Node zelf leest zet
   de certificaatcontrole uit op elke lijn die er niet zelf om vraagt. */
function keur(env = process.env) {
  const stand = String(env.RTG_TLS_BELEID || '').trim() || 'voorkeur';
  const min = String(env.RTG_TLS_MIN || '').trim() || '1.3';
  const fouten = [];
  if (!STANDEN.includes(stand))
    fouten.push('RTG_TLS_BELEID="' + stand + '" bestaat niet; kies voorkeur, eis of klassiek.');
  if (min !== '1.3' && min !== '1.2')
    fouten.push('RTG_TLS_MIN="' + min + '" bestaat niet; kies 1.3 of 1.2.');
  if (stand === 'eis' && min === '1.2')
    fouten.push('RTG_TLS_BELEID=eis en RTG_TLS_MIN=1.2 spreken elkaar tegen: TLS 1.2 kent geen hybride groepen.');
  for (const h of hosts(env.RTG_TLS_INTERN_VOORKEUR)) if (!net.isIP(h) && !/^[a-z0-9.-]+$/.test(h))
    fouten.push('RTG_TLS_INTERN_VOORKEUR bevat "' + h + '"; noem losse hostnamen, zonder https://, poort of jokerteken.');
  let runtimeFout = null;
  if (stand !== 'klassiek' && !kanHybride()) {
    runtimeFout = kanNiet() + ' Elke sleuteluitwisseling zou dus klassiek zijn. ' +
      'Neem een Node met OpenSSL 3.5 of nieuwer, of kies bewust RTG_TLS_BELEID=klassiek.';
    if (stand === 'eis') fouten.push(runtimeFout);
  }
  const inProductie = runtimeFout ? [runtimeFout] : [];
  if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0') inProductie.push('NODE_TLS_REJECT_UNAUTHORIZED=0 zet de certificaatcontrole ' +
    'uit voor het hele proces; elke uitgaande verbinding praat dan met wie er antwoordt. Haal hem weg.');
  return { stand, vloer: min === '1.2' ? 'TLSv1.2' : 'TLSv1.3', fouten, runtimeFout, inProductie };
}

/* Niet alleen de startkeuring houdt een ongeldig beleid tegen: elk proces dat
   hier opties haalt (poortwachter, noodserver, script) loopt er ook op vast. */
function geldig(env = process.env) {
  const k = keur(env);
  const fouten = env.NODE_ENV === 'production' ? [...new Set(k.fouten.concat(k.inProductie))] : k.fouten;
  if (fouten.length) weiger(fouten.join(' '));
  return k;
}

// Alleen hybride is alleen hybride: kan deze Node het niet, dan geen lijst en geen verbinding.
const alleenHybride = () => kanHybride() ? hybrideGroepen().join(':') : weiger(kanNiet());

/* De schuine streep is het punt. Daarmee vraagt OpenSSL een client die een
   hybride groep noemt er alsnog om (een extra ronde), ook als hij alleen een
   klassiek sleuteldeel meestuurde. In een platte lijst wint dat sleuteldeel. */
function serverGroepen(stand) {
  if (stand === 'eis') return alleenHybride();
  const h = stand === 'klassiek' ? '' : hybrideGroepen().join(':');
  return (h ? h + '/' : '') + KLASSIEK.join(':');
}

/* Als client sturen we twee sleuteldelen mee (de sterren), net als een browser:
   dan kost een server die alleen X25519 kent geen extra ronde. */
function clientGroepen(stand) {
  if (stand === 'eis') return alleenHybride();
  const h = stand === 'klassiek' ? '' : hybrideGroepen().join(':');
  return (h ? '*' + h + '/*' : '') + KLASSIEK.join(':');
}

/* Onze eigen deuren. Bij TLS 1.2 gaan sessietickets uit: zo'n ticket draagt daar
   het hoofdgeheim van de sessie, onder een sleutel van 128 bits die het hele
   procesleven meegaat. In TLS 1.3 wisselt elke hervatting opnieuw sleutels uit. */
function inkomend(env) {
  const { stand, vloer } = geldig(env);
  const oud = vloer === 'TLSv1.2';
  return Object.assign({ minVersion: vloer, ecdhCurve: serverGroepen(stand), honorCipherOrder: true,
    ciphers: SUITES13.concat(oud ? SUITES12 : []).join(':') }, oud ? { secureOptions: SSL_OP_NO_TICKET } : null);
}

/* Poort 25. Ook onder `eis` blijft klassiek hier mogen: een afzender die ons
   niet kan verstaan, levert anders in platte tekst af of helemaal niet. */
function inkomendMail(env) {
  const { stand } = geldig(env);
  return { minVersion: 'TLSv1.2', ecdhCurve: serverGroepen(stand === 'eis' ? 'voorkeur' : stand),
    honorCipherOrder: true, ciphers: SUITES_RUIM, secureOptions: SSL_OP_NO_TICKET };
}

function extern(env) {
  return { minVersion: 'TLSv1.2', ecdhCurve: clientGroepen(geldig(env).stand === 'klassiek' ? 'klassiek' : 'voorkeur'),
    ciphers: SUITES_RUIM };
}

const losGemeld = new Set();
function intern(host, env = process.env) {
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  geldig(env);
  const uit = { minVersion: 'TLSv1.3', ciphers: SUITES13.join(':'), rejectUnauthorized: true };
  if (hosts(env.RTG_TLS_INTERN_VOORKEUR).includes(h)) {
    if (!losGemeld.has(h)) {
      losGemeld.add(h);
      console.warn('[tls] RTG_TLS_INTERN_VOORKEUR: ' + h + ' mag terugvallen op een klassieke sleuteluitwisseling. ' +
        'Wat nu wordt opgenomen, is later te openen. Haal de host eruit zodra hij hybride kan.');
    }
    return Object.assign(uit, { ecdhCurve: clientGroepen('voorkeur') });
  }
  return Object.assign(uit, { ecdhCurve: clientGroepen('eis') });
}

/* Wat er is afgesproken, gelezen aan de CLIENTkant (een server ziet het niet).
   Node 24 en nieuwer noemt de groep; Node 22 geeft bij een hybride groep een
   leeg antwoord. Leeg is dus `null` (niet te zeggen) en telt nergens als bewijs. */
function uitkomst(socket) {
  const vraag = naam => (socket && socket[naam] && socket[naam]()) || null;   // een gewone socket heeft ze niet
  const protocol = vraag('getProtocol'), k = vraag('getEphemeralKeyInfo') || {};
  const klassiek = protocol !== 'TLSv1.3' || k.type === 'ECDH' || k.type === 'DH';
  return { protocol, groep: k.name || null, hybride: protocol && klassiek ? false : (HYBRIDE.includes(k.name) ? true : null) };
}

/* Terugvallen naar een derde mag, stil terugvallen niet: een regel per host. */
const klassiekGemeld = new Set();
function meldKlassiek(host, socket) {
  const u = uitkomst(socket);
  if (u.hybride === false && !klassiekGemeld.has(host) && klassiekGemeld.size < 500) {
    klassiekGemeld.add(host);
    console.warn('[tls] ' + host + ' koos ' + u.protocol + ' met een klassieke sleuteluitwisseling (' + (u.groep || 'onbekend') +
      '); wat nu op die lijn wordt opgenomen, is later te openen.');
  }
  return u;
}

/* Een weigering omdat de overkant geen hybride groep of geen TLS 1.3 kent. Node
   geeft daar per laag een andere code voor (EPROTO via https, ERR_SSL_... via
   tls), dus code en tekst tellen allebei mee. */
function weigertHybride(e) {
  return /handshake[ _]failure|protocol[ _]version|unsupported[ _]protocol|no[ _]suitable[ _]key[ _]share/i
    .test(String((e && e.code) || '') + ' ' + String((e && e.message) || ''));
}

module.exports = { HYBRIDE, STANDEN, keur, kanHybride, runtime, serverGroepen, clientGroepen,
  inkomend, inkomendMail, extern, intern, uitkomst, meldKlassiek, weigertHybride };
