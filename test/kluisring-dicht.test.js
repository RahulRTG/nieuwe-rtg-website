/* EEN BESCHADIGDE KLUISRING STOPT DE START (server/accounts/ringbestand.js).

   Na een rotatie liggen naam, e-mail, telefoon en dossier onder de sleutel die
   bovenaan in vault.ring staat. Een regel die geen sleutel was, of een bestand dat
   niet te lezen was, werd overgeslagen. Dan is de oorspronkelijke sleutel weer de
   actieve: elke naam van na de rotatie toont als inlognaam, en alles wat daarna
   wordt geschreven ligt onder de sleutel die juist vervangen was. Er viel niets om,
   dus niemand keek.

   Wat hier niet mag sneuvelen: het bestand en RTG_VAULT_RING weigeren allebei wat
   geen sleutel is, met de plek erbij en zonder de inhoud; een bestand dat er niet
   is blijft gewoon, want dan is er nooit geroteerd.

   MUTATIES die zijn gedraaid (LAT.md regel 2): een foute regel overslaan, een
   leesfout inslikken en een lege ring toestaan laten elk deze toets zakken.

   Draai los: node --test test/kluisring-dicht.test.js */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { startServer, stopNet } = require('./helper');

const WORTEL = path.join(__dirname, '..');
const verseMap = t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kluisring-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  return map;
};

/* Elke stand in een eigen kind: de sleutels worden bij accounts.init() gelezen.
   `werk` krijgt de geopende accounts en geeft terug wat de toets wil zien. */
function kluis(map, werk, env = {}) {
  const code = "const accounts=require('./server/accounts');(async()=>{accounts.init();" +
    'const uit=await (' + werk + ")(accounts);console.log(JSON.stringify(uit??null));process.exit(0)})()" +
    ".catch(e=>{console.error('GEWEIGERD: '+e.message);process.exit(3)})";
  const r = spawnSync(process.execPath, ['-e', code], { cwd: WORTEL, encoding: 'utf8',
    env: { ...process.env, RTG_DATA_DIR: map, RTG_VAULT_KEY: '', RTG_VAULT_RING: '', DATABASE_URL: '', PG_URL: '', ...env } });
  return { status: r.status, fout: r.stderr, uit: r.status === 0 ? JSON.parse(r.stdout.trim().split('\n').pop()) : null };
}
const naamVan = "a=>a.realNameOf(a.findByLogin('carla@voorbeeld.test'))";

/* Een echte rotatie met het echte commando, en daarna een nieuw lid: die naam ligt
   alleen onder de sleutel uit de ring. */
function geroteerd(t) {
  const map = verseMap(t);
  const r = spawnSync(process.execPath, ['scripts/kluisbeheer.js', '--roteer'], { cwd: WORTEL, encoding: 'utf8',
    env: { ...process.env, RTG_DATA_DIR: map, RTG_VAULT_KEY: '', RTG_VAULT_RING: '', DATABASE_URL: '', PG_URL: '' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const lid = kluis(map, "a=>a.createUser({email:'carla@voorbeeld.test',username:'carla',password:'geheim12',tier:'rtg'," +
    "realName:'Carla Cohen'}).then(()=>1)");
  assert.equal(lid.status, 0, lid.fout);
  assert.equal(kluis(map, naamVan).uit, 'Carla Cohen');
  return { map, ring: path.join(map, 'vault.ring') };
}

test('een beschadigde regel of een onleesbaar bestand weigert, met de plek en zonder de inhoud', t => {
  const { map, ring } = geroteerd(t);
  const heel = fs.readFileSync(ring, 'utf8');
  const [nieuw, oud] = heel.trim().split('\n');
  const weigert = (wat, reden) => {
    const r = kluis(map, naamVan);
    assert.equal(r.status, 3, wat + ': de kluis is toch geopend en geeft ' + JSON.stringify(r.uit));
    assert.match(r.fout, reden);
    for (const k of [nieuw, oud]) assert.ok(!r.fout.includes(k.slice(0, 16)), 'de melding draagt een sleutel');
  };

  fs.writeFileSync(ring, nieuw.slice(0, 63) + '\n' + oud + '\n');
  weigert('een afgekapte eerste regel', /vault\.ring: regel 1 is geen sleutel/);
  fs.writeFileSync(ring, nieuw + '\n' + oud.replace(/.$/, 'g') + '\n');
  weigert('een verminkte tweede regel', /vault\.ring: regel 2 is geen sleutel/);
  fs.writeFileSync(ring, '\n');
  weigert('een leeg bestand', /vault\.ring bevat geen enkele sleutel/);
  // een map op die plek geeft een echte leesfout, ook als de toets als root draait
  fs.unlinkSync(ring); fs.mkdirSync(ring);
  weigert('een bestand dat niet te lezen is', /vault\.ring is niet te lezen \(EISDIR\)/);

  // terug zoals het was, met Windows-regeleinden en een lege regel: dat is geen schade
  fs.rmdirSync(ring);
  fs.writeFileSync(ring, heel.replace(/\n/g, '\r\n') + '\r\n');
  assert.equal(kluis(map, naamVan).uit, 'Carla Cohen');
});

test('een ontbrekend bestand blijft gewoon', t => {
  const map = verseMap(t);
  const r = kluis(map, "a=>require('./server/accounts/state').RING.length");
  assert.equal(r.status, 0, r.fout);
  assert.equal(r.uit, 1, 'zonder rotatie is de ring alleen de kluissleutel zelf');
});

test('RTG_VAULT_RING: dezelfde eis', t => {
  const { map, ring } = geroteerd(t);
  const [nieuw, oud] = fs.readFileSync(ring, 'utf8').trim().split('\n');
  const met = waarde => kluis(map, naamVan, { RTG_VAULT_RING: waarde });

  const stuk = met(nieuw + ',geensleutel');
  assert.equal(stuk.status, 3, 'een plek die geen sleutel is, is overgeslagen');
  assert.match(stuk.fout, /RTG_VAULT_RING: plek 2 is geen sleutel/);
  assert.ok(!stuk.fout.includes('geensleutel') && !stuk.fout.includes(nieuw.slice(0, 16)), 'de melding draagt de waarde');
  assert.equal(met(',').status, 3, 'een ring zonder sleutel wint niet stil van het bestand');

  assert.equal(met(nieuw + ', ' + oud + ',').uit, 'Carla Cohen', 'spaties en een losse komma achteraan zijn geen schade');
  assert.equal(met(' ').uit, 'Carla Cohen', 'een lege waarde laat het bestand gelden');
});

test('de server start niet met een beschadigde ring, en weer wel als hij is teruggezet', async t => {
  const { map, ring } = geroteerd(t);
  const env = { RTG_DATA_DIR: map, RTG_STORE: 'sqlite', RTG_VAULT_KEY: '', RTG_VAULT_RING: '', DATABASE_URL: '', PG_URL: '' };
  const heel = fs.readFileSync(ring, 'utf8');
  fs.writeFileSync(ring, heel.slice(1));

  const kind = spawn(process.execPath, [path.join(WORTEL, 'server', 'server.js')], {
    env: { ...process.env, NODE_ENV: 'test', RTG_BIND: '127.0.0.1', PORT: '0', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let tekst = '';
  kind.stdout.on('data', d => { tekst += d; }); kind.stderr.on('data', d => { tekst += d; });
  const code = await new Promise(klaar => {
    const grens = setTimeout(() => kind.kill('SIGKILL'), 60000);
    kind.on('exit', c => { clearTimeout(grens); klaar(c); });
  });
  assert.ok(code > 0, 'de server is met een beschadigde ring gestart (exit ' + code + ')');
  assert.match(tekst, /vault\.ring: regel 1 is geen sleutel/);

  fs.writeFileSync(ring, heel);
  const goed = await startServer({ env });
  await stopNet(goed.child);
});
