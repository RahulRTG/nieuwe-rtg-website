/* Regel 29 zelf: de canonieke ledenpoort verifieert achter de domeinnaad.
   Alleen de gelezen bron is een fixture; de echte scanner wordt uitgevoerd.
   Deze lexicale herkenning vervangt geen HTTP-proef met ongeldige credentials. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');
const CHECK = path.join(ROOT, 'scripts/check.js');
const bron = fs.readFileSync(CHECK, 'utf8');
const begin = bron.indexOf("console.log('\\n29) ");
const eind = bron.indexOf('/* 29b)', begin);
assert.ok(begin >= 0 && eind > begin, 'de echte regel 29 heeft herkenbare grenzen');
const regel = bron.slice(begin, eind);
function meet(inhoud) {
  const fouten = [], goed = [], bestand = path.join(ROOT, 'server/routes/proef.js');
  vm.runInNewContext(regel, {
    ROOT, path, console: { log() {} },
    loop: (map, filter, bezoek) => {
      assert.equal(map, path.join(ROOT, 'server'));
      assert.ok(filter.test(bestand)); bezoek(bestand);
    },
    fs: { readFileSync: (p, encoding) => {
      assert.equal(p, bestand); assert.equal(encoding, 'utf8'); return inhoud;
    } },
    fout: x => fouten.push(x), ok: x => goed.push(x)
  }, { filename: CHECK + ':regel29' });
  return { fouten, goed };
}
const kop = "if (req.get('authorization') !== undefined)";

test('regel29 herkent delegatie naar de canonieke ledenpoort', () => {
  assert.deepEqual(meet(kop + '\nreturn kern.auth(req, res, next);').fouten, []);
  assert.deepEqual(meet("const token = req.get('authorization');\nresolveSession(token);").fouten, []);
});

test('regel29 keurt de echte gastInstap met ledenpoort goed', () => {
  const uit = meet(fs.readFileSync(path.join(ROOT, 'server/routes/gast.js'), 'utf8'));
  assert.deepEqual(uit.fouten, []); assert.equal(uit.goed.length, 1);
});

test('regel29 blijft aanwezigheid, vorm en een niet-verifier afwijzen', () => {
  for (const inhoud of [kop + '\nnext();',
    "const ingelogd = /^Bearer /.test(req.get('authorization') || '');\nnext();",
    kop + '\nreturn kern.authAanwezig(req, res, next);',
    kop + '\nreturn onbekend.auth(req, res, next);']) {
    const uit = meet(inhoud);
    assert.equal(uit.fouten.length, 1); assert.match(uit.fouten[0], /geen authenticatie/);
    assert.deepEqual(uit.goed, []);
  }
});

test('regel29 accepteert geen delegatie in commentaar of buiten het venster', () => {
  for (const inhoud of [kop + '\n// kern.auth(req, res, next);\nnext();',
    kop + '\n/* kern.auth(req, res, next); */\nnext();',
    kop + '\n' + Array(12).fill('next();').join('\n') + '\nkern.auth(req, res, next);']) {
    assert.equal(meet(inhoud).fouten.length, 1);
  }
});
