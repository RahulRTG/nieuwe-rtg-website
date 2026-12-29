/* Voert de echte renderfunctie en geregistreerde verwijderhandler uit met een kleine DOM/API-fixture. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
for (const mislukt of [false, true]) test('zichtbare selectie levert haar versie aan de API; fout=' + mislukt, async () => {
  const bron = fs.readFileSync(path.join(__dirname, '../public/apps/app-main/app-main-33.js'), 'utf8');
  const begin = bron.indexOf('let fluisterSyncAt'), eind = bron.indexOf('/* ---------- de zorgvolle keten');
  assert.ok(begin >= 0 && eind > begin);
  let klik; const verzoeken = [], meldingen = [];
  const knop = { dataset: { i: '0' }, addEventListener(naam, fn) { assert.equal(naam, 'click'); klik = fn; } };
  let kop = 0; const el = { innerHTML: '', focus() { kop++; }, querySelectorAll: s => s === '.js-flweg' ? [knop] : [] };
  const ctx = vm.createContext({ $: () => el, window: {}, T: (k,v) => v, esc: v => v,
    sparBlokHtml: () => '', bindSparBlok() {}, toast: v => meldingen.push(v),
    API: { live: true, token: 'test-sessie', sessieVersie: () => 0, async call(url, body) {
      if (url === '/api/fluister/profiel') return { weetjes: [{ tekst: 'SYNTHETISCH' }], wisVersie: 'zichtbare-versie', top: [], seintjes: [] };
      if (url === '/api/fluister/vergeet') {
        verzoeken.push(JSON.parse(JSON.stringify({ url, body })));
        if (mislukt) throw Error('Open het geheugen opnieuw');
      }
      return {};
    } }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/apps/app-main/app-main-33a.js'), 'utf8'), ctx);
  vm.runInContext(bron.slice(begin, eind), ctx);
  await ctx.renderFluister(); assert.match(el.innerHTML, /SYNTHETISCH/);
  await klik();
  assert.deepEqual(verzoeken, [{ url: '/api/fluister/vergeet', body: { wat: 0, wisVersie: 'zichtbare-versie' } }]);
  assert.deepEqual(meldingen, mislukt ? ['Open het geheugen opnieuw'] : []);
  assert.equal(kop, mislukt ? 0 : 1, 'de knop is weg: de focus gaat naar de kop van het blok');
  if (mislukt) {
    await klik();
    assert.equal(verzoeken.length, 2);
    assert.equal(verzoeken[1].body.wisVersie, 'zichtbare-versie', 'een fout mag niet automatisch een nieuw doel kiezen');
  }
});
