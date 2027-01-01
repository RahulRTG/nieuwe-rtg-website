/* WIE HIER TLS SPREEKT, EN OF DAT ONDER HET BELEID GEBEURT.

   De toetsen hiernaast bellen echt en bewijzen de plekken die zij kennen. Deze
   kijkt of er geen plek NAAST staat. Een nieuwe https.request op de standaard van
   Node werkt namelijk gewoon, en valt dan pas bij een audit op.

   Hij leest de boom van de broncode en geen zoekpatroon: een deel van de bellers
   roept https aan via een variabele, en daar zoekt een patroon langs.

   WAT HIJ NIET ZIET: een ander programma dat wij starten. scripts/takken.js belt
   GitHub met curl, en psql en pg_dump bellen zelf; die kiezen hun eigen TLS. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('../scripts/ast/parser');
const { loop } = require('../scripts/ast/walk');
const { EXTERN, INTERN } = require('./lib/tls-bellers');

const ROOT = path.join(__dirname, '..');

/* De ingebouwde fetch en het kale http kennen het beleid niet. Ze blijven waar er
   geen TLS te spreken valt, en nergens anders. */
const ZONDER_TLS = {
  'server/lib/haal.js': 'geeft een http-adres door aan fetch; https belt hij zelf, met een profiel',
  'server/kern/stuur.js': 'de eigen server op 127.0.0.1',
  'server/trio-proxy.js': 'een van de drie servers op 127.0.0.1',
  'server/trio-wacht.js': 'een van de drie servers op 127.0.0.1',
  'server/poort.js': 'de gateway voor de losse onderdelen; http.request weigert een https-adres zelf',
  'scripts/demo-marketing.js': 'weigert elk adres buiten deze machine',
  'scripts/rand.js': 'vraagt of poort 80 naar https doorstuurt; de rest belt via haal.js'
};

/* Gereedschap dat een andere machine belt zonder dat het aan de tekst te zien is:
   het adres komt uit een instelling of van de opdrachtregel, zonder standaard. */
const ADRES_VAN_BUITEN = ['scripts/turnproef.js', 'scripts/extern-bewijs-stripe-connect.js'];

/* Waar de echte handdruk staat van wie niet in ./lib/tls-bellers.js past: de
   deuren, en wie zijn eigen opstelling nodig heeft. */
const ELDERS = {
  'server/kern/stuur/edge-planmotor.js': 'edge-transport', 'server/lib/eap-witness-client.js': 'edge-transport',
  'server/lib/tls.js': 'tls-deuren', 'server/lib/http2.js': 'tls-deuren', 'server/trio.js': 'tls-deuren',
  'server/imap-server.js': 'tls-deuren', 'server/smtp-in-server.js': 'tls-deuren',
  'server/lib/tls-beleid.js': 'tls-beleid', 'server/config/tls.js': 'productie-failclosed',
  'server/nood.js': 'nood', 'server/pgwire/tls-verbinding.js': 'postgres-tlsbeleid',
  'server/kern/zaakdoos/beheer.js': 'tls-eigen-lijn', 'server/kern/zaakdoos/netwerk.js': 'tls-eigen-lijn'
};

const TLS_MODULE = /^(node:)?(tls|https|http2)$/;
const BELEID = /\/(tls-beleid|tls)$/;                       // ./tls is de voordeur, die het beleid al draagt
const HAAL = /\/lib\/haal$/;
const LOKAAL = /^http:\/\/(localhost|127\.0\.0\.1)/;

const tekst = n => !n ? '' : n.type === 'TemplateElement' ? String(n.cooked) : n.type === 'Literal' && n.kind === 'string' ? n.raw.slice(1, -1) : '';

/* Wat een bestand laadt en hoe het belt. `buiten`: het noemt zelf een https-adres,
   of het neemt een adres aan met deze machine als standaard (`... || 'http://localhost'`). */
const RAAKT = /\bfetch\b|['"](node:)?(tls|https?|http2)['"]|\/haal['"]/;      // de rest hoeft niet ontleed
function lees(bestand, bron) {
  const uit = { modules: [], fetch: false, http: false, buiten: false };
  if (RAAKT.test(bron)) loop(parse(bron), (n, pad) => {
    const ouder = pad[pad.length - 1] || {}, t = tekst(n);
    if (n.type === 'CallExpression' && n.callee.name === 'require') {
      const m = tekst(n.arguments[0]);
      uit.modules.push(m.startsWith('.') ? path.posix.join(path.posix.dirname(bestand), m) : m);
    }
    if (n.type === 'Identifier' && n.name === 'fetch' && ouder.property !== n && (ouder.key !== n || ouder.shorthand)) uit.fetch = true;
    if (n.type === 'MemberExpression' && !n.computed) {
      if (/^global(This)?$/.test(n.object.name) && n.property.name === 'fetch') uit.fetch = true;
      if (n.object.name === 'http' && /^(request|get)$/.test(n.property.name)) uit.http = true;
    }
    if (t.startsWith('https://') || (n.type === 'LogicalExpression' && LOKAAL.test(tekst(n.right)))) uit.buiten = true;
  });
  return uit;
}

/* Wat er mis is met een bestand; leeg is goed. Los van de lijst met uitzonderingen,
   zodat de toets ook kan zien of een uitzondering nog nodig is. */
function keur(bestand, bron) {
  const l = lees(bestand, bron), mis = [];
  const inServer = bestand.startsWith('server/');
  if (l.modules.some(m => TLS_MODULE.test(m)) && !l.modules.some(m => BELEID.test(m))) mis.push('spreekt TLS zonder server/lib/tls-beleid.js');
  if (l.fetch && (inServer || l.buiten || ADRES_VAN_BUITEN.includes(bestand))) mis.push('belt met de ingebouwde fetch; gebruik server/lib/haal.js');
  if (l.http && inServer) mis.push('belt over http, dus zonder TLS');
  return mis;
}

function* bestanden(map) {
  for (const e of fs.readdirSync(path.join(ROOT, map), { withFileTypes: true })) {
    const pad = map + '/' + e.name;
    if (e.isDirectory()) { if (!['data', 'node_modules'].includes(e.name)) yield* bestanden(pad); }
    else if (/\.c?js$/.test(e.name)) yield [pad, fs.readFileSync(path.join(ROOT, pad), 'utf8')];
  }
}

test('niemand in server/ of scripts/ belt of luistert buiten het beleid om', () => {
  const over = new Set(Object.keys(ZONDER_TLS)), gevonden = [];
  for (const map of ['server', 'scripts']) for (const [pad, bron] of bestanden(map)) {
    if (pad === 'server/lib/tls-beleid.js') continue;        // dat is het beleid zelf
    const mis = keur(pad, bron);
    if (mis.length && !over.delete(pad)) gevonden.push(pad + ': ' + mis.join('; '));
    // een uitzondering gaat over fetch en http, nooit over een eigen TLS-verbinding
    else if (mis.some(m => m.startsWith('spreekt TLS'))) gevonden.push(pad + ': ' + mis[0]);
  }
  assert.deepEqual(gevonden, []);
  assert.deepEqual([...over], [], 'deze uitzonderingen zijn niet meer nodig');
});

test('de keuring hierboven kan ook echt nee zeggen', () => {
  const zakt = (pad, bron) => assert.equal(keur(pad, bron).length, 1, pad + ': ' + bron);
  const mag = (pad, bron) => assert.deepEqual(keur(pad, bron), [], pad + ': ' + bron);
  zakt('server/x.js', "const https = require('node:https'); const mod = https; mod.request(u);");
  zakt('server/kern/x.js', "const t = u.protocol === 'rediss:' ? require('tls') : null;");
  zakt('server/x.js', 'module.exports = (haal = fetch) => haal(u);');
  zakt('server/x.js', 'globalThis.fetch(u);');
  zakt('server/x.js', 'module.exports = maak({ fetch });');
  zakt('server/x.js', "require('http').get; http.get('http://10.0.0.4');");
  zakt('scripts/x.js', "fetch('https://api.voorbeeld.nl/v1');");
  zakt('scripts/x.js', 'fetch(`https://${host}/v1`);');
  zakt('scripts/x.js', "const B = process.argv[2] || 'http://localhost:3000'; fetch(B + pad);");
  zakt('scripts/turnproef.js', 'fetch(basis + pad);');
  zakt('scripts/x.js', "const https = require('https');");
  mag('server/lib/x.js', "const https = require('https'); const beleid = require('./tls-beleid');");
  mag('server/x.js', "const x = { fetch: 1 }; x.fetch(u);");
  mag('scripts/x.js', "const { extern } = require('../server/lib/haal'); extern('https://api.voorbeeld.nl/v1');");
  mag('scripts/x.js', "const s = await start(); fetch(s.basis + '/api/health');");
});

test('elke plek in de server die zelf belt of luistert, heeft een proef met een echte handdruk', () => {
  const bewezen = new Set([...Object.values(EXTERN), ...Object.values(INTERN)].map(b => b.bestand));
  const zonder = [], over = new Set(Object.keys(ELDERS));
  for (const [pad, bron] of bestanden('server')) {
    if (!lees(pad, bron).modules.some(m => TLS_MODULE.test(m) || HAAL.test(m))) continue;
    if (over.delete(pad) || bewezen.has(pad)) continue;
    zonder.push(pad);
  }
  assert.deepEqual(zonder, [], 'zet de beller in test/lib/tls-bellers.js, dan bellen de toetsen hem echt');
  assert.deepEqual([...over], [], 'deze bestanden bellen niet meer');
  for (const t of new Set(Object.values(ELDERS))) assert.ok(fs.existsSync(path.join(__dirname, t + '.test.js')), t);
  for (const b of [...Object.values(EXTERN), ...Object.values(INTERN)]) assert.ok(fs.existsSync(path.join(ROOT, b.bestand)), b.bestand);
});
