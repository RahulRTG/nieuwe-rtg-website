'use strict';

// De organisatie pint het instrument én de goedgekeurde meetlat. Deze lezer
// voert geen kandidaatcode uit. Hij leest Git-objecten, nooit een werkboom,
// kandidaatconfiguratie, .gitmodules, filters of aangeleverde bewijsrapporten.
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const bronHash = createHash('sha256').update(fs.readFileSync(__filename)).digest('hex');

// Identiteit van de geladen lezer, ook wanneer een afnemer hem later importeert.
function bronBinding() {
  let geldig = false;
  try { geldig = createHash('sha256').update(fs.readFileSync(__filename)).digest('hex') === bronHash; }
  catch { /* Ontbrekende of onleesbare bron kwalificeert geen bewijs. */ }
  return { hash: bronHash, geldig };
}

function git(root, args, encoding = 'utf8') {
  return execFileSync('git', ['--no-replace-objects', ...args], {
    cwd: root, encoding, timeout: 30000, maxBuffer: 32 * 1024 * 1024,
    env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function commit(root, sha) {
  if (!/^[a-f0-9]{40}$/.test(sha || '')) throw new Error('Volledige commit-SHA vereist.');
  if (git(root, ['cat-file', '-t', sha]).trim() !== 'commit') throw new Error('Geen commit-object.');
  return sha;
}

function boom(root, sha) {
  commit(root, sha);
  const inhoud = new TextDecoder('utf-8', { fatal: true }).decode(
    git(root, ['ls-tree', '-r', '-z', '--full-tree', sha], null));
  return new Map(inhoud.split('\0')
    .filter(Boolean).map(regel => {
      const m = /^(\d{6}) (blob|commit) ([a-f0-9]{40})\t([\s\S]+)$/.exec(regel);
      if (!m) throw new Error('Onleesbaar boomobject.');
      return [m[4], { mode: m[1], type: m[2], sha: m[3] }];
    }));
}

// Geen kandidaatgestuurde uitzonderingen. Buiten productbron en documentatie
// is alles beleid: óók nieuwe paden, tests, lockfiles, registers en instructies.
// Meetlatwijzigingen vragen promotie van een nieuwe, onafhankelijk beoordeelde
// policy-commit in de organisatie. Alleen een groen kandidaatrapport is dat niet.
function beleidsbestand(pad) {
  return !/^(server|public|docs)\//.test(pad) || /(^|\/)AGENTS\.md$/i.test(pad);
}

function controleer({ root, policyRoot = root, policy, basis, kandidaat }) {
  for (const sha of [basis, kandidaat]) commit(root, sha);
  const vertrouwd = boom(policyRoot, policy);
  const huidig = boom(root, kandidaat);
  git(root, ['merge-base', '--is-ancestor', basis, kandidaat]);
  const paden = [...new Set([...vertrouwd.keys(), ...huidig.keys()])].sort();
  const beleidswijzigingen = paden.filter(pad => beleidsbestand(pad) &&
    JSON.stringify(vertrouwd.get(pad)) !== JSON.stringify(huidig.get(pad)));
  const onveiligeObjecten = [...huidig].filter(([, b]) =>
    b.type !== 'blob' || !['100644', '100755'].includes(b.mode)).map(([pad]) => pad);
  const gewijzigd = git(root, ['diff', '--no-ext-diff', '--no-textconv', '--name-only',
    '-z', basis, kandidaat, '--']).split('\0').filter(Boolean).sort();
  const rapport = {
    formaat: 'rtg-ci-beleidsgrens-v1', policy, basis, kandidaat,
    boom: git(root, ['rev-parse', kandidaat + '^{tree}']).trim(),
    gewijzigd, beleidswijzigingen, onveiligeObjecten,
    geldig: beleidswijzigingen.length === 0 && onveiligeObjecten.length === 0
  };
  return { ...rapport, rapportHash: createHash('sha256').update(JSON.stringify(rapport)).digest('hex') };
}

module.exports = { controleer, beleidsbestand, boom, bronBinding };
