/* EEN PAGINA DIE DE OVERNAME MISTE, KRIJGT HEM ALSNOG (public/sw.js, public/apps/foundation/sw.js,
   public/shared/basis/basis-01b.js).

   Een service worker neemt de open pagina's over op het moment dat hij actief wordt. Een pagina
   die dan nog aan het laden is, telt niet mee. De zaakpagina doet dat na de inlog zelf: zij
   vervangt zichzelf door ?sector=... Viel dat samen, dan bleef zij tot de volgende opening zonder
   offline-vangnet, terwijl de worker netjes "activated" meldde. Zo werd reisketen-offline.e2e.js
   in de CI af en toe rood (21 en 29 december 2026) zonder dat iemand het kon naspelen.

   Hier gebeurt precies dat, zonder te gokken op een wachttijd. Een doorgeefluik voor de echte
   server houdt twee antwoorden vast: een bestand dat alleen de worker haalt, tot de tweede lading
   onderweg is, en daarna die tweede lading, tot de worker actief is.

   Draai los: node --test test/worker-neemt-over.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, wachtTot, wachtOpWaarde } = require('./helper');
const pw = laadPlaywright();

const GEVALLEN = [
  { wat: 'de schil van RTG', pagina: '/apps/juridisch/privacy.html', bereik: '/', alleenWorker: '/apps/spelen.html' },
  { wat: 'de schil van de Foundation', pagina: '/apps/foundation/privacy.html', bereik: '/apps/foundation/', alleenWorker: '/apps/foundation/verhaaltje.html' }
];

const belofte = () => { let los; const p = new Promise((ok) => { los = ok; }); return { p, los }; };

function luik(base, houdVast) {
  const doel = new URL(base);
  const server = http.createServer(async (vraag, antwoord) => {
    await houdVast(vraag.url);
    const door = http.request({ host: doel.hostname, port: doel.port, path: vraag.url, method: vraag.method,
      headers: { ...vraag.headers, host: doel.host } }, (r) => { antwoord.writeHead(r.statusCode, r.headers); r.pipe(antwoord); });
    door.on('error', () => antwoord.destroy());
    antwoord.on('close', () => door.destroy());
    vraag.pipe(door);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

for (const g of GEVALLEN) {
  test(g.wat + ': een pagina die laadde terwijl de worker actief werd, wordt toch bestuurd', { skip: geenBrowser(pw) }, async () => {
    const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
    const tweedeOnderweg = belofte(), workerActief = belofte();
    let browser, deur;
    try {
      deur = await luik(srv.base, async (adres) => {
        if (adres === g.alleenWorker) await tweedeOnderweg.p;
        if (adres === g.pagina + '?tweede=1') { tweedeOnderweg.los(); await workerActief.p; }
      });
      const base = 'http://127.0.0.1:' + deur.address().port;
      browser = await pw.chromium.launch(browserOpties(pw));
      const ctx = await browser.newContext({ serviceWorkers: 'allow' });
      const kijker = await ctx.newPage(), pagina = await ctx.newPage();
      await kijker.goto(base + '/icon.svg');
      await pagina.goto(base + g.pagina, { waitUntil: 'domcontentloaded' });
      /* wachtOpWaarde en niet wachtTot: Playwright wacht niet op een async voorwaarde, die telt daar
         meteen als "ja". */
      await wachtOpWaarde(() => pagina.evaluate(async (bereik) => {
        const r = await navigator.serviceWorker.getRegistration(bereik);
        return !!(r && r.scope.endsWith(bereik) && r.installing);
      }, g.bereik), { ms: 20000, wat: 'een worker die zich installeert' });
      await kijker.evaluate(async (bereik) => {
        const w = (await navigator.serviceWorker.getRegistration(bereik)).installing;
        window.workerStand = w.state;
        w.addEventListener('statechange', () => { window.workerStand = w.state; });
      }, g.bereik);

      const lading = pagina.goto(base + g.pagina + '?tweede=1', { waitUntil: 'domcontentloaded', timeout: 90000 });
      await wachtTot(kijker, () => window.workerStand === 'activated', null, { ms: 60000, wat: 'een actieve worker voor ' + g.bereik });
      workerActief.los();
      await lading;

      await wachtOpWaarde(() => pagina.evaluate(async () => {
        const r = await navigator.serviceWorker.getRegistration();
        return !!(r && r.active) && navigator.serviceWorker.controller === r.active;
      }), { ms: 20000, wat: 'de worker die de pagina bestuurt' });

      // en het vangnet doet het: dezelfde pagina opent zonder netwerk
      await ctx.setOffline(true);
      const zonderNet = await pagina.goto(base + g.pagina, { waitUntil: 'domcontentloaded' });
      assert.equal(zonderNet.fromServiceWorker(), true, 'de pagina komt zonder netwerk uit de schil');
      assert.equal(await pagina.evaluate(() => navigator.onLine), false, 'er was echt geen netwerk');
    } finally {
      tweedeOnderweg.los(); workerActief.los();
      if (browser) await browser.close();
      if (deur) { deur.close(); deur.closeAllConnections(); }
      await stop(srv.child);
    }
  });
}
