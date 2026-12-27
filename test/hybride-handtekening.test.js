'use strict';
/* Twee handtekeningen, en BEIDE moeten kloppen (server/lib/hybride-handtekening.js).
   De toetsen gebruiken echte sleutels en echte handtekeningen. Wat een Node niet
   kan (22 tekent geen ML-DSA) wordt hier niet overgeslagen maar als weigering
   bewezen. test/fixtures/hybride-handtekening.json is door een ANDERE uitvoering
   gemaakt (Go), zodat dit niet alleen met zichzelf overeenstemt. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const h = require('../server/lib/hybride-handtekening');
const { ed25519, mldsa87, pem, KAN_TEKENEN, KAN_CONTROLEREN, isRuntimeWeigering } = require('./lib/hybride-sleutels');

const VAST = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/hybride-handtekening.json'), 'utf8'));
const PROFIEL = 'ed25519+ml-dsa-87', DOMEIN = 'RTG:PROEF:v2';
const sha = b => crypto.createHash('sha256').update(b).digest();
const der = k => k.export({ type:'spki', format:'der' });
const vastSet = () => h.sleutelset(VAST.profiel, [VAST.ed25519, VAST.mldsa87]);
const keur = (regel, extra = {}) => h.verifieer({ domein:VAST.domein, set:vastSet(), ...extra }, extra.inhoud || VAST.inhoud, regel);
const code = c => e => e.code === c;
/* Een Node die ML-DSA niet eens kan lezen: dan is de weigering het bewijs. */
const weigert = () => assert.throws(() => keur(VAST.handtekening), isRuntimeWeigering);
function omgekeerd(regel, helft, plek) {
  const stukken = regel.split('.'), bytes = Buffer.from(stukken[helft], 'base64');
  bytes[plek < 0 ? bytes.length + plek : plek] ^= 1;
  stukken[helft] = bytes.toString('base64');
  return stukken.join('.');
}

test('het vaste voorbeeld van een andere uitvoering klopt, met precies de afgesproken bytes', () => {
  if (!KAN_CONTROLEREN) return weigert();
  assert.equal(keur(VAST.handtekening), true);
  /* Hier los nageschreven: domein 00 profiel 00 sha(ed) sha(mldsa) inhoud. Elke
     helft staat over deze bytes en nergens anders over. */
  const ed = crypto.createPublicKey(VAST.ed25519), ml = crypto.createPublicKey(VAST.mldsa87);
  const bytes = Buffer.concat([Buffer.from('RTG:BUILD:v2\0ed25519+ml-dsa-87\0'), sha(der(ed)), sha(der(ml)), Buffer.from(VAST.inhoud)]);
  const [versie, a, b] = VAST.handtekening.split('.');
  assert.equal(versie, 'v2');
  assert.equal(Buffer.from(a, 'base64').length, 64);
  assert.equal(Buffer.from(b, 'base64').length, 4627);
  assert.equal(crypto.verify(null, bytes, ed, Buffer.from(a, 'base64')), true);
  assert.equal(crypto.verify(null, bytes, ml, Buffer.from(b, 'base64')), true);
});

test('EN en niet OF: met een van de twee helften stuk is de handtekening fout, ook als de andere klopt', () => {
  if (!KAN_CONTROLEREN) return weigert();
  for (const helft of [1, 2]) for (const plek of [0, 31, -1])
    assert.equal(keur(omgekeerd(VAST.handtekening, helft, plek)), false, 'helft ' + helft + ', byte ' + plek);
  const [versie, a, b] = VAST.handtekening.split('.');
  const leeg = n => Buffer.alloc(n).toString('base64');
  assert.equal(keur([versie, a, leeg(4627)].join('.')), false, 'alleen Ed25519 is te weinig');
  assert.equal(keur([versie, leeg(64), b].join('.')), false, 'alleen ML-DSA-87 is te weinig');
});

test('afgeknipt, verlengd, anders geschreven of klassiek: het is geen hybride handtekening', () => {
  if (!KAN_CONTROLEREN) return weigert();
  const [versie, a, b] = VAST.handtekening.split('.');
  const bytes = (tekst, f) => f(Buffer.from(tekst, 'base64')).toString('base64');
  const korter = t => bytes(t, x => x.subarray(0, -1)), langer = t => bytes(t, x => Buffer.concat([x, Buffer.alloc(1)]));
  /* Base64 van 64 bytes laat vier bits over: een ander teken op die plek leest als
     dezelfde bytes. Twee schrijfwijzen van een handtekening willen we niet. */
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const slordig = t => t.slice(0, 85) + abc[abc.indexOf(t[85]) + 1] + '==';
  assert.deepEqual(Buffer.from(slordig(a), 'base64'), Buffer.from(a, 'base64'), 'dit zijn echt dezelfde bytes');
  for (const [wat, regel] of Object.entries({
    'eerste helft korter':[versie, korter(a), b], 'eerste helft langer':[versie, langer(a), b],
    'tweede helft korter':[versie, a, korter(b)], 'tweede helft langer':[versie, a, langer(b)],
    'tweede helft leeg':[versie, a, ''], 'tweede helft weg':[versie, a], 'derde helft erbij':[versie, a, b, a], 'lege derde helft':[versie, a, b, ''],
    'helften verwisseld':[versie, b, a], 'andere versie':['v1', a, b], 'geen versie':[a, b], 'slordige base64':[versie, slordig(a), b],
  }).map(([k, v]) => [k, v.join('.')])) assert.equal(keur(regel), false, wat);
  for (const regel of [a, a + '\n', VAST.handtekening + '\n', ' ' + VAST.handtekening, '', null, undefined, 7, [VAST.handtekening], VAST.handtekening + 'A'.repeat(20000)])
    assert.equal(keur(regel), false, String(regel).slice(0, 20));
  assert.ok(VAST.handtekening.length + 2 <= h.MAX_REGEL_BYTES, 'wie een .sig leest, heeft met regeleinde genoeg aan de grens');
  assert.ok(h.MAX_REGEL_BYTES <= 8192, 'en de grens blijft klein');
});

test('domein, inhoud en elke publieke sleutel horen bij wat er getekend is', () => {
  if (!KAN_CONTROLEREN) return weigert();
  for (const domein of ['RTG:BUILD:v1', 'RTG:PROMOTION:v2', 'RTG:BUILD:v22']) assert.equal(keur(VAST.handtekening, { domein }), false, domein);
  assert.equal(keur(VAST.handtekening, { inhoud:VAST.inhoud + ' ' }), false);
  const vreemd = [ed25519().publicKey, mldsa87().publicKey];
  assert.equal(keur(VAST.handtekening, { set:h.sleutelset(PROFIEL, [vreemd[0], VAST.mldsa87]) }), false, 'andere Ed25519-sleutel');
  assert.equal(keur(VAST.handtekening, { set:h.sleutelset(PROFIEL, [VAST.ed25519, vreemd[1]]) }), false, 'andere ML-DSA-sleutel');
  for (const domein of ['', 'a\0b', 'met spatie', null]) assert.throws(() => keur(VAST.handtekening, { domein }), code('HYBRIDE_PROFIEL'), String(domein));
});

test('een publieke sleutel wordt herkend aan zijn exacte vorm, op elke Node', () => {
  const ed = Buffer.from(VAST.ed25519.split('\n')[1], 'base64');
  const ml = Buffer.from(VAST.mldsa87.split('\n').slice(1, -2).join(''), 'base64');
  const goed = h.sleutelset(PROFIEL, [ed, ml]);
  assert.deepEqual(goed.sleutels.map(s => [s.algoritme, s.der.length]), [['ed25519', 44], ['ml-dsa-87', 2614]]);
  assert.deepEqual(goed.sleutels.map(s => s.sha256), [ed, ml].map(b => sha(b).toString('hex')), 'de vingerafdruk is SHA-256 over de SPKI DER');
  assert.equal(h.sleutelset(PROFIEL, [VAST.ed25519, Buffer.from(VAST.mldsa87)]).sha256, goed.sha256, 'PEM en DER zijn dezelfde sleutel');
  const mldsa65 = Buffer.concat([Buffer.from('308207b2300b0609608648016503040312038207a100', 'hex'), crypto.randomBytes(1952)]);
  for (const [wat, paar] of Object.entries({
    'omgekeerde volgorde':[ml, ed], 'tweemaal Ed25519':[ed, ed], 'tweemaal ML-DSA':[ml, ml], 'ML-DSA-65':[ed, mldsa65],
    /* Even lang als een Ed25519-sleutel, en toch iets anders: sleuteluitwisseling. */
    'X25519':[crypto.generateKeyPairSync('x25519').publicKey, ml], 'ander algoritmenummer':[ed, Buffer.concat([ml.subarray(0, 16), Buffer.from([0x12]), ml.subarray(17)])],
    'een byte te kort':[ed, ml.subarray(0, -1)], 'een byte te lang':[ed, Buffer.concat([ml, Buffer.alloc(1)])],
    'alleen de eerste':[ed], 'drie sleutels':[ed, ml, ml], 'leeg':[ed, ''],
    'PEM met een privelabel':[ed, VAST.mldsa87.replaceAll('PUBLIC KEY', 'PRIVATE KEY')],
    'een private sleutel':[ed25519().privateKey, ml], 'twee PEM-blokken':[ed, VAST.mldsa87 + VAST.ed25519]
  })) assert.throws(() => h.sleutelset(PROFIEL, paar), code('HYBRIDE_SLEUTEL'), wat);
});

test('het profiel komt uit een vaste tabel, en elk profiel heeft een klassieke EN een nieuwe helft', () => {
  for (const naam of ['ed25519', 'ml-dsa-87', 'ED25519+ML-DSA-87', 'toString', '__proto__', '', null, undefined, ['ed25519+ml-dsa-87']])
    assert.throws(() => h.sleutelset(naam, [VAST.ed25519, VAST.mldsa87]), code('HYBRIDE_PROFIEL'), String(naam));
  assert.throws(() => h.verifieer({ domein:VAST.domein, set:{ ...vastSet(), profiel:'ed25519' } }, VAST.inhoud, VAST.handtekening), code('HYBRIDE_PROFIEL'));
  assert.throws(() => { h.PROFIELEN['ed25519'] = []; }, TypeError);
  for (const [naam, delen] of Object.entries(h.PROFIELEN)) {
    assert.ok(delen.length >= 2, naam + ' neemt genoegen met een enkele handtekening');
    assert.ok(delen.some(d => /^ed/.test(d.algoritme)) && delen.some(d => /^(ml|slh)-dsa/.test(d.algoritme)), naam);
    assert.equal(naam, delen.map(d => d.algoritme).join('+'));
    assert.throws(() => { delen[1].handtekeningBytes = 0; }, TypeError);
  }
});

/* Wat hieronder tekent, doet dat op een Node die het kan. Op Node 22 is het bewijs
   dat dezelfde aanroep met dezelfde geldige sleutels geweigerd wordt. */
const paar = () => { const e = ed25519(), m = mldsa87(); return { e, m, set:h.sleutelset(PROFIEL, [e.publicKey, m.publicKey]), prive:[e.privateKey, m.privateKey] }; };
const geheim = (...sleutels) => sleutels.map((k, i) => ({ naam:'GEHEIM_' + (i + 1), waarde:k && k.type ? pem(k) : k }));

test('tekenen vraagt beide private sleutels van precies dit stel', () => {
  if (!KAN_CONTROLEREN) return weigert();
  const p = paar(), q = paar();
  const teken = (prive, set = p.set) => h.teken({ domein:DOMEIN, set, prive }, 'stuk');
  if (!KAN_TEKENEN) {
    assert.throws(() => teken(p.prive), isRuntimeWeigering);
    assert.throws(() => h.privaten(p.set, geheim(...p.prive)), isRuntimeWeigering);
    return;
  }
  const regel = teken(p.prive);
  assert.equal(h.verifieer({ domein:DOMEIN, set:p.set }, 'stuk', regel), true);
  assert.equal(h.verifieer({ domein:DOMEIN, set:q.set }, 'stuk', regel), false);
  for (const [wat, prive] of Object.entries({ 'verwisseld':[p.prive[1], p.prive[0]], 'vreemde Ed25519':[q.prive[0], p.prive[1]],
    'vreemde ML-DSA':[p.prive[0], q.prive[1]], 'zonder tweede':[p.prive[0]], 'tweede leeg':[p.prive[0], undefined],
    'publieke helft':[p.prive[0], p.m.publicKey] })) assert.throws(() => teken(prive), code('HYBRIDE_SLEUTEL'), wat);
  /* Twee ECHTE handtekeningen over hetzelfde stuk, elk van een eigen stel. De
     helften los overzetten naar een gemengd stel mag niets opleveren. */
  const a = regel.split('.'), b = teken(q.prive, q.set).split('.');
  const gemengd = h.sleutelset(PROFIEL, [p.e.publicKey, q.m.publicKey]);
  assert.equal(h.verifieer({ domein:DOMEIN, set:gemengd }, 'stuk', [a[0], a[1], b[2]].join('.')), false);
});

test('private sleutels uit de omgeving: allebei aanwezig, van het juiste soort en bij het eigen anker', () => {
  if (!KAN_CONTROLEREN) return weigert();
  const p = paar(), q = paar(), [e, m] = p.prive.map(pem);
  const lees = (...w) => h.privaten(p.set, geheim(...w));
  /* Ontbreken gaat voor kunnen: ook Node 22 zegt dat er een geheim mist. */
  assert.throws(() => lees(e, ''), /^Error: GEHEIM_2 ontbreekt\.$/);
  assert.throws(() => lees('', m), /^Error: GEHEIM_1 ontbreekt\.$/);
  assert.throws(() => h.privaten(p.set, geheim(e)), code('HYBRIDE_SLEUTEL'));
  if (!KAN_TEKENEN) return assert.throws(() => lees(e, m), isRuntimeWeigering);
  const b64 = t => Buffer.from(t).toString('base64');
  const der8 = k => k.export({ type:'pkcs8', format:'der' }).toString('base64');
  for (const w of [[e, m], [b64(e), b64(m)], [der8(p.prive[0]), der8(p.prive[1])]])
    assert.deepEqual(lees(...w).map(k => k.type), ['private', 'private']);
  assert.throws(() => lees(m, e), /GEHEIM_1 is geen geldige private Ed25519-sleutel/);
  assert.throws(() => lees(e, e), /GEHEIM_2 is geen geldige private ML-DSA-87-sleutel/);
  assert.throws(() => lees(e, pem(crypto.generateKeyPairSync('ml-dsa-65').privateKey)), /GEHEIM_2 is geen geldige private ML-DSA-87-sleutel/);
  assert.throws(() => lees(e, pem(p.m.publicKey)), /GEHEIM_2 is geen geldige private/);
  assert.throws(() => lees(e, pem(q.prive[1])), /GEHEIM_2 hoort niet bij het vaste vertrouwensanker/);
  assert.throws(() => lees(pem(q.prive[0]), m), /GEHEIM_1 hoort niet bij het vaste vertrouwensanker/);
  assert.throws(() => lees(e, 'geheim-dat-geen-sleutel-is'), x => !x.message.includes('geheim-dat') && /GEHEIM_2/.test(x.message));
});

/* EEN REGEL ERBIJ IS EEN STELSEL ERBIJ. De proef voegt die regel echt toe aan de
   bron en laadt het resultaat; er bestaat geen achterdeur om dat in het echt te doen. */
function metExtraProfiel(t, regel) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-hybride-'));
  t.after(() => fs.rmSync(map, { recursive:true, force:true }));
  const bron = fs.readFileSync(path.join(__dirname, '../server/lib/hybride-handtekening.js'), 'utf8');
  const naald = 'const PROFIELEN = Object.freeze({\n';
  assert.equal(bron.split(naald).length, 2);
  fs.writeFileSync(path.join(map, 'met.js'), bron.replace(naald, naald + regel + ',\n'));
  return require(path.join(map, 'met.js'));
}

test('een nieuw stelsel is een regel in de tabel', t => {
  if (!KAN_CONTROLEREN) return weigert();
  const m = metExtraProfiel(t, "  'ed25519+ml-dsa-65': Object.freeze([STELSELS.ed25519, Object.freeze({ algoritme:'ml-dsa-65', naam:'ML-DSA-65', tekentVanaf:'24.7', begin:'308207b2300b0609608648016503040312038207a100', spkiBytes:1974, handtekeningBytes:3309 })])");
  assert.equal(m.verifieer({ domein:VAST.domein, set:m.sleutelset(PROFIEL, [VAST.ed25519, VAST.mldsa87]) }, VAST.inhoud, VAST.handtekening), true, 'het oude profiel blijft werken');
  if (!KAN_TEKENEN) return;
  const e = ed25519(), n = crypto.generateKeyPairSync('ml-dsa-65');
  const set = m.sleutelset('ed25519+ml-dsa-65', [e.publicKey, n.publicKey]);
  const regel = m.teken({ domein:DOMEIN, set, prive:[e.privateKey, n.privateKey] }, 'stuk');
  assert.equal(m.verifieer({ domein:DOMEIN, set }, 'stuk', regel), true);
  assert.equal(m.verifieer({ domein:DOMEIN, set }, 'stuk', omgekeerd(regel, 2, 0)), false);
});

test('een stelsel dat deze Node niet kent, geeft een fout en nooit "false" of "goed"', t => {
  /* Een algoritmenummer dat OpenSSL niet heeft: precies wat een oudere Node met
     ML-DSA meemaakt, maar dan op elke Node na te spelen. */
  const begin = '3030300b0609608648016503040363032100';
  const m = metExtraProfiel(t, "  'ed25519+onbekend': Object.freeze([STELSELS.ed25519, Object.freeze({ algoritme:'onbekend', naam:'Onbekend', tekentVanaf:'24.7', begin:'" + begin + "', spkiBytes:50, handtekeningBytes:64 })])");
  const e = ed25519(), set = m.sleutelset('ed25519+onbekend', [e.publicKey, Buffer.concat([Buffer.from(begin, 'hex'), crypto.randomBytes(32)])]);
  const helft = Buffer.alloc(64).toString('base64');
  assert.throws(() => m.verifieer({ domein:DOMEIN, set }, 'stuk', ['v2', helft, helft].join('.')), x => isRuntimeWeigering(x) && m.isRuntimeFout(x) && /niet met Onbekend controleren/.test(x.message));
  assert.equal(m.verifieer({ domein:DOMEIN, set }, 'stuk', ['v2', helft, Buffer.alloc(63).toString('base64')].join('.')), false, 'een verkeerde vorm is op elke Node gewoon fout');
  assert.throws(() => m.privaten(set, geheim(e.privateKey, 'x')), x => isRuntimeWeigering(x) && /niet met Onbekend tekenen/.test(x.message));
  assert.equal(m.isRuntimeFout(new Error('iets anders')), false);
});
