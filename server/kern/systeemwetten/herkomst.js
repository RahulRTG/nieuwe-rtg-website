/* SYSTEEMWET: CRYPTOGRAFISCHE HERKOMST EN ZEGELKETEN.

   Elke append-only actiereeks (actiebonnen, besluiten, overdrachten) wordt met
   deze module verifieerbaar aan zijn voorganger geketend met SHA-256 over
   canoniek gesorteerde JSON. Puur `node:crypto`, nul externe pakketten.

   TWEE ZEGELS, EEN ONBREEKBARE KETEN:
   1. `herkomst` verzegelt de onveranderlijke AANMAAKVELDEN van een regel en
      ketent aan de voorganger (`vorigeHash -> zegelHash`). Daardoor breekt de
      keten niet wanneer een oudere wachtende bon pas later wordt bevestigd.
   2. `afwikkelingZegel` verzegelt de LATERE AFWIKKELING (`stand`, wie bevestigde
      of introk, en `uitkomst`) en bindt die cryptografisch aan `herkomst.zegelHash`.
      Achteraf knoeien aan de aanmaak OF aan de afwikkeling valt dus allebei door
      de mand bij `verifieerKeten()`. */
'use strict';

const crypto = require('node:crypto');

const GENESIS = '0'.repeat(64);
const ALGORITME = 'sha256';
const AFWIKKEL_VELDEN = new Set([
  'herkomst', 'afwikkelingZegel', 'stand', 'bevestigdDoor', 'bevestigdAt',
  'ingetrokken', 'ingetrokkenDoor', 'ingetrokkenAt', 'ingetrokkenReden', 'uitkomst'
]);

function canoniekeVorm(waarde) {
  if (waarde === null || typeof waarde !== 'object') return JSON.stringify(waarde);
  if (Array.isArray(waarde)) return '[' + waarde.map(canoniekeVorm).join(',') + ']';
  const sleutels = Object.keys(waarde).filter((k) => waarde[k] !== undefined).sort();
  return '{' + sleutels.map((k) => JSON.stringify(k) + ':' + canoniekeVorm(waarde[k])).join(',') + '}';
}

function sha256(tekst) {
  return crypto.createHash(ALGORITME).update(String(tekst), 'utf8').digest('hex');
}

function aanmaakInhoud(item) {
  if (!item || typeof item !== 'object') return item;
  const uit = {};
  for (const k of Object.keys(item)) {
    if (AFWIKKEL_VELDEN.has(k)) continue;
    uit[k] = item[k];
  }
  return uit;
}

function afwikkelInhoud(item) {
  return {
    creatieHash: item && item.herkomst ? item.herkomst.zegelHash : null,
    stand: item && item.stand != null ? item.stand : null,
    bevestigdDoor: item && item.bevestigdDoor != null ? item.bevestigdDoor : null,
    bevestigdAt: item && item.bevestigdAt != null ? item.bevestigdAt : null,
    ingetrokken: item && item.ingetrokken != null ? item.ingetrokken : null,
    ingetrokkenDoor: item && item.ingetrokkenDoor != null ? item.ingetrokkenDoor : null,
    ingetrokkenAt: item && item.ingetrokkenAt != null ? item.ingetrokkenAt : null,
    ingetrokkenReden: item && item.ingetrokkenReden != null ? item.ingetrokkenReden : null,
    uitkomst: item && item.uitkomst != null ? item.uitkomst : null
  };
}

/* Verzegel de onveranderlijke aanmaakvelden van `item`, geketend aan `vorige`. */
function verzegel(item, vorige, meta) {
  const v = vorige && vorige.herkomst ? vorige.herkomst : null;
  const vorigeHash = (v && typeof v.zegelHash === 'string' && v.zegelHash.length === 64) ? v.zegelHash : GENESIS;
  const ketenNr = v && Number.isInteger(v.ketenNr) ? v.ketenNr + 1 : 1;
  const domein = String((meta && meta.domein) || 'rtg');
  const zegelHash = sha256(canoniekeVorm({ ketenNr, vorigeHash, domein, inhoud: aanmaakInhoud(item) }));
  return { algoritme: ALGORITME, ketenNr, vorigeHash, zegelHash, kort: zegelHash.slice(0, 12), domein };
}

/* Verzegel de actuele afwikkelingstoestand gebonden aan het aanmaakzegel. */
function verzegelAfwikkeling(item) {
  if (!item || !item.herkomst || !item.herkomst.zegelHash) return null;
  const zegelHash = sha256(canoniekeVorm(afwikkelInhoud(item)));
  return { algoritme: ALGORITME, zegelHash, kort: zegelHash.slice(0, 12) };
}

/* Controleer een reeks items. `volgorde`: 'nieuwste-eerst' (zoals unshift in
   rahulBonnen) of 'oudste-eerst'. Legacy-items zonder `herkomst` worden apart
   geteld en nooit als geldig verzonnen. */
function verifieerKeten(lijst, opties) {
  const o = opties || {};
  const ruw = Array.isArray(lijst) ? lijst.slice() : [];
  const chronologisch = o.volgorde === 'nieuwste-eerst' ? ruw.reverse() : ruw;
  const metZegel = chronologisch.filter((x) => x && x.herkomst && x.herkomst.zegelHash);
  const zonderZegel = chronologisch.length - metZegel.length;
  let vorigeHash = null;
  for (let i = 0; i < metZegel.length; i++) {
    const item = metZegel[i];
    const h = item.herkomst;
    const verwacht = sha256(canoniekeVorm({
      ketenNr: h.ketenNr, vorigeHash: h.vorigeHash,
      domein: String(h.domein || 'rtg'), inhoud: aanmaakInhoud(item)
    }));
    if (h.zegelHash !== verwacht) {
      return { geldig: false, gecontroleerd: i + 1, zonderZegel,
        reden: 'aanmaakinhoud van regel ' + h.ketenNr + ' wijkt af van zijn zegel' };
    }
    if (vorigeHash !== null && h.vorigeHash !== vorigeHash) {
      return { geldig: false, gecontroleerd: i + 1, zonderZegel,
        reden: 'ketenbreuk bij regel ' + h.ketenNr };
    }
    if (item.afwikkelingZegel) {
      const verwachtAfw = sha256(canoniekeVorm(afwikkelInhoud(item)));
      if (item.afwikkelingZegel.zegelHash !== verwachtAfw) {
        return { geldig: false, gecontroleerd: i + 1, zonderZegel,
          reden: 'afwikkeling van regel ' + h.ketenNr + ' wijkt af van zijn zegel' };
      }
    }
    vorigeHash = h.zegelHash;
  }
  return { geldig: true, gecontroleerd: metZegel.length, zonderZegel, kopHash: vorigeHash };
}

module.exports = { GENESIS, ALGORITME, canoniek: canoniekeVorm, sha256, verzegel, verzegelAfwikkeling, verifieerKeten };
