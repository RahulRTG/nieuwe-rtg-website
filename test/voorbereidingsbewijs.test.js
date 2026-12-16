'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const P = require('../scripts/lib/pr-voorbereiding');
const B = require('../scripts/voorbereidingsbewijs');

function omgeving(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bronbewijs-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  fs.writeFileSync(path.join(root, '.gitignore'), '.release/\n');
  for (const bestand of B.protocolbestanden)
    fs.copyFileSync(path.join(__dirname, '../scripts', bestand), path.join(root, 'scripts', bestand));
  fs.writeFileSync(path.join(root, 'controle.js'), 'console.log("gemeten");');
  const git = args => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git(['init', '-q']);
  git(['add', '.']);
  git(['-c', 'user.name=proef', '-c', 'user.email=proef@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture']);
  return root;
}
const stappen = [{ fase: 'bron', id: 'controle', script: 'controle.js', args: [] }];

test('de workflow weigert gewijzigd protocol zonder kandidaatcode uit te voeren', t => {
  for (const bestand of B.protocolbestanden) {
    const root = omgeving(t);
    const marker = path.join(root, 'uitgevoerd');
    fs.appendFileSync(path.join(root, 'scripts', bestand),
      '\nrequire("node:fs").writeFileSync(' + JSON.stringify(marker) + ', "fout");');
    assert.throws(() => B.protocol(root), /verplichte bronprotocol/);
    assert.equal(fs.existsSync(marker), false);
    assert.equal(fs.existsSync(path.join(root, '.release')), false);
  }
});

test('de workflow accepteert uitsluitend compleet bronbewijs op haar verwachte plan en bron', async t => {
  const root = omgeving(t);
  B.protocol(root);
  await P.uitvoeren(root, { stappen, hostslot: path.join(root, '.release/hostslot') });
  const rapport = B.bewijs(root, stappen);
  assert.equal(rapport.stand, 'VOORBEREID');
  assert.throws(() => B.bewijs(root, [...stappen, { ...stappen[0], id: 'ontbreekt' }]), /andere kandidaat/);
  const log = path.join(root, '.release/pr-voorbereiding', rapport.ronde, 'controle.log');
  fs.appendFileSync(log, 'vervalst');
  assert.throws(() => B.bewijs(root, stappen), /gewijzigd/);
});
