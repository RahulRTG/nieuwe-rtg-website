/* De retirementpoort vereist vijf afzonderlijke behoudsgebieden op basis en kandidaat.
   Synthetische meteruitslagen kwalificeren uitsluitend de poort, geen productverwijdering. */
'use strict';
// Kwalificatie van de bewijsPOORT, geen onafhankelijk examen van productcode.
// De gepinde meter levert synthetische uitslagen om ieder veto te beproeven.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { voerUit } = require('../scripts/lib/herhaaltransformatie');
const { boom } = require('../scripts/lib/ci-beleidsgrens');
const gebieden = {
  dynamischeAanroepen: 'dynamisch', historischeGegevens: 'historisch',
  beveiliging: 'beveiliging', compatibiliteit: 'contract', herstel: 'herstel'
};
function fixture(t, voor = {}, na = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-retirement-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...a) => cp.execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init'); git('config', 'user.email', 'test@invalid'); git('config', 'user.name', 'test');
  const commit = () => { git('add', '.'); git('commit', '-m', 'fixture'); return git('rev-parse', 'HEAD'); };
  const groen = Object.fromEntries(Object.values(gebieden).map(g => [g, 'PASS']));
  fs.writeFileSync(path.join(root, 'oud.js'), 'module.exports = () => 1;\n');
  fs.writeFileSync(path.join(root, 'instrument.cjs'), `const fs=require('node:fs'),path=require('node:path');
const oud=fs.existsSync(path.join(process.argv[2],'oud.js'));
console.log(JSON.stringify({versie:1,garanties:oud?${JSON.stringify({ ...groen, ...voor })}:${JSON.stringify({ ...groen, ...na })},maten:{bestanden:oud?1:0}}));`);
  const basis = commit(), tree = boom(root, basis);
  fs.rmSync(path.join(root, 'oud.js'));
  const eind = commit(); git('checkout', '--detach', basis);
  const regel = { formaat: 'rtg-herhaaltransformatie-v1', voor: basis, na: eind,
    paden: ['oud.js'], oorzaak: 'Synthetische verwijdering voor kwalificatie van de poort.',
    uitzonderingen: 'Geen uitspraak over werkelijke productdekking.', herstel: 'Caller blijft op de oorspronkelijke boom.',
    voorwaarden: [{ pad: 'oud.js', object: tree.get('oud.js') }],
    retirement: [{ pad: 'oud.js', garanties: { ...gebieden } }],
    proef: { omgeving: { node: process.version, platform: process.platform, arch: process.arch },
      instrument: { commit: basis, pad: 'instrument.cjs', blob: tree.get('instrument.cjs').sha },
      garanties: Object.values(gebieden), maten: ['bestanden'], budget: { perProefMs: 2000, totaalMs: 15000 } } };
  return { root, regel, basis, instrument: basis, git, commit };
}
function ongewijzigd(f) {
  assert.equal(f.git('rev-parse', 'HEAD'), f.basis);
  assert.equal(f.git('status', '--porcelain'), '');
  assert.equal(f.git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
  assert.equal(fs.readFileSync(path.join(f.root, 'oud.js'), 'utf8'), 'module.exports = () => 1;\n');
}
test('vijf gemeten behoudsgebieden laten alleen een geisoleerd verwijdervoorstel toe', async t => {
  const f = fixture(t), r = await voerUit(f);
  assert.equal(r.stand, 'VOORSTEL');
  assert.equal(r.retirement.stand, 'BEHOUDEN');
  assert.deepEqual(r.retirement.paden, ['oud.js']);
  assert.equal(boom(f.root, r.kandidaat).has('oud.js'), false);
  assert.equal(r.onafhankelijkeGoedkeuring, false);
  ongewijzigd(f);
});
for (const [label, wijzig] of [
  ['ontbrekende koppeling', r => { delete r.retirement; }],
  ['lege koppeling', r => { r.retirement = []; }],
  ['vreemd pad', r => { r.retirement[0].pad = 'ander.js'; }],
  ['dubbel pad', r => { r.retirement.push(r.retirement[0]); }],
  ['ontbrekend gebied', r => { delete r.retirement[0].garanties.herstel; }],
  ['extra gebied', r => { r.retirement[0].garanties.extra = 'extra'; }],
  ['zelfde proef voor alle gebieden', r => { for (const k of Object.keys(gebieden)) r.retirement[0].garanties[k] = 'dynamisch'; }],
  ['niet geplande proef', r => { r.retirement[0].garanties.herstel = 'ongepland'; }],
  ['ongeldige koppeling', r => { r.retirement = [null]; }]
]) test('weigert retirement met ' + label, async t => {
  const f = fixture(t); wijzig(f.regel);
  await assert.rejects(voerUit(f), /Retirement/);
  ongewijzigd(f);
});
for (const g of Object.values(gebieden)) {
  for (const kant of ['basis', 'kandidaat']) {
    for (const status of ['FAIL', 'UNKNOWN']) test(`${kant} ${g} ${status} blokkeert verwijdering`, async t => {
      const f = fixture(t, kant === 'basis' ? { [g]: status } : {}, kant === 'kandidaat' ? { [g]: status } : {});
      const r = await voerUit(f);
      // Bij een gerepareerde FAIL op de basis zou de algemene vergelijker wel
      // voorstellen; retirement vereist specifiek BEHOUD, geen reparatiesaldo.
      assert.equal(r.stand, 'NIET_TOEPASSEN', 'Retirement moet behoud op beide bronbeelden eisen');
      assert.equal(r.retirement.stand, 'ONVOLDOENDE_BEWIJS');
      ongewijzigd(f);
    });
  }
}
test('gewijzigde verwijderbron maakt eerder recept ongeldig', async t => {
  const f = fixture(t);
  fs.appendFileSync(path.join(f.root, 'oud.js'), '// nieuwe verantwoordelijkheid\n');
  f.basis = f.commit();
  await assert.rejects(voerUit(f), /Bronvoorwaarde/);
  assert.equal(f.git('rev-parse', 'HEAD'), f.basis);
});
