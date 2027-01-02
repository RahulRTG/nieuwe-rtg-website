/* DE LEESRING VAN DE OPSLAGSLEUTEL (server/kluis.js: RTG_ENC_RING, zegelstand).

   Tot nu toe was RTG_ENC_KEY niet te vervangen: met een andere sleutel ging geen
   enkele opgeslagen waarde meer open en stopte elke opslag bij de start. De ring
   draagt de oude sleutels, alleen om te lezen.

   Wat hier niet mag sneuvelen:
   1. de drie opgeslagen vormen blijven byte voor byte zoals ze waren: een blob van
      de vorige versie gaat open, en een nieuwe blob is te openen met kale
      AES-256-GCM volgens de beschreven indeling;
   2. met de ring gaat alles van de oude sleutel open en ligt alles wat nieuw is
      onder de huidige; de ring kost op de gewone weg geen extra poging;
   3. past er geen sleutel, dan zegt de fout wat er waarschijnlijk ontbreekt en
      nooit welke sleutel er geprobeerd is;
   4. een ring die niet klopt, stopt het proces bij het laden;
   5. zegelstand telt wat er echt opengaat en raadt niet naar de markering;
   6. in Techniek is te zien dat er nog oude sleutels meegaan.

   MUTATIES die zijn gedraaid (LAT.md regel 2), met de toets die erop zakte:
   - de ring niet proberen bij het openen          -> 2, 2a, 2b en 5
   - de ring voor de huidige sleutel proberen      -> 2b
   - zegelen met een sleutel uit de ring           -> 2, 2b en 5
   - een lege plek in de ring overslaan            -> 4
   - een ring zonder RTG_ENC_KEY stil negeren      -> 4
   - zegelstand alleen op de markering laten gaan  -> 5

   Draai: node --test test/kluis-ring.test.js */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const KLUIS = require.resolve('../server/kluis');
const OUD = 'a1'.repeat(32), OUDER = 'een wachtzin van lang geleden', NIEUW = crypto.randomBytes(32).toString('hex');

/* kluis.js leest zijn sleutels bij het laden; daarom per stand een vers exemplaar. */
function laadKluis(sleutel, ring) {
  const oud = { k: process.env.RTG_ENC_KEY, r: process.env.RTG_ENC_RING };
  const zet = (naam, w) => { if (w === undefined) delete process.env[naam]; else process.env[naam] = w; };
  delete require.cache[KLUIS];
  zet('RTG_ENC_KEY', sleutel); zet('RTG_ENC_RING', ring);
  try { return require(KLUIS); } finally {
    delete require.cache[KLUIS];
    zet('RTG_ENC_KEY', oud.k); zet('RTG_ENC_RING', oud.r);
  }
}

test('1. de opgeslagen vormen zijn niet veranderd', () => {
  const k = laadKluis(OUD);
  // gemaakt met server/kluis.js van voor de ring, met de proefsleutel hierboven
  assert.equal(k.ontsleutel('RTGENC1:dBVrrOmu9rhiUQvICbl/ow05y2to+mFUwSE9JX5FSRl3yZ5ujRz0IMnMEA=='), '{"tekst":"oud"}');
  assert.equal(String(k.ontsleutelBuf(Buffer.from('525447454e433113540277e5157d2ac68dc1e56cf3902ead6079069ae542dc6d77a106f0500622efb9656b21af', 'hex'))), 'ongebonden');
  assert.equal(String(k.ontsleutelBestand(Buffer.from('525447454e4332773f2a855989c1ba51e6e6b01e860beaab13aff60d600ca090bada61d59d016e4630a55f', 'hex'), '7-1700.jpg')), 'gebonden');

  // en andersom: wat nu wordt gezegeld, gaat open met alleen de beschreven indeling
  const kaal = (buf, p, aad) => {
    const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(OUD, 'hex'), buf.subarray(p, p + 12));
    if (aad) d.setAAD(Buffer.from(aad));
    d.setAuthTag(buf.subarray(p + 12, p + 28));
    return Buffer.concat([d.update(buf.subarray(p + 28)), d.final()]).toString();
  };
  const tekst = k.versleutel('nieuw');
  assert.ok(tekst.startsWith('RTGENC1:'));
  assert.equal(kaal(Buffer.from(tekst.slice(8), 'base64'), 0), 'nieuw');
  const buf = k.versleutelBuf(Buffer.from('nieuw')), bestand = k.versleutelBestand(Buffer.from('nieuw'), 'a.jpg');
  assert.equal(String(buf.subarray(0, 7)), 'RTGENC1');
  assert.equal(kaal(buf, 7), 'nieuw');
  assert.equal(String(bestand.subarray(0, 7)), 'RTGENC2');
  assert.equal(kaal(bestand, 7, 'rtg-bestand-v2|a.jpg'), 'nieuw');
});

test('1a. tekstblokken en grote Unicode-collecties blijven leesbaar met de bestaande indeling', () => {
  const k = laadKluis(OUD);
  for (const tekst of ['', 'a'.repeat(15), 'b'.repeat(16), 'c'.repeat(17),
    'café 漢字 😀'.repeat(1024), 'grote collectie é😀'.repeat(65536)]) {
    const waarde = k.versleutel(tekst);
    assert.ok(waarde.startsWith('RTGENC1:'));
    const bytes = Buffer.from(waarde.slice(8), 'base64');
    assert.equal(bytes.length, 28 + Buffer.byteLength(tekst), 'IV, tag en volledige UTF-8-inhoud');
    const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(OUD, 'hex'), bytes.subarray(0, 12));
    d.setAuthTag(bytes.subarray(12, 28));
    assert.equal(Buffer.concat([d.update(bytes.subarray(28)), d.final()]).toString('utf8'), tekst);
    assert.equal(k.ontsleutel(waarde), tekst);
  }
});

test('2. met de ring gaat het oude open en ligt het nieuwe onder de huidige sleutel', () => {
  const oud = laadKluis(OUD), ouder = laadKluis(OUDER);
  const nu = laadKluis(NIEUW, OUD + ', ' + OUDER);
  const doc = Buffer.from('paspoort-scan');
  for (const [k, wie] of [[oud, 'de vorige sleutel'], [ouder, 'een wachtzin van daarvoor']]) {
    assert.equal(nu.ontsleutel(k.versleutel('tekst')), 'tekst', wie);
    assert.deepEqual(nu.ontsleutelBuf(k.versleutelBuf(doc)), doc, wie);
    assert.deepEqual(nu.ontsleutelBestand(k.versleutelBestand(doc, 'x.jpg'), 'x.jpg'), doc, wie);
  }
  // wat nieuw is, opent zonder ring -- en met de oude sleutel niet meer
  const zonderRing = laadKluis(NIEUW);
  assert.equal(zonderRing.ontsleutel(nu.versleutel('nieuw')), 'nieuw');
  assert.deepEqual(zonderRing.ontsleutelBestand(nu.versleutelBestand(doc, 'y'), 'y'), doc);
  assert.deepEqual(zonderRing.ontsleutelBuf(nu.versleutelBuf(doc)), doc);
  assert.throws(() => oud.ontsleutel(nu.versleutel('nieuw')));
  // de binding aan de bestandsnaam geldt ook onder een oude sleutel
  assert.throws(() => nu.ontsleutelBestand(oud.versleutelBestand(doc, 'x.jpg'), 'z.jpg'));
  assert.equal(nu.OUDE_SLEUTELS, 2);
  assert.equal(laadKluis(NIEUW, [OUD, NIEUW, OUD].join(',')).OUDE_SLEUTELS, 1, 'dezelfde sleutel telt een keer');
  assert.equal(laadKluis(NIEUW, '').OUDE_SLEUTELS, 0);
});

test('2a. een oude wachtzin met een komma erin past in de ring als zijn 64 hextekens', () => {
  const metKomma = 'eerste deel, tweede deel', doc = laadKluis(metKomma).versleutel('tekst');
  const hex = crypto.createHash('sha256').update(metKomma).digest('hex');
  assert.equal(laadKluis(NIEUW, hex).ontsleutel(doc), 'tekst');
  // letterlijk overgenomen zijn het twee andere sleutels: dat faalt, en het aantal in de melding verraadt het
  assert.throws(() => laadKluis(NIEUW, metKomma).ontsleutel(doc), /RTG_ENC_KEY en 2 uit RTG_ENC_RING geprobeerd/);
});

test('2b. op de gewone weg kost de ring geen extra poging', () => {
  const nu = laadKluis(NIEUW, [OUD, OUDER, 'nog een andere oude sleutel'].join(','));
  const huidig = nu.versleutel('x'), oud = laadKluis(OUD).versleutel('x');
  const echt = crypto.createDecipheriv;
  let keren = 0;
  crypto.createDecipheriv = (...a) => { keren++; return echt(...a); };
  try {
    nu.ontsleutel(huidig); assert.equal(keren, 1, 'de huidige sleutel is de eerste en de enige poging');
    keren = 0; nu.ontsleutel(oud); assert.equal(keren, 2, 'dan pas de ring, op volgorde');
  } finally { crypto.createDecipheriv = echt; }
});

test('3. past er geen sleutel, dan noemt de fout de oorzaak en geen geheim', () => {
  const oud = laadKluis(OUD), doc = Buffer.from('scan');
  for (const nu of [laadKluis(NIEUW), laadKluis(NIEUW, OUDER)]) {
    for (const open of [() => nu.ontsleutel(oud.versleutel('tekst')), () => nu.ontsleutelBuf(oud.versleutelBuf(doc)),
      () => nu.ontsleutelBestand(oud.versleutelBestand(doc, 'a'), 'a')]) {
      assert.throws(open, e => {
        assert.match(e.message, /ontbrekende oude sleutel in RTG_ENC_RING/);
        assert.equal(e.code, nu.SLEUTELFOUT);
        for (const geheim of [NIEUW, OUD, OUDER]) assert.ok(!e.message.includes(geheim), 'de fout draagt een sleutel');
        return true;
      });
    }
  }
  // zonder sleutel blijft het de bestaande melding, nu met dezelfde code
  assert.throws(() => laadKluis(undefined).ontsleutel(oud.versleutel('tekst')), { code: oud.SLEUTELFOUT, message: /RTG_ENC_KEY ontbreekt/ });
});

test('4. een ring die niet klopt, stopt het proces bij het laden', () => {
  const laad = env => spawnSync(process.execPath, ['-e', 'require(process.argv[1]);console.log("GELADEN")', KLUIS], {
    encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
  const heel = laad({ RTG_ENC_KEY: NIEUW, RTG_ENC_RING: OUD + ',' + OUDER });
  assert.equal(heel.status, 0, heel.stderr); assert.match(heel.stdout, /GELADEN/);
  for (const [ring, plek] of [[OUD + ',', 'plek 2'], [',' + OUD, 'plek 1'], [OUD + ', ,' + OUDER, 'plek 2'], [',', 'plek 1']]) {
    const r = laad({ RTG_ENC_KEY: NIEUW, RTG_ENC_RING: ring });
    assert.notEqual(r.status, 0, 'een lege plek werd overgeslagen: ' + JSON.stringify(ring));
    assert.doesNotMatch(r.stdout, /GELADEN/);
    assert.ok(r.stderr.includes('RTG_ENC_RING: ' + plek + ' is leeg'), r.stderr);
    assert.ok(!r.stderr.includes(OUD) && !r.stderr.includes(NIEUW), 'de fout draagt een sleutel');
  }
  const zonderSleutel = laad({ RTG_ENC_RING: OUD });
  assert.notEqual(zonderSleutel.status, 0, 'een ring zonder RTG_ENC_KEY zou onversleuteld gaan schrijven');
  assert.match(zonderSleutel.stderr, /RTG_ENC_RING is gezet en RTG_ENC_KEY niet/);
  // een lege variabele (een niet ingevulde regel in het env-bestand) is geen ring
  assert.equal(laad({ RTG_ENC_KEY: NIEUW, RTG_ENC_RING: '' }).status, 0);
  assert.equal(laad({ RTG_ENC_RING: '' }).status, 0);
});

test('5. zegelstand telt wat er echt opengaat', () => {
  const oud = laadKluis(OUD), vreemd = laadKluis(OUDER), nu = laadKluis(NIEUW, OUD), doc = Buffer.from('scan');
  const vormen = k => [[k.versleutel('t')], [k.versleutelBuf(doc)], [k.versleutelBestand(doc, 'a.jpg'), 'a.jpg']];
  for (const v of vormen(nu)) assert.equal(nu.zegelstand(...v), 'huidig');
  for (const v of vormen(oud)) assert.equal(nu.zegelstand(...v), 'oud');
  for (const v of vormen(vreemd)) assert.equal(nu.zegelstand(...v), 'onleesbaar');
  for (const v of [['{"a":1}'], [doc], [null], [Buffer.alloc(0)], ['RTGENC1']]) assert.equal(nu.zegelstand(...v), 'onversleuteld');

  // alleen de markering is niet genoeg: beschadigd, afgekapt of verplaatst is onleesbaar
  const stuk = Buffer.from(nu.versleutelBuf(doc)); stuk[stuk.length - 1] ^= 1;
  assert.equal(nu.zegelstand(stuk), 'onleesbaar');
  assert.equal(nu.zegelstand('RTGENC1:'), 'onleesbaar');
  assert.equal(nu.zegelstand(Buffer.from('RTGENC1')), 'onleesbaar');
  assert.equal(nu.zegelstand(nu.versleutelBestand(doc, 'a.jpg'), 'b.jpg'), 'onleesbaar');
  assert.throws(() => nu.zegelstand(nu.versleutelBestand(doc, 'a.jpg')), /vraagt de bestandsnaam/);
  assert.equal(laadKluis(undefined).zegelstand(oud.versleutel('t')), 'onleesbaar', 'zonder sleutel gaat er niets open');
});

test('6. de controle in Techniek noemt het aantal oude sleutels, en geen sleutel', () => {
  const enc01 = ring => {
    const r = spawnSync(process.execPath, ['-e', "console.log(JSON.stringify(require(process.argv[1]).CHECKS_BASIS.find(c=>c.code==='ENC-01').run({})))",
      require.resolve('../server/techniek-basis')], { encoding: 'utf8', env: { PATH: process.env.PATH, RTG_ENC_KEY: NIEUW, RTG_ENC_RING: ring } });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const met = enc01(OUD + ',' + OUDER);
  assert.equal(met.status, 'ok'); assert.match(met.detail, /RTG_ENC_RING, alleen om te lezen: 2\. .*npm run opslagsleutel/);
  assert.ok(![NIEUW, OUD, OUDER].some(k => met.detail.includes(k)));
  assert.doesNotMatch(enc01('').detail, /RTG_ENC_RING/);
});
