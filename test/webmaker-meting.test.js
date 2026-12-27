/* De cijfers van een website: opvragen is LEZEN.

   Waarom deze toets bestaat. /api/site/cijfers en /api/supplier/site/cijfers
   staan in het beleid (kern/stuur/beleid.js) als lezing. De idempotentieproef
   van 17 december 2026 kon de websitemaker voor het eerst weer meten en zag
   beide routes SCHRIJVEN: cijfers() haalde zijn rij via rij(), en rij() maakt
   de rij als hij er niet is. Wie de cijfers opvroeg van een site zonder
   bezoek, liet dus een lege telling achter, en MENSGROND telde dat als
   overtreding (6 -> 8) op een teller die alleen mag dalen.

   Deze toets laadt de module zelf, zonder server: het gaat om wat er in de
   opslag staat nadat er alleen gekeken is, en dat is over HTTP niet te zien.
   test/webplatform.test.js (toets 20) bewaakt de tellingen zelf over HTTP.
   Draai los: node --test test/webmaker-meting.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maakMeting = require('../server/kern/webmaker-meting');

function opstelling(begin) {
  const opslag = begin || { lijst: [] };
  let bewaard = 0;
  const meting = maakMeting({ store: () => opslag, kijk: () => opslag, save: () => { bewaard++; } });
  return { opslag, meting, bewaard: () => bewaard };
}

test('1. cijfers opvragen van een site zonder bezoek laat de opslag onaangeroerd', () => {
  const { opslag, meting, bewaard } = opstelling();
  const voor = JSON.stringify(opslag);
  const c = meting.cijfers({ id: 'site-1', bezoeken: 0 });
  assert.equal(JSON.stringify(opslag), voor, 'er is geen bak en geen rij bijgekomen');
  assert.equal(Object.prototype.hasOwnProperty.call(opslag, 'meting'), false, 'de bak `meting` bestaat nog steeds niet');
  assert.equal(bewaard(), 0, 'en er is niets bewaard');
  assert.deepEqual({ totaal: c.totaal, paginas: c.paginas, dagen: c.dagen, formulieren: c.formulieren },
    { totaal: 0, paginas: [], dagen: [], formulieren: 0 }, 'het antwoord is gewoon nul');
  assert.ok(Array.isArray(c.nietGemeten) && c.nietGemeten.length, 'en zegt nog steeds wat er niet gemeten wordt');
});

test('2. cijfers opvragen van een andere site maakt geen rij naast een bestaande', () => {
  const { opslag, meting } = opstelling();
  meting.bezoek({ id: 'site-1', eigenaar: 'lid:a' }, '', 'lid:b');
  const voor = JSON.stringify(opslag);
  meting.cijfers({ id: 'site-2', bezoeken: 0 });
  assert.equal(JSON.stringify(opslag), voor, 'alleen de rij van de bezochte site staat er');
  assert.deepEqual(Object.keys(opslag.meting), ['site-1']);
});

test('3. wat geteld is, komt terug: per pagina, per dag en de formulieren', () => {
  const { opslag, meting } = opstelling();
  const site = { id: 'site-1', eigenaar: 'lid:a', bezoeken: 3 };
  meting.bezoek(site, '', 'lid:b');
  meting.bezoek(site, 'contact', 'lid:b');
  meting.bezoek(site, 'contact', 'lid:c');
  meting.bezoek(site, 'contact', 'lid:a');          // de eigenaar zelf telt niet
  meting.formulier('site-1');
  const voor = JSON.stringify(opslag);
  const c = meting.cijfers(site);
  assert.equal(JSON.stringify(opslag), voor, 'ook met een bestaande rij verandert lezen niets');
  assert.equal(c.totaal, 3);
  assert.deepEqual(c.paginas, [{ slug: 'contact', aantal: 2 }, { slug: 'home', aantal: 1 }], 'meest bezochte pagina eerst');
  assert.equal(c.dagen.length, 1);
  assert.equal(c.dagen[0].aantal, 3, 'drie bezoeken van buiten op deze dag');
  assert.equal(c.formulieren, 1);
});

test('4. een beschadigde rij wordt bij het lezen niet stil hersteld', () => {
  const { opslag, meting } = opstelling({ lijst: [], meting: { 'site-1': { paginas: 'kapot', formulieren: 2 } } });
  const voor = JSON.stringify(opslag);
  const c = meting.cijfers({ id: 'site-1', bezoeken: 5 });
  assert.equal(JSON.stringify(opslag), voor, 'lezen repareert niet; dat doet het eerstvolgende echte bezoek');
  assert.deepEqual(c.paginas, []);
  assert.deepEqual(c.dagen, []);
  assert.equal(c.formulieren, 2, 'wat er nog wel leesbaar staat, wordt gewoon getoond');
  assert.equal(c.totaal, 5);
});
