/* Het dossier behoudt methode, bron, onzekerheid en de beperkte betekenis van
   scherm-eigenaarschap. Geen opslag, geen bewijsverheffing of toetsreductie. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const A = require('../scripts/lib/codearchitect');
const { dossier } = require('../scripts/lib/codearchitect-dossier');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-dossier-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bestand = 'server/routes/klok.js', route = 'POST /api/klok/timer';
  fs.mkdirSync(path.join(root, 'server/routes'), { recursive: true });
  fs.writeFileSync(path.join(root, bestand), 'module.exports = () => {};');
  const data = {
    'SYMBOLEN.json': { perBestand: [{ bestand, symbolen: [], gebruiktDoor: [], requires: [] }] },
    'ROUTEBRON.json': { perRoute: [{ route, bestand, regel: 1 }] },
    'AANROEPGRAAF.json': { routeNaarSymbool: [] },
    'GRENZEN.json': { domeinen: { klok: ['klok'] } },
    'WETTEN.json': { wetten: [] }, 'MUTATIES.json': { toetsen: {} },
    'BEWIJSSCHULD.json': { posten: [] }, 'TOETSROUTES.json': { per: {} },
    'SCHERMROUTES.json': { perScherm: [{ bestand: 'public/apps/klok.html', exact: ['/api/klok/timer'], voorvoegsels: [] },
      { bestand: 'public/apps/agenda.html', exact: [], voorvoegsels: ['/api/klok/'] }] },
    'SCHERMEIGENAAR.json': { schermen: { 'apps/klok.html': { capability: 'klok.timer', rol: 'eigenaar' } } },
    'MUTATIECONTRACT.json': { rijen: [{ route, stand: 'BLOCKED_BY_TEST_FIXTURE' },
      { route: 'GET /api/klok/timer', stand: 'PROTECTED' }], tegenspraken: [{ route, bedoeld: 'OBJECT_SCOPED' }] }
  };
  const lezer = { bron: root, wortel: root, laad(naam) {
    return data[naam] ? { naam, data: data[naam], versheid: { stand: 'mogelijk-verouderd' } } :
      { naam, ontbreekt: true, reden: naam + ' ontbreekt' };
  } };
  return { lezer, data, route, bestand };
}

test('exacte mutatie, schermrelaties en verklaarde eigenaar blijven afzonderlijk met hun bron', t => {
  const f = fixture(t), d = dossier(f.lezer, f.route);
  assert.equal(d.gevonden, true);
  assert.equal(d.toetsvindplaatsen.graad, 'vermoed');
  assert.equal(d.toetsvindplaatsen.kandidaten, null, 'zonder Git-bron blijft aanvullende toetsdekking onbekend');
  const veld = naam => d.regels.find(r => r.veld === naam);
  assert.deepEqual(veld('mutatiecontracten').waarde, [f.data['MUTATIECONTRACT.json'].rijen[0]]);
  assert.equal(veld('mutatiecontracten').waarde[0].stand, 'BLOCKED_BY_TEST_FIXTURE');
  assert.equal(veld('mutatiecontracten').versheid, 'mogelijk-verouderd');
  assert.equal(veld('schermrelaties').waarde.length, 2);
  assert.equal(veld('verklaard scherm-eigenaarschap').graad, 'vermoed');
  assert.equal(veld('toegangstegenspraken').tegenspraak, 'gevonden');
  for (const r of d.regels) {
    assert.ok(r.herkomst.register);
    assert.ok(r.herkomst.pad);
    assert.notEqual(r.graad, 'bewezen');
    assert.notEqual(r.versheid, 'actueel');
  }
  assert.equal(d.impact.toetsreductie.toegestaan, false);
  assert.ok(d.kennisgaten.some(g => g.includes('PR-overlap')));
  assert.ok(d.kennisgaten.some(g => g.includes('Gegevensgezag')));
});

test('ontbrekende bronnen en niet geclassificeerde routes worden nooit groen of alleen-lezen', t => {
  const f = fixture(t);
  delete f.data['MUTATIECONTRACT.json'];
  delete f.data['SCHERMROUTES.json'];
  delete f.data['SCHERMEIGENAAR.json'];
  const d = dossier(f.lezer, f.route);
  for (const r of d.regels) { assert.equal(r.waarde, null); assert.equal(r.graad, 'onbekend'); assert.ok(r.reden); }
  assert.ok(d.kennisgaten.some(g => g.includes('niet gelijk aan bewezen alleen-lezen')));
});

test('bronwijziging verandert het dossier; geen zelfstandige voorraad of keuze van eigenaar', t => {
  const f = fixture(t);
  const voor = dossier(f.lezer, f.bestand);
  f.data['SCHERMEIGENAAR.json'].schermen['apps/klok.html'].rol = 'toont';
  const na = dossier(f.lezer, f.bestand);
  assert.equal(na.regels.find(r => r.veld === 'verklaard scherm-eigenaarschap').waarde[0].verklaring.rol, 'toont');
  assert.equal(voor.impact.toetsreductie.toegestaan, false);
  assert.equal(dossier(f.lezer, 'niet-bestaand').gevonden, false);
});

test('onleesbare bronvorm is onbekend en niet een leeg succesvol onderzoek', t => {
  const f = fixture(t);
  f.data['MUTATIECONTRACT.json'] = { rijen: [null], tegenspraken: [null] };
  f.data['SCHERMROUTES.json'] = { perScherm: [{ bestand: 'public/apps/klok.html', exact: 'geen lijst' }] };
  const d = dossier(f.lezer, f.route);
  for (const naam of ['mutatiecontracten', 'schermrelaties', 'toegangstegenspraken']) {
    const r = d.regels.find(x => x.veld === naam);
    assert.equal(r.graad, 'onbekend');
    assert.equal(r.waarde, null);
    assert.ok(r.reden);
  }
});

test('CLI dossier schrijft niets en geeft ontbrekend onderwerp een foutcode', () => {
  const root = path.join(__dirname, '..');
  const r = spawnSync(process.execPath, ['-r', './scripts/lib/invoerspoor-preload.js', '-e',
    "process.argv=[process.execPath,'codearchitect','dossier','server/routes/klok.js','--json'];" +
    "require('./scripts/codearchitect');process.on('exit',()=>process.stderr.write('SCHRIJF='+JSON.stringify([...global.__rtgInvoerspoor.schrijf])));"],
  { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).gevonden, true);
  assert.deepEqual(JSON.parse(/SCHRIJF=(\[.*\])/.exec(r.stderr)[1]), []);
  const leeg = spawnSync(process.execPath, ['scripts/codearchitect.js', 'dossier'], { cwd: root, encoding: 'utf8' });
  assert.equal(leeg.status, 2);
  assert.equal(A.impact(A.maakLezer(), ['server/routes/klok.js']).toetsreductie.toegestaan, false);
});
