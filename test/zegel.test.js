/* RTG Zegel (server/lib/zegel.js): bewijs zonder tonen, offline verifieerbaar.
   Getoetst: selectieve onthulling (ruwe persoonsgegevens komen er nooit in),
   offline verificatie met alleen de publieke sleutel, afwijzing van geknoei en
   van een verlopen zegel, onkoppelbare paarsgewijze pseudoniemen, en dat iets
   anders dat met dezelfde sleutel is getekend geen Zegel is.
   Draai los: node --test test/zegel.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { maakZegel, controleer, canoniekBericht } = require('../server/lib/zegel');
const balie = require('../public/shared/zegelcheck');

function verseMap() { return fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-zegel-')); }

test('1. selectieve onthulling: alleen toegestane claims, ruwe gegevens eruit', () => {
  const z = maakZegel({ dataDir: verseMap() });
  const token = z.zegel({ codenaam: 'FALCON', partner: 'KIKUNOI', geldigMin: 5,
    claims: { leeftijd18: true, pas: 'business', naam: 'Jan de Vries', geboortedatum: '1990-01-01' } });
  const r = z.controleer(token);
  assert.equal(r.geldig, true);
  assert.equal(r.claims.leeftijd18, true);
  assert.equal(r.claims.pas, 'business');
  assert.equal(r.claims.naam, undefined, 'naam is NIET in het zegel beland');
  assert.equal(r.claims.geboortedatum, undefined, 'geboortedatum is NIET in het zegel beland');
  // het token bevat de ruwe gegevens ook letterlijk niet. De tijdvelden (iat/exp)
  // eerst eruit: een epoch-seconde kan toevallig "1990" bevatten (zo een keer
  // geflaked in de suite) en die velden zijn geen persoonsgegevens.
  const kaal = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString());
  delete kaal.iat; delete kaal.exp;
  assert.doesNotMatch(JSON.stringify(kaal), /Jan|1990/);
});

test('2. offline verifieerbaar met ALLEEN de publieke sleutel', () => {
  const z = maakZegel({ dataDir: verseMap() });
  const pub = z.publiekeSleutel();
  const token = z.zegel({ codenaam: 'FALCON', partner: 'KIKUNOI', claims: { leeftijd18: true } });
  // een partner-app die alleen de publieke sleutel kent (geen server) verifieert:
  const r = controleer(token, pub);
  assert.equal(r.geldig, true);
  assert.equal(r.claims.leeftijd18, true);
  assert.match(r.sub, /^pw_/, 'het onderwerp is een pseudoniem, geen naam/codenaam');
});

test('3. geknoei wordt geweigerd', () => {
  const z = maakZegel({ dataDir: verseMap() });
  const pub = z.publiekeSleutel();
  const token = z.zegel({ codenaam: 'FALCON', partner: 'KIKUNOI', claims: { pas: 'lifestyle' } });
  const [p, s] = token.split('.');
  // knoei met de payload (maak er stiekem business van)
  const data = JSON.parse(Buffer.from(p, 'base64url').toString());
  data.claims.pas = 'business';
  const vals = Buffer.from(JSON.stringify(data)).toString('base64url') + '.' + s;
  assert.equal(controleer(vals, pub).geldig, false, 'gewijzigde payload faalt op de handtekening');
  // een zegel van een ANDERE uitgever faalt ook
  const ander = maakZegel({ dataDir: verseMap() });
  assert.equal(controleer(token, ander.publiekeSleutel()).geldig, false, 'verkeerde uitgever faalt');
});

test('4. een verlopen zegel is ongeldig', () => {
  const z = maakZegel({ dataDir: verseMap() });
  const token = z.zegel({ codenaam: 'FALCON', partner: 'KIKUNOI', claims: { lid: true }, geldigMin: 5 });
  const overTienMin = Math.floor(Date.now() / 1000) + 10 * 60;
  const r = z.controleer(token, overTienMin);
  assert.equal(r.geldig, false);
  assert.equal(r.reden, 'verlopen');
});

test('5. onkoppelbaar: pseudoniem verschilt per partner, stabiel per partner', () => {
  const z = maakZegel({ dataDir: verseMap() });
  const bijKiku1 = z.pseudoniem('FALCON', 'KIKUNOI');
  const bijKiku2 = z.pseudoniem('FALCON', 'KIKUNOI');
  const bijSakura = z.pseudoniem('FALCON', 'SAKURA');
  assert.equal(bijKiku1, bijKiku2, 'zelfde lid + zelfde partner = herkenbaar');
  assert.notEqual(bijKiku1, bijSakura, 'zelfde lid, andere partner = onkoppelbaar');
  // en dat werkt door in het zegel-onderwerp
  const tKiku = z.controleer(z.zegel({ codenaam: 'FALCON', partner: 'KIKUNOI', claims: { lid: true } }));
  const tSak = z.controleer(z.zegel({ codenaam: 'FALCON', partner: 'SAKURA', claims: { lid: true } }));
  assert.notEqual(tKiku.sub, tSak.sub, 'twee venues kunnen het lid niet matchen');
});

test('6. sleutels blijven stabiel tussen herstarts (uit de datamap geladen)', () => {
  const map = verseMap();
  const a = maakZegel({ dataDir: map });
  const pub1 = a.publiekeSleutel();
  const token = a.zegel({ codenaam: 'FALCON', partner: 'KIKUNOI', claims: { lid: true } });
  const b = maakZegel({ dataDir: map }); // "herstart": zelfde map
  assert.equal(b.publiekeSleutel(), pub1, 'zelfde publieke sleutel na herstart');
  assert.equal(b.controleer(token).geldig, true, 'een eerder zegel blijft geldig na herstart');
});

/* De twee controles naast elkaar: de server (node:crypto) en de balie
   (WebCrypto in de browser). Ze moeten over elk token hetzelfde zeggen. */
async function beide(token, pub, nu) {
  const a = controleer(token, pub, nu), b = await balie.verifieer(token, pub, nu);
  assert.deepEqual([a.geldig, a.reden], [b.geldig, b.reden], 'balie en server zeggen hetzelfde over ' + Buffer.from(token.split('.')[0], 'base64url'));
  return a;
}

test('7. een servicebewijs is met dezelfde sleutel getekend en is toch geen Zegel', async () => {
  const z = maakZegel({ dataDir: verseMap() }), pub = z.publiekeSleutel();
  const { signature, ...verklaring } = z.tekenBericht('rtg.service.workos', { receiptId: 'r1' });
  const bytes = Buffer.from(canoniekBericht(verklaring));
  assert.equal(crypto.verify(null, bytes, crypto.createPublicKey({ key: Buffer.from(pub, 'base64url'), format: 'der', type: 'spki' }),
    Buffer.from(signature, 'base64url')), true, 'opzet: de handtekening klopt, onder de zegelsleutel');
  const token = bytes.toString('base64url') + '.' + signature;
  assert.deepEqual(await beide(token, pub), { geldig: false, reden: 'vorm' });
  assert.deepEqual(await beide(token, pub, 4102444800), { geldig: false, reden: 'vorm' }, 'ook in 2100 niet');
});

test('8. elk veld telt: geldig getekend, maar niet de vorm van een Zegel', async () => {
  const map = verseMap(), z = maakZegel({ dataDir: map }), pub = z.publiekeSleutel();
  const priv = crypto.createPrivateKey(fs.readFileSync(path.join(map, 'zegel.key')));
  const teken = (inhoud) => { const b = Buffer.from(JSON.stringify(inhoud)); return b.toString('base64url') + '.' + crypto.sign(null, b, priv).toString('base64url'); };
  const nu = Math.floor(Date.now() / 1000), dag = 86400;
  const goed = { v: 1, sub: z.pseudoniem('FALCON', 'KIKUNOI'), aud: 'KIKUNOI', claims: { lid: true }, iat: nu, exp: nu + 300 };
  assert.equal((await beide(teken(goed), pub)).geldig, true, 'opzet: ongewijzigd is hij geldig');
  assert.equal((await beide(teken({ ...goed, exp: nu + dag }), pub)).geldig, true, 'een dag mag');

  const fout = { 'andere versie': { v: 2 }, 'versie als tekst': { v: '1' }, 'geen versie': { v: undefined },
    'geen onderwerp': { sub: undefined }, 'een codenaam als onderwerp': { sub: 'FALCON' }, 'onderwerp is geen tekst': { sub: ['pw_0123456789abcdef'] },
    'geen feiten': { claims: undefined }, 'feiten als tekst': { claims: 'leeftijd18' },
    'geen begin': { iat: undefined }, 'begin als tekst': { iat: String(nu) },
    'geen einde': { exp: undefined }, 'einde nul': { exp: 0 }, 'einde als tekst': { exp: String(nu + 300) }, 'einde leeg': { exp: null },
    'einde voor het begin': { iat: nu + 600 }, 'langer dan een dag': { exp: nu + dag + 1 }, 'tien jaar': { exp: nu + 3650 * dag } };
  for (const [wat, anders] of Object.entries(fout))
    assert.deepEqual(await beide(teken({ ...goed, ...anders }), pub), { geldig: false, reden: 'vorm' }, wat);
  for (const kaal of [null, 1, 'pw_', [], {}]) assert.deepEqual(await beide(teken(kaal), pub), { geldig: false, reden: 'vorm' }, JSON.stringify(kaal));
});

test('9. alles wat het huis zelf uitgeeft past in die vorm, ook aan de randen van de duur', async () => {
  const z = maakZegel({ dataDir: verseMap() }), pub = z.publiekeSleutel();
  // 1.001 minuut geeft een einde met cijfers achter de komma; ook dat gaf de route altijd al uit
  for (const geldigMin of [undefined, 0.2, 1, 1.001, 5.3, 60, 1440, 99999, '7', NaN])
    for (const partner of ['KIKUNOI', null])
      assert.equal((await beide(z.zegel({ codenaam: 'FALCON', partner, claims: {}, geldigMin }), pub)).geldig, true, geldigMin + ' / ' + partner);
});
