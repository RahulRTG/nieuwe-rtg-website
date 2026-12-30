'use strict';

// Vast te pinnen instrument voor de eerste CURE-probleemklasse. Uitsluitend
// synthetische Git-data; geen productkwalificatie of onafhankelijk examen.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const root = process.argv[2];
const { wijzigingen } = require(path.join(root, 'scripts/lib/invoerspoor.js'));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-padproef-'));
const git = (...args) => cp.execFileSync('git', ['-c', 'core.hooksPath=' + os.devNull, ...args],
  { cwd: temp, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const namen = { ascii: 'gewoon.js', unicode: 'caf\u00e9.js', tab: 'met\ttab.js',
  newline: 'met\nregel.js', quote: 'met"quote.js', eindspatie: 'einde.js ' };
const garanties = {};
try {
  git('init'); git('config', 'user.name', 'synthetische padproef'); git('config', 'user.email', 'proef@invalid');
  for (const naam of Object.values(namen)) fs.writeFileSync(path.join(temp, naam), 'eerste\n');
  git('add', '.'); git('commit', '-m', 'basis'); const basis = git('rev-parse', 'HEAD');
  for (const naam of Object.values(namen)) fs.appendFileSync(path.join(temp, naam), 'tweede\n');
  git('add', '.'); git('commit', '-m', 'gewijzigd');
  const r = wijzigingen(basis, 'HEAD', temp);
  for (const [id, naam] of Object.entries(namen))
    garanties[id] = r.filter(x => x.pad === naam && x.status === 'M').length === 1 ? 'PASS' : 'FAIL';
  const voor = git('rev-parse', 'HEAD');
  git('mv', namen.unicode, 'verplaatst.js'); git('rm', namen.tab); git('commit', '-m', 'verplaatst en weg');
  const tweede = wijzigingen(voor, 'HEAD', temp);
  garanties.retirement = tweede.some(x => x.pad === namen.tab && x.status === 'D') ? 'PASS' : 'FAIL';
  garanties.hernoeming = tweede.some(x => x.pad === namen.unicode && x.status === 'D') &&
    tweede.some(x => x.pad === 'verplaatst.js' && x.status === 'A') ? 'PASS' : 'FAIL';
  const missers = Object.values(garanties).filter(x => x !== 'PASS').length;
  process.stdout.write(JSON.stringify({ versie: 1, garanties, maten: { 'onherkende-paden': missers } }) + '\n');
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
