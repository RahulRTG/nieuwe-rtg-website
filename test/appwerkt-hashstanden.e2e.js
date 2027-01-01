'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const http = require('node:http');
const { browserOpties, geenBrowser } = require('./helper');
const { laadBrowser } = require('./browser');
const { bedien } = require('../scripts/appwerkt');
const pw = laadBrowser();
test('APPWERKT bedient eigen hashstanden en de werkelijke acties erachter, zonder andere documenten te openen',
  { skip: geenBrowser(pw) }, async () => {
    const geraakt = [], andereDocumenten = [];
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://fixture.invalid');
      if (u.pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      if (u.pathname === '/geraakt') { geraakt.push(u.searchParams.get('actie')); res.end('ok'); return; }
      if (u.pathname !== '/apps/hashstanden.html' || u.search) andereDocumenten.push(req.url);
      res.setHeader('content-type', 'text/html');
      res.end(`<!doctype html><html data-ds="1"><body data-ds-ready="true"><main id="main">
        <a class="skip" href="#main">Naar de inhoud</a>
        <a class="ds-skip" href="#main">Naar de inhoud</a>
        <a class="ds-basis__spring" href="#main">Naar de inhoud</a>
        <a class="rtg-spring ds-basis__spring" href="#main">Naar de inhoud</a>
        <a class="rtg-spring" href="#derde">Naar de inhoud</a>
        <nav><a href="#eerste">Open stand</a><a href="/apps/hashstanden.html#tweede">Open stand</a>
        <a href="/ander.html#derde">Andere pagina</a><a href="?anders=1#vierde">Andere gegevens</a>
        <a href="#vijfde" target="_blank">Nieuw venster</a><a href="#zesde" download>Download</a></nav>
        <section id="eerste"><button onclick="fetch('/geraakt?actie=eerste')">Eerste taak</button></section>
        <section id="derde" hidden><button onclick="fetch('/geraakt?actie=derde')">Derde taak</button></section>
        <section id="tweede" hidden><button onclick="fetch('/geraakt?actie=tweede')">Tweede taak</button></section>
        <script>function toon(){const h=location.hash||'#eerste';document.querySelectorAll('section').forEach(e=>e.hidden='#'+e.id!==h)};addEventListener('hashchange',toon);toon();</script>
        </main></body></html>`);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
      browser = await pw.chromium.launch(browserOpties(pw));
      const ctx = await browser.newContext();
      const uit = await bedien(ctx, 'http://127.0.0.1:' + server.address().port, '/apps/hashstanden.html');
      assert.deepEqual([...new Set(geraakt)].sort(), ['derde','eerste','tweede'],
        'alle eigen taken blijven bereikbaar, ook achter een gelijknamige app-eigen springlink');
      assert.equal(uit.gevonden, 6, 'alleen de centrale basis-springlink hoort bij de gedeelde schil');
      assert.equal(uit.geklikt, 6);
      assert.equal(uit.schil, 4, 'ook de zelfstandige centrale basis-springlink hoort bij de schil');
      assert.deepEqual(uit.nietKlikbaar, []);
      assert.deepEqual(andereDocumenten, [], 'appbediening verlaat het eigen document niet');
      await ctx.close();
    } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
  });
