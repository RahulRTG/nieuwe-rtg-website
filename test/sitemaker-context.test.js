'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lees = f => fs.readFileSync(path.join(__dirname, '../public', f), 'utf8');
const html = lees('apps/sitemaker.html');

test('Website-maker verklaart zijn bestaande dialoogopeners', () => {
  for (const [id, doel] of [['terugKnop', 'openSheet'], ['blokKnop', 'blokSheet'],
    ['openKnop', 'openSheet'], ['onlineKnop', 'onlineSheet']]) {
    assert.match(html, new RegExp('id="' + id + '"[^>]*aria-haspopup="dialog"[^>]*aria-controls="' + doel + '"'));
  }
  for (const id of ['blokSheet', 'openSheet', 'onlineSheet']) {
    assert.match(html, new RegExp('id="' + id + '"[^>]*role="dialog"[^>]*aria-modal="true"'));
  }
});

test('Website-maker houdt diepe bestaande acties in de actieve context bereikbaar', () => {
  assert.match(html, /id="persoonlijkKnop"[^>]*data-contextactie/);
  assert.match(html, /id="publiceerKnop"[^>]*data-contextactie/);
  assert.match(lees('shared/bouwdoek-paneel.js'), /doek\.types\.forEach[\s\S]{0,320}setAttribute\('data-contextactie', ''\)/);
  assert.match(html, /ob\.textContent='Open';ob\.setAttribute\('data-contextactie',''\)/);
  assert.match(html, /kb\.textContent='Gebruik';kb\.setAttribute\('data-contextactie',''\)/);
});

test('blokbediening blijft zichtbaar, aanraakbaar en benoemd zonder muishover', () => {
  const css=fs.readFileSync(path.join(__dirname,'../public/ds/componenten/werktools.css'),'utf8');
  assert.match(css, /\.bwbalk\s*\{[^}]*display:flex/);
  assert.doesNotMatch(css, /\.bwbalk\s*\{[^}]*display:none/);
  const doek = lees('shared/bouwdoek.js');
  assert.match(doek, /setAttribute\('aria-label', titel\)/);
  for (const scherm of ['sitemaker', 'websitestudio', 'redactie']) {
    const bron = lees('apps/' + scherm + '.html');
    assert.match(bron, /RTGBouwdoek\.maak\(/, scherm + ' gebruikt het gedeelde bouwdoek');
    assert.doesNotMatch(bron, /bwbalk|function (?:ordening|zetVeld|renderBlok)/, scherm + ' heeft geen eigen kopie');
  }
});
