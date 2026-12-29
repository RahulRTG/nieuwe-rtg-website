/* EEN VERZOEK TELT EEN KEER (server/db/terugdraaien.js, eenTel).

   Een rem laat dertig verzoeken per minuut door. Botst een verzoek in de opslag, dan begint de server het zelf opnieuw
   (./tweede-kans.test.js), en die nieuwe ronde vroeg de rem nog eens: het telde dubbel, en wie precies aan zijn grens zat
   kreeg "te veel verzoeken" op een verzoek dat de eerste keer gewoon mocht. Elke rem hieronder krijgt een verzoek dat
   botst, met een echte HTTP-server en de echte opslaglaag (./lib/verzoekdeur.js), en wordt daarna nageteld.

   DE LAATSTE TOETS LEEST DE BRON: een rem die zijn eigen teller bijhoudt en eenTel niet kent, laat hem zakken. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { opzet, save, state } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');
const { eenTel } = require('../server/db/terugdraaien');

const db = state.db;
const botst = (w, keer = 1) => { w.motor.code = 'PG_REQUEST_CONFLICT'; w.motor.faal = () => keer-- > 0; };
/* Een route achter `voor` (lagen voor het terugpunt) die `vraag(req, res)` stelt: geeft die niets terug, dan staat er iets vast. */
const wereld = (t, vraag, voor = []) => {
  const w = { rondes: 0 };
  return opzet(t, { boek: [] }, app => {
    for (const laag of voor) app.use(laag);
    app.use(herkans.terugpunt);
    app.post('/api/doe', async (req, res) => {
      w.rondes++;
      const nee = await vraag(req, res);
      if (res.finished || nee === res) return;
      if (nee) { res.status(429).json({ error: 'Te vaak.' }); return; }
      db.data.boek.push({ ronde: w.rondes }); save(); res.json({ ok: true });
    });
  }).then(o => Object.assign(w, o));
};

test('de gedeelde rem: een verzoek dat opnieuw begint telt een keer', async t => {
  const rem = require('../server/rem')({ limit: 2, key: () => 'lid' });
  const w = await wereld(t, (req, res) => { let door = false; rem(req, res, () => { door = true; }); return door ? undefined : res; });
  botst(w, 2);
  assert.equal((await w.post('/api/doe')).status, 200);
  assert.deepEqual([w.rondes, rem.bakken.get('lid').n], [3, 1], 'drie rondes, een verzoek');
  assert.equal((await w.post('/api/doe')).status, 200);
  assert.equal((await w.post('/api/doe')).status, 429, 'en de grens blijft de grens');
});

test('een rem die eerst kijkt en daarna telt, houdt zijn eigen nieuwe ronde niet tegen', async t => {
  const rem = require('../server/foundation/rem'), emmer = 'proef-' + crypto.randomUUID();
  const w = await wereld(t, (req, res) => { if (rem.teVaak(res, emmer)) return res; rem.misluktePoging(emmer, 1, 5); });
  botst(w);
  assert.equal((await w.post('/api/doe')).status, 200, 'de eerste ronde mocht, dus de tweede ook');
  assert.equal(w.rondes, 2);
  assert.equal((await w.post('/api/doe')).status, 429, 'een ander verzoek niet');
});

test('twee vragen in een verzoek blijven er twee, ook in de nieuwe ronde', async t => {
  const kaart = new Map([['lid', 0]]), zag = [];
  const tel = () => eenTel(kaart, 'lid', () => { kaart.set('lid', kaart.get('lid') + 1); return kaart.get('lid'); });
  const w = await wereld(t, () => { zag.push([tel(), tel()]); });
  botst(w);
  assert.equal((await w.post('/api/doe')).status, 200);
  assert.deepEqual([zag, kaart.get('lid')], [[[1, 2], [1, 2]], 2], 'elke ronde krijgt dezelfde antwoorden in dezelfde volgorde');
  zag.length = 0;
  assert.equal((await w.post('/api/doe')).status, 200);
  assert.deepEqual(zag, [[3, 4]], 'het volgende verzoek telt verder');
});

test('een vraag die alleen de nieuwe ronde stelt, telt gewoon', async t => {
  const kaart = new Map(); let ronde = 0;
  const w = await wereld(t, () => { ronde++; if (ronde === 2) eenTel(kaart, 'later', () => kaart.set('later', 1)); });
  botst(w);
  assert.equal((await w.post('/api/doe')).status, 200);
  assert.equal(kaart.get('later'), 1);
});

test('vraagt een laag voor het terugpunt dezelfde rem, dan hoort dat antwoord niet bij de route', async t => {
  let n = 0; const kaart = {}, zag = [];
  const tel = () => eenTel(kaart, 'lid', () => ++n);
  const w = await wereld(t, () => { zag.push(tel()); }, [(req, res, next) => { zag.push('laag ' + tel()); next(); }]);
  botst(w);
  assert.equal((await w.post('/api/doe')).status, 200);
  assert.deepEqual(zag, ['laag 1', 2, 2]);
});

test('het verbruik van een lid telt een verzoek een keer, en elke deur meldt het langs die weg', async t => {
  const haak = require('../server/kern/kosten/haak'), geteld = [];
  haak.zetMeter(m => { geteld.push([m.soort, m.aantal, m.drager]); return true; }); t.after(() => haak.zetMeter(null));
  const w = await wereld(t, () => { haak.verzoek({ drager: 'lid:a' }); haak.verzoek({ drager: 'gezin:b' }); });
  botst(w, 2);
  assert.equal((await w.post('/api/doe')).status, 200);
  assert.deepEqual([w.rondes, geteld], [3, [['verzoek', 1, 'lid:a'], ['verzoek', 1, 'gezin:b']]]);
  assert.equal((await w.post('/api/doe')).status, 200);
  assert.equal(geteld.length, 4, 'het volgende verzoek telt weer');
  assert.deepEqual(bron().filter(([, tekst]) => /\bmeld\(\s*['"]verzoek['"]/.test(tekst)).map(([p]) => p), ['server/kern/kosten/haak.js'], 'wie dit zelf meldt, telt dubbel');
});

test('buiten een verzoek telt elke vraag', () => {
  let n = 0; const kaart = {};
  assert.deepEqual([eenTel(kaart, 'x', () => ++n), eenTel(kaart, 'x', () => ++n)], [1, 2]);
});

/* Elk van deze remmen staat een vraag voor haar grens, en krijgt dan een verzoek dat twee keer loopt. */
const REMMEN = {
  'de bron van een contactpin': () => {
    const r = require('../server/kern/sociaal/pin-deur-rem')({ crypto });
    for (let i = 0; i < 119; i++) r.bronMag('adres');
    return () => !r.bronMag('adres');
  },
  'de missers op de contactpin': () => {
    const r = require('../server/kern/sociaal/pin-deur-rem')({ crypto });
    for (let i = 0; i < r.MIS_PER_MINUUT - 2; i++) r.misser();
    return () => { r.misser(); return r.dicht(); };
  },
  'belgegevens': () => {
    const r = require('../server/kern/rtc/ijs'), lid = 'proef-' + crypto.randomUUID();
    for (let i = 0; i < r.LIMIET - 1; i++) r.binnenLimiet(lid);
    return () => !r.binnenLimiet(lid);
  },
  'een anonieme sollicitatie': () => {
    const r = require('../server/routes/supplier/werving/sollrem'), ip = crypto.randomUUID();
    r.sollRem(ip, 'KIKUNOI').n = r.SOLL_PER_UUR - 1;
    return (req, res) => (r.sollGeremd(res, ip, 'KIKUNOI') ? res : undefined);
  }
};
for (const [naam, maak] of Object.entries(REMMEN)) test('de laatste keer mag, ook als de server het verzoek opnieuw begint: ' + naam, async t => {
  const vraag = maak(), w = await wereld(t, vraag);
  botst(w);
  assert.equal((await w.post('/api/doe')).status, 200);
  assert.equal(w.rondes, 2, 'het verzoek liep echt twee keer');
  assert.equal((await w.post('/api/doe')).status, 429, 'en daarna is het vol');
});

test('een misser op een code gaat een keer over de bus, ook als het verzoek opnieuw begint', async t => {
  const rem = require('../server/kern/link/rem'), over = [];
  rem.remReset(); t.after(() => rem.remReset());
  rem.remBus({ publish: (kanaal, bericht) => over.push(bericht), subscribe() {} });
  const w = await wereld(t, () => { rem.misserGeteld(); });
  botst(w);
  assert.equal((await w.post('/api/doe')).status, 200);
  assert.deepEqual([w.rondes, over.length], [2, 1]);
});

/* WELKE REMMEN ER ZIJN, UIT DE BRON. Twee vormen: een emmer met een aantal en een tijd, en een lijst met tijdstippen. */
const VORM = [/\bn: ?[01], ?(?:vanaf|reset|tot|until|begin)\b|\b(?:vanaf|reset|tot|until|begin): ?[^,}]+, ?n: ?[01]\b/,
  /\.get\([^)]*\) \|\| \[\]\)\.filter\((\w+) => (?:[^)]*\b(?:nu2?|t|tijd|Date\.now\(\)) ?- ?\w+|\w+ > \w+ ?-)/];
const ZONDER = {
  'server/ai-rem.js': 'telt aanroepen van een modelserver, en na een aanroep naar buiten komt er geen nieuwe ronde',
  'server/pinslot.js': 'telt alleen foute pincodes, en een weigering begint nooit opnieuw',
  'server/kern/schild.js': 'staat voor het terugpunt in de keten (opzet/verzoekketen.js), en daar loopt een verzoek een keer',
  'server/kern/identiteit/inlogpogingen.js': 'telt alleen mislukte inlogpogingen, en een weigering begint nooit opnieuw',
  'server/kern/identiteit/lopend.js': 'telt wat er nu loopt, en elke ronde geeft haar plek zelf terug',
  'server/routes/doos-wacht.js': 'telt alleen verkeerde doossleutels, en een weigering begint nooit opnieuw'
};
// [pad, tekst] van elk bronbestand van de server
function bron(map = 'server') {
  const wortel = path.join(__dirname, '..');
  return fs.readdirSync(path.join(wortel, map), { withFileTypes: true }).flatMap(d => {
    const p = map + '/' + d.name;
    if (d.isDirectory()) return d.name === 'data' || d.name === 'node_modules' ? [] : bron(p);
    return d.name.endsWith('.js') ? [[p, fs.readFileSync(path.join(wortel, p), 'utf8')]] : [];
  });
}
test('elke rem in de bron telt een verzoek een keer, of zegt hier waarom dat bij haar niet kan spelen', () => {
  const gevonden = bron().filter(([, tekst]) => VORM.some(v => v.test(tekst))).map(([p, tekst]) => [p, /\beenTel\(/.test(tekst)]);
  assert.ok(gevonden.filter(([, goed]) => goed).length >= 18, 'de zoekvorm vindt de remmen nog: ' + gevonden.length);
  assert.deepEqual(gevonden.filter(([p, goed]) => !goed && !ZONDER[p]).map(([p]) => p), []);
  assert.deepEqual(Object.keys(ZONDER).filter(p => !gevonden.some(([q, goed]) => q === p && !goed)), [], 'een uitzondering die er niet meer is, hoort hier niet');
});
