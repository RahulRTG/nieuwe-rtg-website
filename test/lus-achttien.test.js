/* EEN KIND WORDT 18 (server/foundation/gezinachttien.js), op een ECHTE server met accountplicht.

   Het gezin ontstaat terwijl de kinderen nog 12, 15 en 17 zijn. Daarna start dezelfde map met
   de klok zes dagen verder: de verjaardagen zijn geweest en de ronde heeft gelopen. Zo meet dit
   de dag zelf, en niet een nagebouwd profiel. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, stopNet, keurLidGoed } = require('./helper');
const { gezinAanAccount } = require('./gezinaccount');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-achttien-'));
const ENV = { RTG_ENC_KEY: 'k'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64),
  SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_DEMO: '1', RTF_GEZIN_ACCOUNTPLICHT: '1' };
// jarig over vier dagen: vandaag nog een jaar te jong
const jarig = jaren => { const d = new Date(Date.now() + 4 * 86400000); return (d.getUTCFullYear() - jaren) + d.toISOString().slice(4, 10); };
let child, base, gezin, noor, noorSessie, vol, post;
const maakPost = b => async (pad, body, token) => {
  const r = await fetch(b + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) });
  const tekst = await r.text(); let lijf = {}; try { lijf = JSON.parse(tekst); } catch (e) {}
  return { status: r.status, body: lijf, tekst };
};
const lees = (pad, token) => fetch(base + '/api/foundation/gezin/' + gezin.code + pad, { headers: { Authorization: 'Bearer ' + token } })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
async function account(geboren) {
  const u = Math.random().toString(36).slice(2, 10);
  const r = await post('/api/auth/register', { name: 'Jong Lid', email: u + '@voorbeeld.nl', password: 'geheim12345', geboortedatum: geboren, tier: 'guest' });
  assert.ok(r.body.token, r.tekst.slice(0, 200));
  return { token: r.body.token, codenaam: r.body.state.user.codename };
}

test.before(async () => {
  const eerst = await startServer({ env: ENV });
  try {
    post = maakPost(eerst.base);
    gezin = await gezinAanAccount(eerst.base, { kind: { naam: 'Noor', geboortedatum: jarig(18) } });
    noor = gezin.kind.profiel; noorSessie = gezin.kind.token;
    for (const [naam, j] of [['Sam', 16], ['Mila', 13]]) {
      const k = await post('/api/rtf/eigen-gezin/kind', { naam, geboortedatum: jarig(j) }, gezin.ouder.token);
      assert.equal(k.status, 200, k.tekst);
      gezin[naam] = k.body.profiel;
    }
    const s = await post('/api/rtf/welzijn/toestemming', { code: gezin.code, token: noorSessie, aan: true });
    assert.equal(s.status, 200, s.tekst);
    const d = await post('/api/rtf/welzijn/stemming', { code: gezin.code, token: noorSessie, gevoel: 'blij', notitie: 'van mij' });
    assert.equal(d.status, 200, d.tekst);
    vol = await post('/api/rtf/welzijn/dagboek', { code: gezin.code, token: noorSessie });
    const t = await post('/api/foundation/gezin/toestemming/gezondheid', { code: gezin.code, token: gezin.token, aan: true });
    assert.equal(t.status, 200, t.tekst);
    const m = await post('/api/foundation/gezin/gezondheid/medicijn', { code: gezin.code, token: gezin.token, voor: noor.id, naam: 'Pufje' });
    assert.equal(m.status, 200, 'onder de 18 beheert de ouder de kaart: ' + m.tekst);
    // een ouder met een uitnodiging voor een minderjarige: bestaat niet
    const teVroeg = await post('/api/rtf/eigen-ingang/uitnodig', { profielId: noor.id }, gezin.ouder.token);
    assert.equal(teVroeg.status, 409, teVroeg.tekst);
  } finally { await stopNet(eerst.child); }
  ({ child, base } = await startServer({ env: { ...ENV, RTG_KLOK: '+5d' } }));
  post = maakPost(base);
});
test.after(() => { stop(child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

const opBord = async token => (await lees('/berichten', token)).body.berichten.filter(b => b.vanNaam === 'RTG').map(b => b.tekst);

test('1. het gezin hoort bij 13, 16 en 18 wat er verandert, elk een keer en zonder naam in de bel', async () => {
  const ouder = await post('/api/rtf/eigen-gezin/sessie', {}, gezin.ouder.token);
  gezin.token = ouder.body.token;
  const bord = await opBord(gezin.token);
  assert.equal(bord.filter(t => /^Noor is 18 geworden/.test(t)).length, 1, bord.join('\n'));
  assert.equal(bord.filter(t => /^Sam is 16 geworden/.test(t)).length, 1);
  assert.equal(bord.filter(t => /^Mila is 13 geworden/.test(t)).length, 1);
  const bel = (await post('/api/notifications', {}, gezin.ouder.token)).tekst;
  assert.match(bel, /Uw kind is 18 geworden/);
  assert.doesNotMatch(bel, /\bNoor\b|Mila/, 'geen naam in de bel');
});

test('2. vanaf 18 opent de ouder het profiel niet meer en ziet de kaart niet', async () => {
  const s = await post('/api/rtf/eigen-gezin/sessie', { profielId: noor.id }, gezin.ouder.token);
  assert.equal(s.status, 403, s.tekst); assert.equal(s.body.token, undefined);
  assert.equal((await post('/api/rtf/eigen-gezin/sessie', { profielId: gezin.Sam.id }, gezin.ouder.token)).status, 200, 'een kind van 16 wel');
  const pin = await post('/api/foundation/gezin/profiel/wijzig', { code: gezin.code, token: gezin.token, profielId: noor.id, pin: '4321' });
  assert.equal(pin.status, 403, 'geen pincode als omweg');
  assert.equal((await post('/api/foundation/gezin/profiel/verwijder', { code: gezin.code, token: gezin.token, profielId: noor.id })).status, 403);
  const kaart = await lees('/gezondheid', gezin.token);
  assert.equal(kaart.status, 200);
  assert.ok(!kaart.body.personen.some(p => p.pid === noor.id), 'de kaart is weg bij de ouder');
  assert.ok(kaart.body.personen.some(p => p.pid === gezin.Sam.id));
  assert.equal((await post('/api/foundation/gezin/gezondheid/medicijn', { code: gezin.code, token: gezin.token, voor: noor.id, naam: 'X' })).status, 403);
});

test('2b. een sessie die de ouder voor de verjaardag opende, opent op de dag zelf niets meer', async () => {
  // ZAKT OP: gezinstoken.js reden() zonder 'zelfstandig'
  assert.equal((await post('/api/rtf/welzijn/dagboek', { code: gezin.code, token: noorSessie })).status, 403, 'het dagboek');
  assert.equal((await lees('/gezondheid', noorSessie)).status, 403);
  assert.equal((await post('/api/foundation/gezin/sessie/roteer', { code: gezin.code, token: noorSessie })).status, 403);
  assert.equal((await post('/api/rtf/gezin/passkey', { code: gezin.code, token: noorSessie }, gezin.ouder.token)).status, 403, 'en er komt geen passkey aan');
  const mij = await lees('/mij', noorSessie);
  assert.deepEqual([mij.status, mij.body.eigenIngang, mij.body.profiel], [403, true, undefined], 'het toestel hoort alleen dat de overgang wacht');
  assert.equal((await lees('/mij', 'GZ.' + '0'.repeat(32))).body.eigenIngang, undefined, 'een vreemde hoort dat niet');
  const vreemd = await post('/api/foundation/gezin/profiel/wijzig', { code: gezin.code, token: 'onzin', profielId: noor.id, naam: 'X' });
  assert.doesNotMatch(vreemd.tekst, /18 of ouder/, 'en ook hier niet');
});

let link, jong;
test('3. de link opent niets voor de ouder, niets zonder paspoort en niets bij een andere geboortedatum', async () => {
  const u = await post('/api/rtf/eigen-ingang/uitnodig', { profielId: noor.id }, gezin.ouder.token);
  assert.equal(u.status, 200, u.tekst); link = u.body.uitnodiging;
  const ouder = await post('/api/rtf/eigen-ingang/bekijk', { uitnodiging: link }, gezin.ouder.token);
  assert.equal(ouder.status, 403, 'de ouder is een ander mens: ' + ouder.tekst); assert.equal(ouder.body.stukken, undefined);
  jong = await account(jarig(18));
  const zonder = await post('/api/rtf/eigen-ingang/bekijk', { uitnodiging: link }, jong.token);
  assert.equal(zonder.status, 403); assert.equal(zonder.body.hoe, 'paspoort');
  const kies = await post('/api/rtf/eigen-ingang/kies', { uitnodiging: link, akkoord: true }, jong.token);
  assert.equal(kies.status, 403, 'ook de keuze zelf vraagt het paspoort');
});

test('4. de jongvolwassene kiest wat meegaat; een dubbele klik doet niets dubbel', async () => {
  await keurLidGoed(base, jong.token, jong.codenaam);
  // ZAKT OP: toets() zonder uitDocument
  for (const pad of ['bekijk', 'kies'])
    assert.equal((await post('/api/rtf/eigen-ingang/' + pad, { uitnodiging: link, akkoord: true }, jong.token)).status, 403, 'een zelf getypte geboortedatum is geen bewijs: ' + pad);
  jong = await account(jarig(18));
  await keurLidGoed(base, jong.token, jong.codenaam, jarig(18));
  const toestel = await post('/api/rtf/eigen-ingang/bekijk', { code: gezin.code, token: noorSessie }, jong.token);
  assert.equal(toestel.status, 200, 'de sessie op het toestel wijst nog wel het profiel aan: ' + toestel.tekst);
  const b = await post('/api/rtf/eigen-ingang/bekijk', { uitnodiging: link }, jong.token);
  assert.equal(b.status, 200, b.tekst);
  assert.deepEqual(b.body.stukken.filter(x => x.aantal).map(x => x.id), ['dagboek', 'gezondheid']);
  assert.equal((await post('/api/rtf/eigen-ingang/kies', { uitnodiging: link }, jong.token)).status, 400, 'zonder akkoord niets');
  const dagboek = sessie => post('/api/rtf/welzijn/dagboek', { code: gezin.code, token: sessie });
  assert.equal(b.body.stukken.find(x => x.id === 'dagboek').aantal > 0, true, 'voor de keuze staat er iets in het dagboek');
  const [a, z] = await Promise.all([1, 2].map(() => post('/api/rtf/eigen-ingang/kies', { uitnodiging: link, wissen: ['dagboek'], akkoord: true }, jong.token)));
  assert.equal([a, z].filter(r => r.status === 200).length >= 1, true, a.tekst + z.tekst);
  const nog = await post('/api/rtf/eigen-ingang/bekijk', { uitnodiging: link }, jong.token);
  assert.equal(nog.status, 404, 'de link is op');
  assert.equal((await lees('/mij', noorSessie)).status, 403, 'elke oude sessie is dicht, ook op het toestel van thuis');
  const s = await post('/api/rtf/eigen-gezin/sessie', {}, jong.token);
  assert.equal(s.status, 200, s.tekst); assert.equal(s.body.profiel.id, noor.id);
  jong.gezin = s.body.token;
  const dag = await dagboek(jong.gezin);
  assert.equal(dag.body.stemmingen.length, 0, 'gewist');
  assert.equal((await lees('/gezondheid', jong.gezin)).body.personen.find(p => p.pid === noor.id).medicijnen.length, 1, 'behouden');
  const kind = await opBord(jong.gezin);
  assert.equal(kind.filter(t => /^Je bent 18/.test(t)).length, 1, 'wie zijn eigen ingang heeft, leest het bericht van de dag nog');
  assert.ok(!kind.some(t => /Sam|Mila/.test(t)));
  const bord = await opBord(gezin.token);
  assert.equal(bord.filter(t => /^Noor heeft een eigen ingang/.test(t)).length, 1, 'de ouder hoort het een keer');
  assert.equal((await post('/api/rtf/eigen-ingang/uitnodig', { profielId: noor.id }, gezin.ouder.token)).status, 409);
});

test('5. de ouder vertrekt: wat van de jongvolwassene is blijft; en andersom gaat alles van hem weg', async () => {
  const weg = await post('/api/privacy/delete', {}, gezin.ouder.token);
  assert.equal(weg.status, 200, weg.tekst.slice(0, 200));
  const mij = await lees('/mij', jong.gezin);
  assert.equal(mij.status, 200, 'Noor komt er nog in');
  assert.deepEqual(mij.body.profielen.map(p => p.id), [noor.id], 'en de anderen zijn weg');
  assert.equal((await lees('/gezondheid', jong.gezin)).body.personen[0].medicijnen.length, 1);
  const uit = await post('/api/privacy/export', {}, jong.token);
  assert.ok(uit.tekst.includes("eigenIngang"), "de eigen ingang staat in de uitvoer");
  assert.equal((await post('/api/privacy/delete', {}, jong.token)).status, 200);
  assert.equal((await lees('/mij', jong.gezin)).status, 404);
});
