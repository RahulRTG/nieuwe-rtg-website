/* EEN MELDING LEIDT NAAR HET ONDERWERP (server/lib/meldingsdoel.js), en elke
   link die de server aan een scherm geeft, bestaat.

   De tweede helft is een bronlezing over heel server/: `/apps/portaal.html` stond
   op vier plekken en heeft nooit bestaan. Hij kijkt naar elke tekst die een
   schermadres IS; een adres in een opmerking of een omleiding telt niet mee. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');
const doel = require('../server/lib/meldingsdoel');

const WORTEL = path.join(__dirname, '..');
const lees = p => fs.readFileSync(path.join(WORTEL, p), 'utf8');
const bestaat = p => fs.existsSync(path.join(WORTEL, 'public', p.split(/[?#]/)[0]));
const FOUT = ['https://kwaad.example/apps/app.html', '//kwaad.example/apps/app.html', '/apps/../server.js', 'javascript:alert(1)',
  '/apps/app.html#"><img>', '/api/order/pay', '/apps/app.html\n', '\\\\kwaad\\apps\\app.html', '/apps/app.html?x= y', null, 7, {}];
const GOED = ['/apps/app.html#tab=terplaatse', '/apps/foundation/kwesties.html', '/apps/app.html#hulp=SUP-4F2A81', '/apps/lifestyle.html?zaak=a1#zaken'];

test('alleen een scherm van dit huis is een link', () => {
  for (const p of FOUT) assert.equal(doel.veiligPad(p), null, String(p));
  for (const p of GOED) assert.equal(doel.veiligPad(p), p);
  assert.equal(doel.doelVan({ title: 'x', link: 'https://kwaad.example/' }), null);
  assert.equal(doel.metDoel({ title: 'x', link: 'https://kwaad.example/' }).link, undefined, 'een vreemde link gaat er ook echt uit');
  assert.deepEqual(doel.metDoel({ title: 'Kop', body: 'Tekst' }), { title: 'Kop', body: 'Tekst' }, 'weten we het niet, dan blijft het tekst');
});

test('elk doel van een melding bestaat, en elk tabblad ook', () => {
  const app = lees('public/apps/app.html'), zaak = lees('public/apps/leverancier.html') + lees('public/apps/leverancier.js');
  const paden = [];
  for (const scope of Object.keys(doel.LID)) paden.push(doel.doelVan({ scope }));
  for (const icon of Object.keys(doel.LID_ICOON)) paden.push(doel.doelVan({ scope: 'orders', icon }));
  for (const icon of Object.keys(doel.ZAAK_ICOON)) paden.push(doel.doelVoorZaak({ icon }));
  for (const title of ['Bestelling geannuleerd', 'Rit geannuleerd', 'Voorraad laag: melk', 'Nieuw bod', 'Koop-aanvraag', 'Paskamerverzoek',
    'Contract getekend', 'Deur geopend', 'Nieuwe bezorging (betaald)', 'Nieuw samenwerkingsvoorstel']) paden.push(doel.doelVoorZaak({ title }));
  for (const title of ['Rendez-vous', 'Vonk', 'Genootschap', 'De Salon', 'Pulse', 'M\u00e9tier', 'Klankwerk', 'Identiteit geverifieerd']) paden.push(doel.doelVan({ title }));
  for (const p of paden) {
    assert.ok(doel.veiligPad(p), String(p));
    assert.ok(bestaat(p), p + ' bestaat niet');
    const tab = (/#tab=([a-z]+)$/.exec(p) || [])[1];
    if (tab && p.startsWith('/apps/app.html')) assert.ok(app.includes('data-tab="' + tab + '"'), 'geen tabblad ' + tab + ' in de app');
    if (tab && p.startsWith('/apps/leverancier.html')) assert.ok(zaak.includes('data-view="' + tab + '"') && new RegExp('\\b' + tab + ': *\\{ *label').test(zaak), 'geen tabblad ' + tab + ' op de werkplek');
  }
});

test('een melding draagt zijn doel in de lijst, in de live-stroom en in de push', async () => {
  const { maakMeldingenLezer } = require('../server/opzet/meldingenlezen');
  const bak = { 'user-1': [{ id: 'a', title: 'Zaak', body: 'Klaar', scope: 'orders' }] };
  assert.equal(maakMeldingenLezer(k => bak[k]).meldingenVan({ key: 'user-1', tier: 'rtg' })[0].link, '/apps/app.html#tab=terplaatse');
  assert.equal(bak['user-1'][0].link, undefined, 'lezen schrijft niets');
  assert.equal(require('../server/lib/meldingsprojectie').event('notify', bak['user-1'][0]).link, '/apps/app.html#tab=terplaatse');
  const uit = [];
  const push = require('../server/opzet/push')({ webpush: { sendNotification: (s, t) => { uit.push(JSON.parse(t)); return Promise.resolve(); } },
    gebruikers: { lees: () => [{ endpoint: 'e' }] }, passen: { lees: () => [] } });
  push.sendPushToUser(1, { title: 'Zorg', body: 'geheim', scope: 'care', link: '/apps/app.html#hulp=GEHEIM' });
  push.sendPushToUser(1, { title: 'x', body: 'y', link: 'https://kwaad.example/' });
  await new Promise(r => setImmediate(r));
  assert.equal(uit[0].url, '/apps/app.html#tab=zorg', 'zorg wijst naar het scherm en nooit naar de inhoud');
  assert.equal(uit[1].url, undefined);
});

/* De service worker zelf, met een nagebootste omgeving: wat doet een tik? */
function werker(vensters) {
  const luisteraars = {}, geopend = [], getoond = [];
  const self = { addEventListener: (n, f) => { luisteraars[n] = f; }, RTGPassAssets() {}, registration: { showNotification: (t, o) => { getoond.push(o); return Promise.resolve(); } },
    clients: { matchAll: async () => vensters, openWindow: async u => { geopend.push(u); } } };
  const wereld = vm.createContext({ self, importScripts: (...p) => p.filter(x => x.endsWith('sw-push.js')).forEach(x => vm.runInContext(lees('public' + x), wereld)), caches: {}, location: { origin: 'https://x' }, URL, Response, Request, fetch() {}, console });
  vm.runInContext(lees('public/sw.js'), wereld);
  const roep = async (naam, e) => { let p; e.waitUntil = x => { p = x; }; luisteraars[naam](e); await p; };
  return { geopend, getoond, tik: async payload => {
    await roep('push', { data: { json: () => payload } });
    await roep('notificationclick', { notification: { close() {}, data: getoond[getoond.length - 1].data } });
  } };
}
test('een tik op een push opent het onderwerp, en nooit een vreemd adres', async () => {
  const dicht = werker([]);
  await dicht.tik({ title: 'x', url: '/apps/app.html#tab=terplaatse' });
  for (const p of FOUT) await dicht.tik({ title: 'x', url: p });
  // ZAKT OP: data: { url: '/apps/app.html' } of een ongetoetst adres
  assert.deepEqual([...new Set(dicht.geopend)], ['/apps/app.html#tab=terplaatse', '/apps/app.html']);
  const naar = [], venster = { url: 'https://x/apps/app.html?pas=rtg', focus: async () => venster, navigate: async u => { naar.push(u); } };
  const open = werker([venster]);
  await open.tik({ title: 'x', url: '/apps/hotels.html' });
  assert.deepEqual([naar, open.geopend], [['/apps/hotels.html'], []], 'een open app gaat erheen');
  const vast = { url: 'https://x/apps/app.html', focus: async () => vast, navigate: async () => { throw new TypeError('niet beheerd'); } };
  const kan = werker([vast]);
  await kan.tik({ title: 'x', url: '/apps/hotels.html' });
  assert.deepEqual(kan.geopend, ['/apps/hotels.html'], 'kan dat venster niet, dan een nieuw');
});

test('elk schermadres in server/ bestaat in public/', () => {
  // deze twee kent alleen server/middleware/voordeur.js: hij stuurt ze door naar de app
  const DOORGESTUURD = new Set(['/apps/index.html', '/apps/bureau.html']);
  const dood = []; let gezien = 0;
  (function loop(map) {
    for (const f of fs.readdirSync(map, { withFileTypes: true })) {
      const p = path.join(map, f.name);
      if (f.isDirectory()) { if (f.name !== 'node_modules' && p !== path.join(WORTEL, 'server', 'data')) loop(p); continue; }
      if (!f.name.endsWith('.js')) continue;
      // alleen een tekst die een adres is; `...` in een opmerking begint niet met een aanhalingsteken
      for (const m of fs.readFileSync(p, 'utf8').matchAll(/['"](\/(?:apps|site)\/[A-Za-z0-9_\/.-]+\.html)(?:[?#][^'"]*)?['"]/g)) {
        gezien++;
        if (!DOORGESTUURD.has(m[1]) && !bestaat(m[1])) dood.push(path.relative(WORTEL, p) + ' -> ' + m[1]);
      }
    }
  })(path.join(WORTEL, 'server'));
  assert.ok(gezien > 200, 'de bron is gelezen (' + gezien + ' adressen)');
  // ZAKT OP: /apps/portaal.html, /apps/betalen.html of /apps/rechterhand.html terug
  assert.deepEqual(dood, []);
});

test('een bestelling, een open post, een papier en een advertentie landen op het juiste scherm', () => {
  const bestel = lees('server/kern/mall/bestellingen.js'), huis = lees('server/kern/huis.js'), markt = lees('server/kern/mall/aanbodrtg.js');
  const app = lees('public/apps/app.html');
  const vak = t => app.slice(app.indexOf('data-view="' + t + '"'), app.indexOf('</section>', app.indexOf('data-view="' + t + '"')));
  assert.match(vak('terplaatse'), /id="myOrders"[\s\S]*id="afsprakenList"/, 'daar staan de eigen bestellingen en afspraken');
  assert.match(vak('betalen'), /id="payList"/);
  assert.equal(bestel.split('/apps/app.html#tab=terplaatse').length - 1, 2);
  assert.match(huis, /'\/apps\/app\.html#tab=betalen'/); assert.match(huis, /'\/apps\/entourage\.html'/);
  assert.match(markt, /pagina: '\/apps\/foundation\/markt\.html'/, 'de marktplaats en niet de inkoop tussen zaken');
});
