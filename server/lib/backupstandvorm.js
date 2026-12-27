/* DE VORM VAN HET STANDBESTAND van de back-upsidecar: een kopregel, en daarna
   `naam=waarde` per regel. scripts/docker/backup-envelop.sh schrijft het. Wat de
   stand BETEKENT, staat in ../backupketenstand.js; hier staat alleen of er iets
   leesbaars ligt. */
'use strict';

const KOP = 'RTG-BACKUP-STAND 1';
const REGEL = /^([a-z0-9-]+)=([A-Za-z0-9 .,:_+()/@-]*)$/;
const STEMPEL = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/;

function tijdVan(stempel) {
  const m = STEMPEL.exec(stempel || '');
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return Number.isFinite(t) ? t : null;
}

/* Het bestand komt van buiten dit proces. Alles wat niet precies de afgesproken
   vorm heeft is onbekend, en geen half gelezen stand. */
function ontleed(tekst) {
  const regels = String(tekst).split('\n');
  if (regels.pop() !== '' || regels.length > 32 || regels.shift() !== KOP) return null;
  const velden = {};
  for (const regel of regels) {
    const m = REGEL.exec(regel);
    if (!m || Object.hasOwn(velden, m[1])) return null;
    velden[m[1]] = m[2];
  }
  return velden;
}

module.exports = { KOP, tijdVan, ontleed };
