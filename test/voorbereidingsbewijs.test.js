'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const P = require('../scripts/lib/pr-voorbereiding');
const B = require('../scripts/voorbereidingsbewijs');

function omgeving(t, stappen) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bronbewijs-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  fs.writeFileSync(path.join(root, '.gitignore'), '.release/\n');
  fs.writeFileSync(path.join(root, 'scripts/lib/pr-voorbereiding.js'), 'exports.STAPPEN = ' + JSON.stringify(stappen));
  fs.writeFileSync(path.join(root, 'controle.js'), 'console.log("gemeten");');
  const git = args => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git(['init', '-q']);
  git(['add', '.']);
  git(['-c', 'user.name=proef', '-c', 'user.email=proef@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture']);
  return root;
}
const stappen = [{ fase: 'bron', id: 'controle', script: 'controle.js', args: [] }];

test('de workflow weigert een oud of beperkter kandidaatprotocol vóór uitvoering', t => {
  for (const plan of [stappen.map(({ fase, ...rest }) => rest), [], [{ ...stappen[0], args: ['--overslaan'] }]]) {
    const root = omgeving(t, plan);
    assert.throws(() => B.protocol(root, stappen), /verplichte bronset/);
    assert.equal(fs.existsSync(path.join(root, '.release')), false);
  }
});

test('de workflow accepteert uitsluitend compleet bronbewijs op haar verwachte plan en bron', async t => {
  const root = omgeving(t, stappen);
  B.protocol(root, stappen);
  await P.uitvoeren(root, { stappen, hostslot: path.join(root, '.release/hostslot') });
  const rapport = B.bewijs(root, stappen);
  assert.equal(rapport.stand, 'VOORBEREID');
  assert.throws(() => B.bewijs(root, [...stappen, { ...stappen[0], id: 'ontbreekt' }]), /andere kandidaat/);
  const log = path.join(root, '.release/pr-voorbereiding', rapport.ronde, 'controle.log');
  fs.appendFileSync(log, 'vervalst');
  assert.throws(() => B.bewijs(root, stappen), /gewijzigd/);
});
