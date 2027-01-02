/* De gedeelde wachtrij (public/shared/wachtrij.js) in een nagebouwd toestel: werk dat niet
   weg kon gaat later weg, hooguit een keer, en nooit op de boeken van een andere zaak. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const BRON = fs.readFileSync(path.join(__dirname, '../public/shared/wachtrij.js'), 'utf8');

/* Een toestel: opslag en sloten zijn gedeeld, elk tabblad heeft zijn eigen venster. */
function toestel() {
  const la = new Map(), sloten = new Set(), t = { lijn: true, binnen: [], antwoord: () => ({ status: 200 }) };
  const localStorage = { getItem: k => (la.has(k) ? la.get(k) : null), setItem: (k, v) => la.set(k, String(v)) };
  const locks = { request: async (naam, o, werk) => {
    if (sloten.has(naam)) return werk(null);
    sloten.add(naam); try { return await werk({ naam }); } finally { sloten.delete(naam); } } };
  t.tab = (zaakInlog, metSlot = true) => {
    const window = { addEventListener() {}, RTGId: v => v + '-' + require('node:crypto').randomUUID() };
    const fetch = async (pad, o) => {
      await null;
      if (!t.lijn) throw new TypeError('Failed to fetch');
      const body = JSON.parse(o.body), a = t.antwoord(body);
      if (a.status === 200) t.binnen.push(zaakInlog + ':' + body.nr);
      return { ok: a.status === 200, status: a.status, json: async () => a.body || {} };
    };
    vm.runInNewContext(BRON, { window, localStorage, fetch, navigator: metSlot ? { locks } : {}, setInterval() {}, console, Promise, JSON, Date, Math, Error });
    return window.RTGWachtrij.maak({ naam: 'rij', pad: '/x', token: 'T' });
  };
  return t;
}
// het nagebouwde toestel kent geen klok: na een ronde is alles gedaan wat er nog liep
const rust = () => new Promise(setImmediate);

test('een pakket van een andere zaak blijft staan en houdt het werk van deze zaak niet op', async () => {
  const t = toestel(), w = t.tab('A');
  w.zaak('A'); t.lijn = false; await w.verstuur({ nr: 1 });
  const b = t.tab('B'); b.zaak('B'); await b.verstuur({ nr: 2 }); await b.verstuur({ nr: 3 });
  t.lijn = true; const stand = await b.leeg();
  assert.deepEqual(t.binnen, ['B:2', 'B:3']);
  assert.deepEqual({ ...stand }, { wacht: 0, vast: 0, vreemd: 1, vreemdeZaak: 'A' });
});

test('zolang de zaak niet bekend is gaat er niets weg; daarna alleen het eigen werk', async () => {
  const t = toestel(), w = t.tab('A');
  w.zaak('A'); t.lijn = false; await w.verstuur({ nr: 1 });
  t.lijn = true; const b = t.tab('B'); b.start(); await rust();
  assert.deepEqual(t.binnen, [], 'een start zonder zaaknaam stuurde het pakket van A onder B');
  b.zaak('B'); await rust(); assert.deepEqual(t.binnen, []);
  const a = t.tab('A'); a.start(); a.zaak('A'); await rust();
  assert.deepEqual(t.binnen, ['A:1']);
});

test('opgesteld voordat de naam binnen was: dat hoort bij deze zaak', async () => {
  const t = toestel(), w = t.tab('A');
  t.lijn = false; await w.verstuur({ nr: 1 }); w.zaak('A'); await rust();
  assert.equal(w.rij()[0].zaak, 'A');
});

for (const metSlot of [true, false]) {
  test('twee tabbladen ' + (metSlot ? 'met' : 'zonder') + ' sloten verliezen geen pakket', async () => {
    const t = toestel(), a = t.tab('A', metSlot), b = t.tab('A', metSlot);
    a.zaak('A'); b.zaak('A'); t.lijn = false;
    for (const nr of [1, 2, 3]) await a.verstuur({ nr });
    t.lijn = true;
    await Promise.all([a.leeg(), b.leeg()]); await a.leeg();
    assert.deepEqual([...new Set(t.binnen)], ['A:1', 'A:2', 'A:3']);
    if (metSlot) assert.equal(t.binnen.length, 3, 'met een slot gaat elk pakket een keer weg');
    assert.equal(a.rij().length, 0); assert.equal(a.vastgelopen().length, 0);
  });
}

test('een verlopen inlog of een drukke server laat alles staan; een oordeel zet apart', async () => {
  const t = toestel(), w = t.tab('A'); w.zaak('A'); t.lijn = false;
  for (const nr of [1, 2]) await w.verstuur({ nr });
  t.lijn = true;
  for (const status of [401, 429, 503]) { t.antwoord = () => ({ status }); await w.leeg(); }
  assert.equal(w.rij().length, 2); assert.equal(w.vastgelopen().length, 0);
  t.antwoord = b => (b.nr === 1 ? { status: 409, body: { error: 'Tafel is al gesloten.' } } : { status: 200 });
  await w.leeg();
  assert.equal(w.vastgelopen()[0].reden, 'Tafel is al gesloten.');
  assert.deepEqual(t.binnen, ['A:2']);
});

test('een serverfout krijgt vijf kansen en blokkeert daarna de rest niet meer', async () => {
  const t = toestel(), w = t.tab('A'); w.zaak('A'); t.lijn = false;
  for (const nr of [1, 2]) await w.verstuur({ nr });
  t.lijn = true; t.antwoord = b => ({ status: b.nr === 1 ? 500 : 200 });
  for (let i = 0; i < 4; i++) await w.leeg();
  assert.equal(w.rij().length, 2);
  await w.leeg();
  assert.deepEqual(t.binnen, ['A:2']); assert.equal(w.vastgelopen().length, 1);
});
