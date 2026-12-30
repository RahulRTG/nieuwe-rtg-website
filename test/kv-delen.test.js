/* WELKE BLOKKEN BLIJVEN STAAN (server/db/kv-delen.js). Wat er uit komt is altijd de tekst die erin ging, hoe de wijziging
   ook valt; en een regel erbij raakt een of twee blokken, niet de hele lijst. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../server/db/kv-delen');

const worp = (zaad) => () => { zaad = (zaad * 1103515245 + 12345) % 2147483648; return zaad / 2147483648; };
const rij = (r, i) => ({ id: i, wie: 'user-' + Math.floor(r() * 9), pad: '/api/zelfde/pad', tekst: 'é😀'.repeat(Math.floor(r() * 90)) });

/* Een opslag met alleen de blokken; elke schrijf leest daarna de hele tekst terug, met en zonder wat er bekend was. */
function opslag() {
  const blokken = new Map(); let stand = null;
  return { stand: () => stand, zet(json) {
    const uit = D.schrijf(json, stand);
    for (const [naam, deel] of uit.nieuw) { assert.equal(blokken.has(naam), false); blokken.set(naam, deel); }
    for (const naam of uit.weg) assert.equal(blokken.delete(naam), true);
    assert.equal(uit.stand.rijen.length, blokken.size, 'niets blijft achter en niets mist');
    const haal = (namen) => new Map(namen.map((n) => [n, blokken.get(n)]));
    assert.equal(D.lees(uit.stand.opgave, null, haal).json, json); assert.equal(D.lees(uit.stand.opgave, stand, haal).json, json);
    stand = uit.stand;
    return uit.nieuw.reduce((n, [, t]) => n + t.length, 0);
  } };
}

test('willekeurige wijzigingen vooraan, middenin en achteraan komen er letterlijk uit', () => {
  for (let zaad = 1; zaad <= 6; zaad++) {
    const r = worp(zaad), o = opslag(); let nr = 0;
    let l = Array.from({ length: 2500 }, () => rij(r, nr++));
    o.zet(JSON.stringify(l));
    for (let stap = 0; stap < 25; stap++) {
      const w = r(), plek = Math.floor(r() * l.length);
      if (w < 0.25) l.unshift(rij(r, nr++));
      else if (w < 0.5) { l.push(rij(r, nr++)); l.splice(0, 2); }
      else if (w < 0.65) l[plek] = rij(r, nr++);
      else if (w < 0.75) l.splice(plek, Math.floor(r() * 900));
      else if (w < 0.85) l = l.slice(plek).concat(l.slice(0, plek));
      else if (w < 0.95) { l[0] = rij(r, nr++); l[l.length - 1] = rij(r, nr++); l[plek] = rij(r, nr++); }
      else l = l.concat(l.slice(0, 500));
      if (l.length < 1200) l = l.concat(Array.from({ length: 1500 }, () => rij(r, nr++)));
      o.zet(JSON.stringify(l));
    }
  }
});

test('een regel vooraan, achteraan of middenin schrijft hooguit een paar blokken, ook als de ring vooraan weghaalt', () => {
  const r = worp(9), o = opslag(); let l = Array.from({ length: 9000 }, (_, i) => rij(r, i));
  const kaart = (n) => JSON.stringify({ lijst: l, totaal: n });
  const alles = o.zet(kaart(0));
  for (const doe of [() => l.unshift(rij(r, 10001)), () => l.push(rij(r, 10002)), () => { l[4000] = rij(r, 10003); }, () => { l.push(rij(r, 10004)); l.shift(); }]) {
    doe();
    const geschreven = o.zet(kaart(1000 + l.length));
    assert.ok(geschreven < alles / 5, 'geschreven ' + geschreven + ' van ' + alles);
  }
});
