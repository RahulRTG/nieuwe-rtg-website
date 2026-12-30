/* De link-grendel van RTMail (public/shared/postlezer.js), één keer voor lid en zaak:
   een adres uit een niet-geverifieerd bericht is nooit te openen, en geen van beide
   schermen heeft nog een eigen kopie. Draai los: node --test test/postlezer.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const lees = f => fs.readFileSync(path.join(__dirname, '../public', f), 'utf8');
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function lezer() {
  const w = { location: { origin: 'https://rtg.example' } }; w.window = w;
  const ctx = vm.createContext(Object.assign(w, { console }));
  vm.runInContext(lees('shared/huislink.js'), ctx); vm.runInContext(lees('shared/postlezer.js'), ctx);
  return w.RTGPostlezer({ esc });
}

test('een niet-geverifieerd bericht levert geen enkele link op, ook geen huislink', () => {
  const uit = lezer().veiligBody('Klik https://kwaad.example/x, www.kwaad.example of /apps/mijnmall.html?postvan=ZAAK1', false);
  assert.doesNotMatch(uit, /<a |href/);
  assert.equal(uit.split('geblokkeerd</span>').length - 1, 2);
});
test('een vertrouwd bericht: buiten RTG via de bevestiging, een huislink direct', () => {
  const uit = lezer().veiligBody('Zie https://elders.example/a. En /apps/mijnmall.html?postvan=ZAAK1', true);
  assert.match(uit, /<a href="#" class="lk ok" data-ext="https:\/\/elders\.example\/a">/);
  assert.match(uit, /data-huislink/);
  assert.doesNotMatch(uit, /href="https:\/\/elders/, 'een adres buiten RTG is nooit rechtstreeks aan te klikken');
});
test('opmaak uit een bericht wordt tekst, twee keer achter elkaar hetzelfde', () => {
  const l = lezer(), t = '<img src=x onerror=alert(1)> https://a.example/"><script>';
  for (const vertrouwd of [true, false]) {
    const uit = l.veiligBody(t, vertrouwd);
    assert.doesNotMatch(uit, /<img|<script/); assert.equal(l.veiligBody(t, vertrouwd), uit);
  }
});
test('de band zegt wie het is, en zonder bewijs is een afzender niet geverifieerd', () => {
  const { bandVan } = lezer();
  assert.deepEqual([{ bron: 'systeem' }, { bron: 'zaak', vertrouwd: true }, { bron: 'lid', vertrouwd: true }, { bron: 'zaak' }, {}].map(m => bandVan(m).cls), ['sys', 'ok', 'ok', 'no', 'no']);
});
test('beide postvakken gebruiken deze lezer en houden geen eigen grendel', () => {
  for (const f of ['apps/rtmail.html', 'apps/leverancier-rtmail.html']) {
    const bron = lees(f);
    assert.match(bron, /RTGPostlezer\(\{esc/); assert.match(bron, /shared\/huislink\.js[\s\S]*shared\/postlezer\.js/);
    assert.doesNotMatch(bron, /LINK_RE|function externPoort|function veiligBody/);
  }
});
