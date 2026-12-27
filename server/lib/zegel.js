/* RTG Zegel: "bewijs alles, toon niets, werkt offline".

   Een lid bewijst een FEIT aan een partner (18+, geldig lid, welke pas) zonder
   de onderliggende data te tonen: geen naam, geen geboortedatum, geen pasnummer.
   Het zegel is een compact, ondertekend token dat de partner-app met alleen de
   PUBLIEKE sleutel controleert -- dus offline, zonder serveroproep.

   Drie eigenschappen die dit uniek maken, allemaal op onze eigen node:crypto:
   1. Selectieve onthulling: alleen expliciet toegestane claims gaan mee; ruwe
      persoonsgegevens komen er nooit in.
   2. Offline verifieerbaar: Ed25519-handtekening; controleer() heeft geen server,
      geen state -- alleen de publieke sleutel.
   3. Onkoppelbare identiteit: het onderwerp is een PAARSGEWIJS pseudoniem
      (HMAC over codenaam + partner). Twee partners kunnen een lid nooit
      onderling matchen; hetzelfde lid bij dezelfde partner blijft wel herkenbaar.

   Geen eigen cryptografie uitgevonden: puur Ed25519 + HMAC-SHA256 uit node:crypto. */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { vormKlopt, MAX_DUUR } = require('../../public/shared/zegelcheck');   // een regel voor balie en server

// Alleen deze claims mogen in een zegel. Zo kan er per ongeluk nooit een ruw
// persoonsgegeven (naam, geboortedatum, ...) in belanden: selectieve onthulling.
const CLAIMS_TOEGESTAAN = new Set(['leeftijd18', 'leeftijd21', 'lid', 'pas', 'foundation', 'zakelijk']);

const b64u = (b) => Buffer.from(b).toString('base64url');

function canoniekBericht(value) {
  if (Array.isArray(value)) return '[' + value.map(canoniekBericht).join(',') + ']';
  if (value && typeof value==='object') return '{' + Object.keys(value).sort()
    .map(key=>JSON.stringify(key)+':'+canoniekBericht(value[key])).join(',') + '}';
  return JSON.stringify(value===undefined ? null : value);
}

const berichtHash=value=>crypto.createHash('sha256').update(canoniekBericht(value)).digest('hex');

function controleerBericht(proof,payload,publiekeSleutelB64u,options={}) {
  try {
    if (!proof || proof.algorithm!=='Ed25519' || proof.canonicalizationVersion!==1 || proof.schemaVersion!==1 ||
        !proof.keyId || !proof.issuer || !proof.payloadHash || !proof.signature || !proof.issuedAt)
      return {geldig:false,reden:'vorm'};
    const calculated=berichtHash(payload);
    if (calculated!==proof.payloadHash) return {geldig:false,reden:'payload'};
    const statement={algorithm:proof.algorithm,keyId:proof.keyId,issuer:proof.issuer,schemaVersion:proof.schemaVersion,
      canonicalizationVersion:proof.canonicalizationVersion,payloadHash:proof.payloadHash,issuedAt:proof.issuedAt};
    const pub=crypto.createPublicKey({key:Buffer.from(publiekeSleutelB64u,'base64url'),format:'der',type:'spki'});
    if (!crypto.verify(null,Buffer.from(canoniekBericht(statement)),pub,Buffer.from(proof.signature,'base64url')))
      return {geldig:false,reden:'handtekening'};
    if (options.revokedAt && proof.issuedAt>=options.revokedAt) return {geldig:false,reden:'sleutel-ingetrokken'};
    return {geldig:true,issuer:proof.issuer,keyId:proof.keyId,payloadHash:proof.payloadHash,
      historisch:!!options.revokedAt && proof.issuedAt<options.revokedAt};
  } catch(e) { return {geldig:false,reden:'fout'}; }
}

/* Pure, offline verificatie: alleen de publieke sleutel (base64url SPKI-DER)
   nodig. Geen server, geen state. Dit is wat een partner-app draait. De vorm hoort
   bij de controle: `tekenBericht` hieronder tekent met dezelfde sleutel, en wie
   alleen naar de handtekening kijkt neemt ook dat aan voor een Zegel. */
function controleer(token, publiekeSleutelB64u, nu) {
  try {
    const punt = String(token).indexOf('.');
    if (punt < 0) return { geldig: false, reden: 'vorm' };
    const p = String(token).slice(0, punt);
    const s = String(token).slice(punt + 1);
    const pub = crypto.createPublicKey({ key: Buffer.from(publiekeSleutelB64u, 'base64url'), format: 'der', type: 'spki' });
    const payload = Buffer.from(p, 'base64url');
    if (!crypto.verify(null, payload, pub, Buffer.from(s, 'base64url'))) return { geldig: false, reden: 'handtekening' };
    const data = JSON.parse(payload.toString('utf8'));
    if (!vormKlopt(data)) return { geldig: false, reden: 'vorm' };
    const t = nu || Math.floor(Date.now() / 1000);
    if (t > data.exp) return { geldig: false, reden: 'verlopen', sub: data.sub };
    return { geldig: true, sub: data.sub, claims: data.claims, exp: data.exp, partner: data.aud || null };
  } catch (e) { return { geldig: false, reden: 'fout' }; }
}

/* Een sleutel publiceren is iets anders dan hem schrijven: zie
   server/lib/sleutelbestand.js, waar deze reparatie van 15 september 2026 nu
   woont, zodat elke sleutel in de datamap haar krijgt en niet alleen deze. */
const { leesOfPubliceer } = require('./sleutelbestand');

/* De uitgevende kant: houdt de geheime Ed25519-sleutel en de HMAC-master vast
   (in de datamap, 0600, staat in .gitignore -- net als de andere sleutels). */
function maakZegel({ dataDir }) {
  const sleutelPad = path.join(dataDir, 'zegel.key');
  const masterPad = path.join(dataDir, 'zegel-master.key');
  let priv, pubDer, master;

  const pem = leesOfPubliceer(sleutelPad,
    () => crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }),
    (p) => fs.readFileSync(p, 'utf8'));
  try {
    priv = crypto.createPrivateKey(pem);
  } catch (e) {
    throw new Error('de zegelsleutel in ' + sleutelPad + ' is niet te lezen (' + (e && e.message || e) +
      '). Hij wordt met opzet NIET vervangen: dat zou elk bestaand token ongeldig maken. ' +
      'Zet hem terug uit een reservekopie, of verwijder hem bewust om een nieuwe te laten maken.');
  }
  pubDer = crypto.createPublicKey(priv).export({ type: 'spki', format: 'der' });

  master = leesOfPubliceer(masterPad, () => crypto.randomBytes(32), (p) => fs.readFileSync(p));

  function publiekeSleutel() { return b64u(pubDer); }
  const sleutelId = 'ed25519:' + crypto.createHash('sha256').update(pubDer).digest('hex').slice(0,24);

  // Paarsgewijs pseudoniem: stabiel per (codenaam, partner), onkoppelbaar erbuiten.
  function pseudoniem(codenaam, partner) {
    return 'pw_' + crypto.createHmac('sha256', master).update(String(codenaam) + '|' + String(partner || 'RTG')).digest('base64url').slice(0, 16);
  }

  // Maak een zegel. claims wordt gefilterd op de whitelist (selectieve onthulling);
  // geldigMin is de levensduur in minuten (kort: het is een momentbewijs).
  function zegel({ codenaam, partner, claims, geldigMin }) {
    const toegestaan = {};
    for (const k of Object.keys(claims || {})) if (CLAIMS_TOEGESTAAN.has(k)) toegestaan[k] = claims[k];
    const iat = Math.floor(Date.now() / 1000);
    const data = {
      v: 1, sub: pseudoniem(codenaam, partner), aud: partner || null,
      claims: toegestaan, iat, exp: iat + Math.max(1, Math.min(MAX_DUUR / 60, Number(geldigMin) || 5)) * 60
    };
    const payload = Buffer.from(JSON.stringify(data));
    const p = payload.toString('base64url');
    const s = crypto.sign(null, payload, priv).toString('base64url');
    return p + '.' + s;
  }

  function tekenBericht(issuer,payload,options={}) {
    const statement={algorithm:'Ed25519',keyId:options.keyId || sleutelId,issuer:String(issuer || ''),schemaVersion:1,
      canonicalizationVersion:1,payloadHash:berichtHash(payload),issuedAt:String(options.issuedAt || new Date().toISOString())};
    if (!statement.issuer) throw new Error('Een servicebewijs vereist een issuer.');
    return {...statement,signature:crypto.sign(null,Buffer.from(canoniekBericht(statement)),priv).toString('base64url')};
  }

  return {
    publiekeSleutel, pseudoniem, zegel,
    controleer: (token, nu) => controleer(token, publiekeSleutel(), nu),sleutelId,
    tekenBericht,controleerBericht:(proof,payload,options)=>controleerBericht(proof,payload,publiekeSleutel(),options)
  };
}

module.exports = { maakZegel, controleer, controleerBericht, canoniekBericht, berichtHash, CLAIMS_TOEGESTAAN };
