'use strict';
/* Synthetische sleutels voor de hybride toetsen (Ed25519 EN ML-DSA-87). Ze
   ontstaan op het moment dat de toets draait; de private helften blijven in het
   geheugen van de toets of in de omgeving van een kindproces dat hij zelf start.

   KAN_TEKENEN en KAN_CONTROLEREN vragen het aan de Node die nu draait en niet aan
   een versienummer. Kan hij het niet, dan slaat een toets NIET over: hij bewijst
   dan dat de code weigert. */
const crypto = require('node:crypto');

const BEGIN_PUBLIEK = Buffer.from('30820a32300b060960864801650304031303820a2100', 'hex');
const BEGIN_PRIVE = Buffer.from('3034020100300b0609608648016503040313042280' + '20', 'hex');
const probeer = f => { try { return f(); } catch (e) { return null; } };
const pem = sleutel => sleutel.export({ type:sleutel.type === 'private' ? 'pkcs8' : 'spki', format:'pem' }).toString();
const wikkel = der => '-----BEGIN PUBLIC KEY-----\n' + der.toString('base64').replace(/(.{64})/g, '$1\n').trimEnd() + '\n-----END PUBLIC KEY-----\n';

const ed25519 = () => crypto.generateKeyPairSync('ed25519');
/* Uit een zaad van 32 willekeurige bytes, want dat leest ook een Node die zelf
   geen ML-DSA-sleutels maakt. */
function mldsa87() {
  const privateKey = crypto.createPrivateKey({ key:Buffer.concat([BEGIN_PRIVE, crypto.randomBytes(32)]), format:'der', type:'pkcs8' });
  return { privateKey, publicKey:crypto.createPublicKey(privateKey) };
}
const proef = probeer(mldsa87);
const KAN_CONTROLEREN = proef !== null;
const KAN_TEKENEN = proef !== null && probeer(() => crypto.sign(null, Buffer.from('proef'), proef.privateKey)) !== null;

/* Een publiek anker met de juiste vorm waarvan niemand de private helft heeft.
   Genoeg voor wat alleen naar het ANKER kijkt, op elke Node. */
const losAnker = () => wikkel(Buffer.concat([BEGIN_PUBLIEK, crypto.randomBytes(2592)]));

/* Een ML-DSA-paar als twee stukken PEM, dus ook op een Node die het niet leest.
   Daar horen de twee niet bij elkaar, en dat geeft niet: hij moet toch weigeren. */
function tweedePaar() {
  if (KAN_CONTROLEREN) { const p = mldsa87(); return { publiek:pem(p.publicKey), prive:pem(p.privateKey) }; }
  return { publiek:losAnker(), prive:wikkel(Buffer.concat([BEGIN_PRIVE, crypto.randomBytes(32)])).replaceAll('PUBLIC KEY', 'PRIVATE KEY') };
}

/* Een echt ML-DSA-anker zoals een Node het ziet die het algoritme niet kent:
   dezelfde sleutel onder een nummer dat geen OpenSSL heeft. Hoort bij ./oude-node.js. */
function onbekend(publiek) {
  const der = Buffer.from(publiek.split('\n').filter(r => r && !r.startsWith('-')).join(''), 'base64');
  der[16] = 0x63;
  return wikkel(der);
}

/* Klopt er iets niet omdat deze Node het niet kan, dan heet dat zo. */
const isRuntimeWeigering = e => e.code === 'HYBRIDE_RUNTIME' && /Node 24\.7 of nieuwer/.test(e.message);

module.exports = { ed25519, mldsa87, losAnker, tweedePaar, onbekend, pem, wikkel, KAN_TEKENEN, KAN_CONTROLEREN, isRuntimeWeigering };
