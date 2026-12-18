'use strict';

// Lokale werkcoördinatie, geen bewijsautoriteit. Een achtergebleven slot kan
// nog bij levende kindprocessen horen; leeftijd of een dode ouder is geen vrijgave.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

function hostpad() {
  const host = crypto.createHash('sha256').update(os.hostname()).digest('hex').slice(0, 16);
  return path.join(os.homedir(), '.rtg', 'voorbereiding', host + '.lock');
}

function neem(slot, root) {
  fs.mkdirSync(path.dirname(slot), { recursive: true, mode: 0o700 });
  try { fs.mkdirSync(slot, { mode: 0o700 }); }
  catch (e) {
    if (e.code === 'EEXIST') throw new Error('Er is al een voorbereiding actief of onderbroken; ' +
      'inspecteer het bestaande slot en eigenaar.json: ' + slot);
    throw e;
  }
  const pad = path.join(slot, 'eigenaar.json');
  const eigenaar = { id: crypto.randomUUID(), pid: process.pid, root,
    gestart: new Date().toISOString() };
  try { fs.writeFileSync(pad, JSON.stringify(eigenaar), { mode: 0o600, flag: 'wx' }); }
  catch (e) { fs.rmSync(slot, { recursive: true, force: true }); throw e; }
  return () => {
    if (!fs.existsSync(slot)) return;
    const nu = JSON.parse(fs.readFileSync(pad, 'utf8'));
    if (nu.id !== eigenaar.id) throw new Error('Eigenaar van voorbereidingsslot veranderde; laat het slot staan: ' + slot);
    fs.rmSync(slot, { recursive: true, force: true });
  };
}

module.exports = { hostpad, neem };
