'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { vergelijk } = require('../scripts/lib/herhaalvergelijking');
const repo = path.join(__dirname, '..');
const bron = 'server/kern/persoonseis.js';
const meter = 'test/fixtures/cure-persoonseis.cjs';

function meet(root) {
  return JSON.parse(cp.execFileSync(process.execPath, [path.join(repo, meter), root], {
    cwd: root, encoding: 'utf8', timeout: 10000
  }));
}

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cure-semantiek-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...args) => cp.execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' }).trim();
  const write = (p, value) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), value); };
  // Exacte huidige productbronnen, geen tweede implementatie van de poorten.
  for (const p of [bron, 'server/kern/persoonseis-lijst.js', meter]) write(p, fs.readFileSync(path.join(repo, p)));
  git('init', '-q'); git('config', 'user.email', 'proef@invalid'); git('config', 'user.name', 'semantische proef');
  const commit = () => { git('add', '.'); git('commit', '-qm', 'synthetische CURE-proef'); return git('rev-parse', 'HEAD'); };
  const basis = commit(), origineel = fs.readFileSync(path.join(root, bron), 'utf8');
  const kandidaat = (id, inhoud) => {
    git('checkout', '--detach', basis); write(bron, inhoud);
    return { id, commit: commit() };
  };
  const verwijder = (van, tot) => {
    const start = origineel.indexOf(van), end = origineel.indexOf(tot, start);
    assert.ok(start >= 0 && end > start, 'Variant moet expliciet op de huidige bron passen');
    return origineel.slice(0, start) + origineel.slice(end);
  };
  const werkAlsHandeling = verwijder('  function magHandeling(', '  /* De persoon-sleutel')
    .replace('return { magWerkenHier, magHandeling,', 'return { magWerkenHier, magHandeling: (genre, handeling, persoon) => magWerkenHier(genre, persoon),');
  const handelingAlsWerk = verwijder('  function magWerkenHier(', '  /* Mag deze mens deze HANDELING')
    .replace('return { magWerkenHier, magHandeling,', "return { magWerkenHier: (genre, persoon) => magHandeling(genre, 'voorschrijven', persoon), magHandeling,");
  assert.ok(Buffer.byteLength(werkAlsHandeling) < Buffer.byteLength(origineel));
  assert.ok(Buffer.byteLength(handelingAlsWerk) < Buffer.byteLength(origineel));
  const kandidaten = [kandidaat('werk-voor-alles', werkAlsHandeling), kandidaat('handeling-voor-alles', handelingAlsWerk)];
  const plan = { formaat: 'rtg-herhaalvergelijking-v1', basis,
    omgeving: { node: process.version, platform: process.platform, arch: process.arch },
    instrument: { commit: basis, pad: meter, blob: git('rev-parse', basis + ':' + meter) },
    scope: [bron], garanties: Object.keys(meet(repo).garanties), maten: ['bronbytes'], kandidaten,
    budget: { perProefMs: 2000, totaalMs: 30000 } };
  git('checkout', '--detach', basis);
  return { root, plan, basis, instrument: basis, git, kandidaat, origineel };
}

test('domeininstrument bewaakt veertien bestaande persoonscontracten', () => {
  const r = meet(repo);
  assert.equal(Object.keys(r.garanties).length, 14);
  assert.ok(Object.values(r.garanties).every(v => v === 'PASS'));
});

test('kortere samenvoegingen verliezen betekenis en krijgen geen voorstel', async t => {
  const f = fixture(t), r = await vergelijk(f);
  assert.ok(r.kolommen.every(k => k.stand === 'GEMETEN'));
  const [basis, werk, handeling] = r.kolommen;
  assert.ok(Object.values(basis.uitslag.garanties).every(v => v === 'PASS'));
  assert.equal(werk.uitslag.garanties['balie-mag-niet-voorschrijven'], 'FAIL');
  assert.equal(handeling.uitslag.garanties['balie-mag-werken'], 'FAIL');
  assert.equal(handeling.uitslag.garanties['opvang-zonder-vog-geweigerd'], 'FAIL');
  for (const k of [werk, handeling]) assert.ok(k.uitslag.maten.bronbytes < basis.uitslag.maten.bronbytes);
  assert.equal(r.oordeel.stand, 'NIET_WIJZIGEN', 'Semantisch verlies moet kortere kandidaten blokkeren');
  assert.equal(r.oordeel.voorstel, null);
  assert.equal(r.behoud, 'REGRESSIE');
  assert.equal(r.onafhankelijkeGoedkeuring, false);
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('rev-parse', 'HEAD'), f.basis);
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
  t.diagnostic(JSON.stringify({ bronobjecten: Object.fromEntries([bron, 'server/kern/persoonseis-lijst.js']
    .map(p => [p, f.git('rev-parse', f.basis + ':' + p)])), vergelijking: r }));
});

for (const [naam, inhoud] of [['onleesbaar', 'module.exports = ;'], ['ontbrekende-api', 'module.exports = () => ({});']]) {
test('semantische kandidaat blijft onbekend bij ' + naam, async t => {
  const f = fixture(t);
  f.plan.kandidaten.push(f.kandidaat(naam, inhoud));
  f.git('checkout', '--detach', f.basis);
  const r = await vergelijk(f);
  assert.equal(r.oordeel.stand, 'ONVOLDOENDE_BEWIJS');
  assert.equal(r.oordeel.voorstel, null);
});
}
