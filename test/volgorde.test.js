/* EEN NIEUWE RONDE ZET GEEN OUDE KEUZE OVER EEN NIEUWERE HEEN (server/db/volgorde.js).

   Wijzigen twee mensen tegelijk hetzelfde veld, dan krijgt de tweede "laad opnieuw".

   Een verzoek dat botst loopt nog een keer (server/db/herkans.js). Bewaart een lid twee keer achter elkaar, dan mag
   het eerste daarbij niet over het tweede heen komen: het laatste blijft staan. Het oudere verzoek krijgt dan het
   antwoord van de botsing, zoals altijd al. Wie niets met elkaar te maken heeft, merkt er niets van.

   Op een echte HTTP-server met de echte opslaglaag; alleen de databaseverbinding is nagespeeld (./lib/verzoekdeur.js).
   De volgorde ligt vast met haltes: een route meldt dat zij er is en wacht tot de toets haar doorlaat. */
'use strict';
const test = require('node:test');
const { EventEmitter } = require('node:events');
const assert = require('node:assert/strict');
const { opzet, save, state } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');
const volgorde = require('../server/db/volgorde');
const overschrijft = require('../server/db/overschrijft');
const vorigeronde = require('../server/db/vorigeronde');
const context = require('../server/db/verzoekcontext');
const { SPOREN } = require('../server/db/verzoekspoor');
const { maakVak } = require('../server/db/verzoekwijziging');
const { wachtOpWaarde } = require('./helper');

function halte(voor) {
  let meld, laatDoor;
  const er = new Promise(k => { meld = k; }), door = new Promise(k => { laatDoor = k; });
  return { er, door, meld, laatDoor, voor: !!voor };
}
const stuur = (w, wie, lijf) => fetch(w.adres + '/api/schrift', { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(wie ? { authorization: 'Bearer ' + wie } : {}) }, body: JSON.stringify(lijf) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));
const stand = () => { const s = herkans.stand(); return [s.gegeven, s.niet.ingehaald || 0]; };
const sinds = voor => stand().map((n, i) => n - voor[i]);   // [nieuwe rondes, keren "ingehaald"]
/* De database wijst de eerste vastlegging af waarin `tekst` staat, zoals zij een botsing afwijst. */
function botstOp(motor, tekst) {
  let keer = 1;
  motor.code = 'PG_REQUEST_CONFLICT';
  motor.faal = w => w.some(x => String(x.waardeJson).includes('"' + tekst + '"')) && keer-- > 0;
}

/* Een schrift per lid: `{ plek, tekst }` bewaart een tekst, `vak` kiest de collectie. `haltes['een 2']` is de halte van
   de tweede keer dat de route voor de tekst "een" loopt: met `voor` houdt zij de route tegen voor die iets leest, anders
   vlak voor het antwoord. `vroeg` legt meteen vast (een vroege stap), `claimIn2` doet dat pas in een nieuwe ronde, en
   `weiger` eindigt in een nee. */
function huis(haltes = {}) {
  const liep = {}, weg = [];
  const routes = (app, stap) => {
    app.use(herkans.terugpunt);
    app.post('/api/schrift', async (req, res) => {
      const { plek, tekst, vak = 'schrift', vroeg, claimIn2, eigenStap, weiger, bon } = req.body, nr = liep[tekst] = (liep[tekst] || 0) + 1;
      const h = haltes[tekst + ' ' + nr], wacht = async () => { h.meld(); await h.door; };
      res.on('close', () => { if (!res.writableFinished) weg.push(tekst + ' ' + nr); });
      if (h && h.voor) await wacht();
      if (eigenStap) (context.huidige().stappen ||= new Set()).add('proef:' + plek);   // zoals een betaling met een sleutel
      if (claimIn2 && nr > 1) await stap('claims', kaart => { kaart[plek] = tekst; });
      if (vroeg) await stap(vak, kaart => { kaart[plek] = tekst; });
      else if (bon) {   // een kassa: een bon erbij, een nummer verder, en de tekst van de knop
        const la = state.db.data.la; la.nummer++; la.bonnen.push({ id: tekst, nummer: la.nummer }); la.laatste = plek; save();
      } else { state.db.data[vak][plek] = tekst; save(); }
      if (h && !h.voor) await wacht();
      if (weiger) return res.status(400).json({ error: 'nee' });
      return res.json({ ok: true, ronde: nr });
    });
  };
  return { liep, weg, routes, basis: { schrift: {}, kaft: {}, claims: {}, la: { nummer: 0, bonnen: [], laatste: '' } } };
}
/* Het huis met zijn server. Zakt een toets halverwege, dan gaan alle haltes open: anders bleef er een verzoek op zijn
   halte staan en sloot de server nooit. */
async function proef(t, haltes, doe) {
  const h = huis(haltes), w = await opzet(t, h.basis, h.routes), voor = stand();
  try { await doe(h, w, voor); } finally { for (const x of Object.values(haltes)) x.laatDoor(); }
}

/* WIE WIJKT. */

test('twee keer bewaren en het tweede is eerder klaar: het laatste blijft staan', t => {
  const haltes = { 'een 1': halte() };
  return proef(t, haltes, async (h, w, voor) => {
    const een = stuur(w, 'anna', { plek: 'a', tekst: 'een' });
    await haltes['een 1'].er;
    const twee = await stuur(w, 'anna', { plek: 'a', tekst: 'twee' });
    haltes['een 1'].laatDoor();
    assert.deepEqual([(await een).status, twee.status, w.bewaard('schrift')], [409, 200, { a: 'twee' }]);
    assert.deepEqual([h.liep, sinds(voor)], [{ een: 2, twee: 1 }, [1, 1]], 'de nieuwe ronde wilde hetzelfde schrijven als toen, over iets nieuws heen');
  });
});

test('ingehaald terwijl het op zijn beurt wachtte: de nieuwe ronde legt niets vast', t => {
  const haltes = { 'ander 2': halte() };
  return proef(t, haltes, async (h, w, voor) => {
    botstOp(w.motor, 'ander');   // een ander lid houdt de baan voor de tweede kans bezet
    const ander = stuur(w, 'bram', { plek: 'b', tekst: 'ander', vak: 'kaft' });
    await haltes['ander 2'].er;
    botstOp(w.motor, 'een');
    const een = stuur(w, 'anna', { plek: 'a', tekst: 'een' });
    await wachtOpWaarde(() => herkans.stand().wachtend === 1, { wat: 'het eerste verzoek wacht op zijn beurt' });
    const twee = await stuur(w, 'anna', { plek: 'a', tekst: 'twee' });
    haltes['ander 2'].laatDoor();
    assert.deepEqual([(await een).status, twee.status, (await ander).status, w.bewaard('schrift')], [409, 200, 200, { a: 'twee' }]);
    assert.deepEqual([h.liep, sinds(voor)], [{ ander: 2, een: 2, twee: 1 }, [2, 1]]);
  });
});

test('ingehaald terwijl de nieuwe ronde al liep: zij legt niets meer vast', t => {
  const haltes = { 'een 2': halte(true) };
  return proef(t, haltes, async (h, w, voor) => {
    botstOp(w.motor, 'een');
    const een = stuur(w, 'anna', { plek: 'a', tekst: 'een' });
    await haltes['een 2'].er;
    const twee = await stuur(w, 'anna', { plek: 'a', tekst: 'twee' });
    haltes['een 2'].laatDoor();   // de nieuwe ronde leest nu "twee" en zet er "een" overheen: de opslag zelf ziet daar geen botsing in
    assert.deepEqual([(await een).status, twee.status, w.bewaard('schrift')], [409, 200, { a: 'twee' }]);
    assert.deepEqual([h.liep, sinds(voor)], [{ een: 2, twee: 1 }, [1, 1]]);
  });
});

test('een ingehaalde nieuwe ronde zet ook geen vroege stap meer', t => {
  const haltes = { 'een 2': halte(true) };
  return proef(t, haltes, async (h, w, voor) => {
    botstOp(w.motor, 'een');
    const een = stuur(w, 'anna', { plek: 'a', tekst: 'een', claimIn2: true });
    await haltes['een 2'].er;
    const twee = await stuur(w, 'anna', { plek: 'a', tekst: 'twee' });
    haltes['een 2'].laatDoor();
    assert.deepEqual([(await een).status, twee.status, w.bewaard('schrift'), w.bewaard('claims')], [409, 200, { a: 'twee' }, {}]);
    assert.deepEqual(sinds(voor), [1, 1]);
  });
});

test('ook wat het latere verzoek halverwege al vastlegde, telt', t => {
  const haltes = { 'een 2': halte(true), 'twee 1': halte() };
  return proef(t, haltes, async (h, w, voor) => {
    botstOp(w.motor, 'een');
    const een = stuur(w, 'anna', { plek: 'a', tekst: 'een' });
    await haltes['een 2'].er;
    const twee = stuur(w, 'anna', { plek: 'a', tekst: 'twee', vroeg: true });
    await haltes['twee 1'].er;   // "twee" ligt vast, het verzoek zelf is nog bezig
    haltes['een 2'].laatDoor();
    const eerste = (await een).status;
    haltes['twee 1'].laatDoor();
    assert.deepEqual([eerste, (await twee).status, w.bewaard('schrift'), sinds(voor)], [409, 200, { a: 'twee' }, [1, 1]]);
  });
});

/* WIE GEWOON DOORGAAT. In elk geval botst "een" eerst, en komt het andere verzoek erdoor terwijl de nieuwe ronde loopt. */

/* TWEE MENSEN, HETZELFDE VELD: de tweede krijgt "laad opnieuw" (besluit van de eigenaar, 30 december 2026). */
for (const [naam, een_, twee_] of [['twee leden', 'anna', 'bram'], ['twee verzoeken zonder legitimatie', null, null]])
  test(naam + ' die tegelijk hetzelfde veld wijzigen: de tweede krijgt de botsing, de keuze van de eerste blijft', t => {
    const haltes = { 'een 1': halte() };
    return proef(t, haltes, async (h, w, voor) => {
      const een = stuur(w, een_, { plek: 'a', tekst: 'een' });
      await haltes['een 1'].er;
      const twee = await stuur(w, twee_, { plek: 'a', tekst: 'twee' });
      haltes['een 1'].laatDoor();
      const laatste = await een;
      assert.deepEqual([laatste.status, twee.status, w.bewaard('schrift'), sinds(voor)], [409, 200, { a: 'twee' }, [1, 1]]);
      assert.match(laatste.body.error, /laad opnieuw/i);
      assert.equal((await stuur(w, een_, { plek: 'a', tekst: 'drie' })).status, 200, 'wie daarna opnieuw bewaart, mag dat');
      assert.equal(vorigeronde.bezet(), 0, 'wat bewaard was om te vergelijken is weg');
    });
  });

/* Een betaling die vastligt wordt afgemaakt, ook als een ander intussen hetzelfde veld koos. */
test('ligt er al een stap vast, dan maakt het verzoek zijn werk af', t => {
  const haltes = { 'een 2': halte(true) };
  return proef(t, haltes, async (h, w, voor) => {
    botstOp(w.motor, 'een');
    const een = stuur(w, 'anna', { plek: 'a', tekst: 'een', claimIn2: true });
    await haltes['een 2'].er;
    const twee = await stuur(w, 'bram', { plek: 'a', tekst: 'twee' });
    haltes['een 2'].laatDoor();
    assert.deepEqual([(await een).status, twee.status, w.bewaard('claims')], [200, 200, { a: 'een' }]);
    assert.equal(w.bewaard('schrift').a, 'een');
  });
});

test('ook als hetzelfde lid intussen iets anders koos', t => {
  const haltes = { 'een 2': halte(true) };
  return proef(t, haltes, async (h, w) => {
    botstOp(w.motor, 'een');
    const een = stuur(w, 'anna', { plek: 'a', tekst: 'een', eigenStap: true });
    await haltes['een 2'].er;
    const twee = stuur(w, 'anna', { plek: 'a', tekst: 'twee' });
    await twee;
    haltes['een 2'].laatDoor();
    assert.deepEqual([(await een).status, (await twee).status, w.bewaard('schrift').a], [200, 200, 'een']);
  });
});

/* De telefoon valt weg terwijl de nieuwe ronde loopt. Die loopt door, en mag ook dan niets overschrijven. */
test('een klant die wegvalt, zet geen oude keuze over die van een ander heen', t => {
  const haltes = { 'een 2': halte(true) };
  return proef(t, haltes, async (h, w, voor) => {
    botstOp(w.motor, 'een');
    const weg = new AbortController();
    const een = fetch(w.adres + '/api/schrift', { method: 'POST', signal: weg.signal, headers: { 'Content-Type': 'application/json', authorization: 'Bearer anna' },
      body: JSON.stringify({ plek: 'a', tekst: 'een' }) }).catch(() => null);
    await haltes['een 2'].er;
    assert.equal((await stuur(w, 'bram', { plek: 'a', tekst: 'twee' })).status, 200);
    weg.abort(); await een;
    await wachtOpWaarde(() => h.weg.includes('een 2'), { wat: 'de server die ziet dat de klant weg is' });
    haltes['een 2'].laatDoor();
    await wachtOpWaarde(() => sinds(voor)[1] === 1, { wat: 'de ronde die wijkt' });
    assert.deepEqual([w.bewaard('schrift'), vorigeronde.bezet()], [{ a: 'twee' }, 0]);
  });
});

/* Vrijwel tegelijk en zonder legitimatie, maar elk een eigen veld. */
test('twee verzoeken zonder legitimatie met elk een eigen veld hinderen elkaar niet', t => {
  const haltes = { 'een 1': halte() };
  return proef(t, haltes, async (h, w, voor) => {
    const een = stuur(w, null, { plek: 'a', tekst: 'een' });
    await haltes['een 1'].er;
    botstOp(w.motor, 'een');
    const twee = await stuur(w, null, { plek: 'b', tekst: 'twee' });
    haltes['een 1'].laatDoor();
    assert.deepEqual([(await een).status, twee.status, w.bewaard('schrift'), sinds(voor)], [200, 200, { a: 'een', b: 'twee' }, [1, 0]]);
  });
});

const gaatDoor = (naam, ander, verwacht, wie = 'anna') => test(naam, t => {
  const haltes = { 'een 2': halte(true) };
  return proef(t, haltes, async (h, w, voor) => {
    botstOp(w.motor, 'een');
    const een = stuur(w, 'anna', { plek: 'a', tekst: 'een' });
    await haltes['een 2'].er;
    const twee = await stuur(w, wie, ander);
    haltes['een 2'].laatDoor();
    assert.deepEqual([(await een).status, twee.status, w.bewaard('schrift'), w.bewaard('kaft'), sinds(voor)], [200, ...verwacht, [1, 0]]);
  });
});
gaatDoor('een ander lid dat later kwam en in hetzelfde schrift bewaart, houdt niemand tegen', { plek: 'b', tekst: 'twee' }, [200, { a: 'een', b: 'twee' }, {}], 'bram');
gaatDoor('hetzelfde lid dat later iets anders bewaart, houdt zijn eerdere verzoek niet tegen', { plek: 'a', tekst: 'twee', vak: 'kaft' }, [200, { a: 'een' }, { a: 'twee' }]);
gaatDoor('een later verzoek dat zelf geweigerd wordt, legde niets vast en telt niet', { plek: 'a', tekst: 'twee', weiger: true }, [400, { a: 'een' }, {}]);

test('een verzoek dat EERDER kwam en later vastlegt, houdt de nieuwe ronde niet tegen', t => {
  const haltes = { 'nul 1': halte(), 'een 2': halte(true) };
  return proef(t, haltes, async (h, w, voor) => {
    const nul = stuur(w, 'anna', { plek: 'n', tekst: 'nul' });
    await haltes['nul 1'].er;
    botstOp(w.motor, 'een');
    const een = stuur(w, 'anna', { plek: 'a', tekst: 'een' });
    await haltes['een 2'].er;
    haltes['nul 1'].laatDoor();
    const eerder = (await nul).status;
    haltes['een 2'].laatDoor();
    assert.deepEqual([eerder, (await een).status, w.bewaard('schrift'), sinds(voor)], [200, 200, { n: 'nul', a: 'een' }, [1, 0]]);
  });
});

/* Twee bonnen kort na elkaar op dezelfde kassa: de eerste botst en slaat daarna gewoon aan. */
test('twee bonnen van een kassa staan er allebei, ook als de eerste moet overlopen', t => {
  const haltes = { 'een 1': halte() };
  return proef(t, haltes, async (h, w, voor) => {
    botstOp(w.motor, 'een');
    const een = stuur(w, 'kassa', { plek: 'knop', tekst: 'een', bon: true });
    await haltes['een 1'].er;
    const twee = await stuur(w, 'kassa', { plek: 'knop', tekst: 'twee', bon: true });
    haltes['een 1'].laatDoor();
    assert.deepEqual([(await een).status, twee.status, sinds(voor)], [200, 200, [1, 0]]);
    assert.deepEqual(w.bewaard('la'), { nummer: 2, bonnen: [{ id: 'twee', nummer: 1 }, { id: 'een', nummer: 2 }], laatste: 'knop' });
  });
});
/* Ook als de tweede bon pas binnenkomt terwijl de eerste al opnieuw loopt. */
test('twee bonnen van een kassa staan er allebei, ook als de tweede later binnenkwam', t => {
  const haltes = { 'een 2': halte(true) };
  return proef(t, haltes, async (h, w, voor) => {
    botstOp(w.motor, 'een');
    const een = stuur(w, 'kassa', { plek: 'knop', tekst: 'een', bon: true });
    await haltes['een 2'].er;
    const twee = await stuur(w, 'kassa', { plek: 'knop', tekst: 'twee', bon: true });
    haltes['een 2'].laatDoor();
    assert.deepEqual([(await een).status, twee.status, w.bewaard('la').bonnen.length, sinds(voor)], [200, 200, 2, [1, 0]]);
  });
});

/* WAT IS OVERSCHRIJVEN? Vier standen: wat hij las, wat hij schreef, wat hij nu leest, wat hij nu schrijft. */
test('alleen een oude keuze over een nieuwere telt als overschrijven', () => {
  const o = overschrijft.overschrijft;
  const ja = [
    ['dezelfde tekst over een nieuwere', { a: '' }, { a: 'oud' }, { a: 'nieuw' }, { a: 'oud' }],
    ['ook een getal dat iemand koos', { prijs: 9 }, { prijs: 10 }, { prijs: 12 }, { prijs: 10 }],
    ['een veld dat er net kwam, weer weg', { a: 1 }, { a: 1 }, { a: 1, b: 2 }, { a: 1 }],
    ['een veld van een rij die er net kwam', {}, { r: { x: 'oud' } }, { r: { x: 'nieuw', y: 1 } }, { r: { x: 'oud', y: 1 } }],
    ['een hele lijst zonder wat er net bij kwam', ['a'], ['a', 'oud'], ['a', 'nieuw'], ['a', 'oud']],
    ['een lijst waarin terugkomt wat er net af ging', ['a', 'b'], ['a', 'b', 'c'], ['a'], ['a', 'b', 'c']],
    ['een lijst die leeg gemaakt wordt terwijl er net iets bij kwam', ['a'], [], ['a', 'nieuw'], []],
    ['een rij zonder id, terug naar de oude keuze', [{ m: 'M', p: 9 }], [{ m: 'M', p: 10 }], [{ p: 12, m: 'M' }], [{ p: 10, m: 'M' }]],
    ['een lijst met rijen zonder de rij die er net bij kwam', [{ id: 1 }], [{ id: 1 }, { id: 2 }], [{ id: 1 }, { id: 3 }], [{ id: 1 }, { id: 2 }]],
    ['een rij in een lijst, terug naar de oude keuze', [{ id: 1, s: 'open' }], [{ id: 1, s: 'bezig' }], [{ id: 1, s: 'klaar' }], [{ id: 1, s: 'bezig' }]],
    ['een lijst die er de vorige keer nog niet was', { l: null }, { l: ['oud'] }, { l: ['nieuw'] }, { l: ['oud'] }],
    ['een veld dat er net af ging, weer terug', { a: 1, b: 2 }, { a: 5, b: 2 }, { a: 1 }, { a: 5, b: 2 }],
    ['een rij die er net af ging, weer terug', [{ id: 1 }, { id: 2 }], [{ id: 1 }, { id: 2 }, { id: 3 }], [{ id: 1 }], [{ id: 1 }, { id: 2 }, { id: 3 }]]
  ], nee = [
    ['niemand kwam ertussen', { a: '' }, { a: 'oud' }, { a: '' }, { a: 'oud' }],
    ['hij schrijft niets', { a: '' }, { a: 'oud' }, { a: 'nieuw' }, { a: 'nieuw' }],
    ['een teller telt verder', { n: 1 }, { n: 2 }, { n: 2 }, { n: 3 }],
    ['ieder een eigen veld', { a: 1, b: 1 }, { a: 2, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 2 }],
    ['een regel erbij in een lijst', ['a'], ['a', 'oud'], ['a', 'nieuw'], ['a', 'nieuw', 'oud']],
    ['een rij erbij in een lijst met rijen', [{ id: 1 }], [{ id: 1 }, { id: 2 }], [{ id: 1 }, { id: 3 }], [{ id: 1 }, { id: 3 }, { id: 2 }]],
    ['ieder een eigen veld van dezelfde rij in een lijst', [{ id: 1, a: 1, b: 1 }], [{ id: 1, a: 2, b: 1 }], [{ id: 1, a: 1, b: 2 }], [{ id: 1, a: 2, b: 2 }]],
    ['wat hij zelf weghaalt, terwijl er iets bij kwam', ['a', 'b'], ['a'], ['a', 'b', 'c'], ['a', 'c']],
    ['een voorraad zonder id die weer een zakt', [{ m: 'S', n: 5 }, { m: 'M', n: 10 }], [{ m: 'S', n: 5 }, { m: 'M', n: 9 }], [{ m: 'S', n: 5 }, { n: 9, m: 'M' }], [{ m: 'S', n: 5 }, { m: 'M', n: 8 }]],
    ['een voorraad zonder id die na een verkoop weer op tien komt', [{ n: 10 }], [{ n: 11 }], [{ n: 9 }], [{ n: 10 }]],
    ['wat er al af was, blijft eraf', ['a', 'b'], ['a', 'b', 'c'], ['a'], ['a', 'c']]
  ];
  for (const [naam, ...v] of ja) assert.equal(o(...v), true, naam);
  for (const [naam, ...v] of nee) assert.equal(o(...v), false, naam);
  const w = (basis, waarde) => ({ basisJson: basis && JSON.stringify(basis), waardeJson: waarde && JSON.stringify(waarde) });
  assert.equal(overschrijft(w({ a: '' }, { a: 'oud' }), w({ a: 'nieuw' }, { a: 'oud' })), true);
  assert.equal(overschrijft(w(null, { a: 'oud' }), w({ a: 'nieuw' }, { a: 'oud' })), true, 'de collectie was er nog niet');
});

/* DE REGEL ZELF, zonder server. Een verzoek is hier een object dat is aangekomen; `nu` is de tijd die de toets opgeeft. */

const kwam = (wie, extra) => { const req = { headers: wie ? { authorization: 'Bearer ' + wie } : {}, ip: '10.0.0.1', path: '/api/x', ...extra }; volgorde.komtAan(req); return req; };
const in_ = (...namen) => namen.map(sleutel => ({ sleutel }));
const ingehaald = (req, wijzigingen, ctx) => volgorde.ingehaald({ req, ctx: { req, ...ctx } }, wijzigingen);

test('de afzender is de legitimatie van het verzoek, gehasht; zonder legitimatie is er geen afzender', () => {
  const a = volgorde.afzender, kop = authorization => ({ headers: { authorization }, ip: '10.0.0.1', path: '/api/x' });
  assert.equal(a(kop('Bearer geheim-token')), a({ ...kop('Bearer geheim-token'), ip: '10.9.9.9', path: '/api/y' }), 'dezelfde legitimatie is dezelfde afzender, waar hij ook vandaan komt');
  assert.notEqual(a(kop('Bearer geheim-token')), a(kop('Bearer ander-token')));
  assert.match(a(kop('Bearer geheim-token')), /^[0-9a-f]{32}$/, 'er staat geen token in het geheugen');
  assert.equal(a({ headers: { cookie: 'sessie=1' } }), a({ headers: { cookie: 'sessie=1' }, ip: '10.0.0.2' }));
  assert.notEqual(a({ headers: { cookie: 'sessie=1' } }), a({ headers: { cookie: 'sessie=2' } }));
  assert.equal(a({ headers: {}, body: { token: 'gast-1' }, ip: '10.0.0.1' }), a({ headers: {}, body: { token: 'gast-1' }, ip: '10.0.0.2' }));
  assert.notEqual(a({ headers: {}, body: { token: 'gast-1' } }), a({ headers: {}, body: { token: 'gast-2' } }));
  assert.deepEqual([a({ headers: {}, ip: '10.0.0.1', path: '/api/x' }), a({ headers: {}, body: { token: 7 } }), a({}), a({ headers: { authorization: '' } })],
    [null, null, null, null], 'een adres is geen mens, en een token dat geen tekst is telt niet');
  /* en wie geen afzender heeft, doet nergens mee: hij haalt niemand in en wordt niet ingehaald */
  const oud = kwam(null), nieuw = kwam(null);
  volgorde.legdeVast({ req: nieuw }, in_('schrift'), false, 5e8);
  assert.equal(ingehaald(oud, in_('schrift')), false);
  assert.equal(ingehaald(oud, in_('schrift')), false, 'ook een tweede keer gevraagd niet');
});

test('de logboeken tellen niet mee, en het zijn dezelfde als die van het spoor', () => {
  assert.deepEqual([...volgorde.LOGBOEK].sort(), [...SPOREN].sort());
  const oud = kwam('lid-log'), nieuw = kwam('lid-log');
  volgorde.legdeVast({ req: nieuw }, in_(...SPOREN));
  assert.equal(ingehaald(oud, in_(...SPOREN, 'schrift')), false, 'een regel in het logboek verdringt niets');
  volgorde.legdeVast({ req: nieuw }, in_('schrift'));
  assert.equal(ingehaald(oud, in_(...SPOREN)), true, 'wat het verzoek eerder wilde schrijven, telt nog');
});

test('het telt per collectie, per afzender en alleen voor wie eerder kwam', () => {
  const oud = kwam('lid-1'), nieuw = kwam('lid-1'), vreemd = kwam('lid-2'), later = kwam('lid-1');
  volgorde.legdeVast({ req: nieuw }, in_('schrift'));
  assert.equal(ingehaald(oud, in_('kaft')), false, 'een andere collectie');
  assert.equal(ingehaald(vreemd, in_('schrift')), false, 'een andere afzender');
  assert.equal(ingehaald(later, in_('schrift')), false, 'wie later kwam dan de vastlegging');
  assert.equal(ingehaald(nieuw, in_('schrift')), false, 'het verzoek zelf');
  assert.equal(ingehaald(oud, in_('schrift')), true);
  volgorde.legdeVast({ req: oud }, in_('schrift'));
  assert.equal(ingehaald(nieuw, in_('schrift')), false, 'een ouder verzoek dat daarna vastlegt, haalt het nieuwere niet in');
  assert.equal(ingehaald(oud, in_('schrift')), true, 'en het nieuwste nummer blijft staan');
});

test('een accountwijziging en wat het verzoek vroeg vastlegde tellen als collectie', () => {
  const oud = kwam('lid-3'), nieuw = kwam('lid-3'), metWerk = { deelnemers: new Map([['accounts', { fase: 'open', heeftWerk: () => true }]]) };
  volgorde.legdeVast({ req: nieuw }, [], true);
  assert.equal(ingehaald(oud, []), false, 'het oudere verzoek raakt geen account');
  assert.equal(ingehaald(kwam('lid-3'), [], metWerk), false, 'wie later kwam');
  assert.equal(ingehaald(oud, [], metWerk), true);
  const eerder = kwam('lid-4'), vroeg = kwam('lid-4');
  volgorde.legdeVast({ req: vroeg, gezet: new Set(['wallets']) });
  assert.equal(ingehaald(eerder, in_('orders')), false);
  assert.equal(ingehaald(eerder, [], { gezet: new Set(['wallets']) }), true, 'een vroege stap in dezelfde collectie');
});

test('een verzoek dat niet langs de grens kwam of geen verzoek heeft, doet niet mee', () => {
  const oud = kwam('lid-5'), los = { headers: { authorization: 'Bearer lid-5' } };
  assert.doesNotThrow(() => { volgorde.legdeVast(null); volgorde.legdeVast({ req: null }, in_('schrift')); volgorde.legdeVast({ req: los }, in_('schrift')); });
  assert.equal(ingehaald(oud, in_('schrift')), false);
  assert.equal(volgorde.ingehaald({ req: los, ctx: { req: los } }, in_('schrift')), false);
  assert.equal(volgorde.ingehaald(null), false);
  const nieuw = kwam('lid-5');
  volgorde.komtAan(oud);   // een tweede keer aankomen geeft geen nieuw nummer
  volgorde.legdeVast({ req: nieuw }, in_('schrift'));
  assert.equal(ingehaald(oud, in_('schrift')), true);
  assert.equal(volgorde.rondeIngehaald({ req: oud }, in_('schrift')), false, 'alleen een nieuwe ronde wordt hierop gekeurd');
  const ronde = { req: oud }; oud[Symbol.for('rtg.ronde')] = ronde;
  assert.equal(volgorde.rondeIngehaald(ronde, in_('schrift')), true);
  assert.equal(volgorde.rondeIngehaald({ req: oud }, in_('schrift')), false, 'een ronde die al is verlaten ook niet');
  assert.deepEqual([volgorde.botsing().code, volgorde.botsing().ingehaald], ['PG_REQUEST_CONFLICT', true]);
});

/* Een context die in het schrift `a` op "oud" zette. Met `leeg` staat er niets klaar. */
function nepCtx(leeg) {
  const vak = maakVak('schrift', true, { a: '' });
  if (!leeg) vak.waarde.a = 'oud';
  return { opslaan: true, vakken: new Map([['schrift', vak]]) };
}
/* Voor een vroege stap: is het latere verzoek van dezelfde afzender al gezien toen dit verzoek botste, dan is er te
   vergelijken. Kwam het pas daarna, dan zet dit verzoek geen stap meer. */
test('een vroege stap mag alleen als het latere verzoek er bij de botsing al was', () => {
  let n = 0;
  /* `ander` komt binnen na `oud`; daarna botst `oud`, en pas dan legt een derde verzoek van dezelfde afzender iets vast. */
  const magStap = (ander, eerst = () => {}) => {
    const wie = 'lid-w' + ++n, oud = kwam(wie);
    const res = new EventEmitter(), req = { headers: { authorization: 'Bearer ' + (ander.wie || wie) }, method: ander.method || 'POST' };
    volgorde.komtAan(req, res); eerst(req, res);
    assert.equal(volgorde.wijkt({ req: oud, ctx: nepCtx() }, {}), false, 'de nieuwe ronde mag het proberen');
    volgorde.legdeVast({ req: kwam(wie) }, in_('schrift'));
    res.emit('close');
    const ronde = { req: oud }; oud[Symbol.for('rtg.ronde')] = ronde;
    assert.equal(volgorde.rondeIngehaald(ronde, []), false, 'zonder stap telt alleen wat hij schrijft');
    return !volgorde.rondeIngehaald(ronde, [], true);
  };
  assert.equal(magStap({}), true, 'er liep een later verzoek');
  assert.equal(magStap({}, (_req, res) => res.emit('close')), false, 'dat was al klaar zonder iets vast te leggen');
  assert.equal(magStap({ wie: 'iemand-anders' }), false, 'het was van een ander');
  assert.equal(magStap({ method: 'GET' }), false, 'het las alleen');
  assert.equal(magStap({}, (req, res) => { volgorde.legdeVast({ req }, in_('schrift')); res.emit('close'); }), true, 'al klaar, en het legde iets vast');
  assert.equal(volgorde.wijkt({ req: kwam('lid-w'), ctx: nepCtx() }, volgorde.botsing()), true, 'een ronde die ervoor geweigerd is, komt niet terug');
});

test('wat bewaard is om te vergelijken heeft een grens, en een lijst waar alleen iets bij komt neemt geen plek in', () => {
  const { bewaar, laatGaan, verdringt, alleenErbij, bezet } = vorigeronde, begin = bezet();
  const w = (basis, waarde, sleutel = 'x') => ({ sleutel, basisJson: basis && JSON.stringify(basis), waardeJson: waarde && JSON.stringify(waarde) });
  const a = { id: 1 }, b = { id: 2 };
  assert.deepEqual([w([a], [a, b]), w([a], [b, a]), w([], [a])].map(alleenErbij), [true, true, true]);
  assert.deepEqual([w([a], [b]), w([a, b], [a]), w([a], [{ id: 1, s: 1 }, b]), w({ a: 1 }, { a: 1, b: 2 }), w(null, [a]), w([a], null)].map(alleenErbij), Array(6).fill(false));
  const lijst = bewaar([w([a], [a, b])]);
  assert.equal(bezet(), begin);
  assert.equal(verdringt(lijst, w([a, b], [{ id: 1, s: 'x' }, b])), false);
  const kaart = w({ a: '' }, { a: 'oud' }), maat = kaart.basisJson.length + kaart.waardeJson.length;
  const v = bewaar([kaart], null, begin + maat);
  assert.equal(bezet(), begin + maat);
  assert.equal(bewaar([kaart], null, begin + maat), null, 'vol: dan is het nee');
  assert.equal(verdringt(v, w({ a: 'nieuw' }, { a: 'oud' })), true);
  assert.equal(verdringt(v, w({ a: '' }, { a: 'oud' })), false, 'niemand kwam ertussen');
  assert.equal(verdringt(v, w({ a: 'nieuw' }, { a: 'oud' }, 'y')), false, 'een collectie die er toen niet bij was');
  /* kwam er de vorige keer alleen iets bij en is er nu een rij van een ander weg, dan komt de hele lijst uit het verzoek */
  const c = { id: 3 };
  assert.equal(verdringt(lijst, w([a, c], [a, b])), true);
  assert.equal(verdringt(lijst, w([a, c], [a, c, b])), false);
  /* een collectie waar de laatste ronde niet aan toe kwam, houdt wat er toen stond; een die er wel was, krijgt de nieuwe */
  const twee = bewaar([w({ b: 1 }, { b: 2 }, 'y')], v);
  assert.deepEqual([verdringt(twee, w({ a: 'nieuw' }, { a: 'oud' })), verdringt(twee, w({ b: 5 }, { b: 2 }, 'y')), v.maat, bezet() - begin], [true, true, 0, maat + 14]);
  const drie = bewaar([w({ a: 'nieuw' }, { a: 'anders' })], twee);
  assert.equal(verdringt(drie, w({ a: 'nieuwst' }, { a: 'oud' })), false);
  laatGaan(drie); laatGaan(drie); laatGaan(v); laatGaan(null); laatGaan(lijst);
  assert.equal(bezet(), begin, 'twee keer weggooien telt een keer');
});

test('een ronde vervangt de vorige, na de uitkomst blijft er niets staan, en zonder plek komt er geen nieuwe ronde', () => {
  const { bezet, bewaar, laatGaan, MAX_TEKENS } = vorigeronde, begin = bezet(), res = new EventEmitter();
  const req = { headers: {}, method: 'POST' };
  volgorde.komtAan(req, res);
  assert.equal(volgorde.wijkt({ req, ctx: nepCtx() }, {}), false);
  const een = bezet() - begin;
  assert.ok(een > 0);
  volgorde.wijkt({ req, ctx: nepCtx() }, {});
  assert.equal(bezet() - begin, een, 'de oude ronde maakt plek voor de nieuwe');
  const vol = bewaar([{ sleutel: 'groot', basisJson: 'x'.repeat(MAX_TEKENS - bezet()), waardeJson: null }]);
  const ander = { headers: {}, method: 'POST' };
  volgorde.komtAan(ander, new EventEmitter());
  assert.equal(volgorde.wijkt({ req: ander, ctx: nepCtx() }, {}), true, 'er is geen plek om te vergelijken: dan is het nee');
  assert.equal(volgorde.wijkt({ req: ander, ctx: { ...nepCtx(), stappen: new Set(['betaling']) } }, {}), false, 'behalve voor wie een betaling heeft af te maken');
  laatGaan(vol);
  res.emit('close');
  assert.equal(bezet() - begin, een, 'de klant is weg, maar zijn ronde loopt nog');
  volgorde.klaar(req); volgorde.klaar(req); volgorde.klaar({});
  assert.equal(bezet(), begin);
});

/* Een ronde kan zelf ook weer botsen, voordat zij bij haar eigen keuring kwam. */
test('botst een ronde die al over een nieuwere keuze heen ging, dan komt er geen volgende; na een betaling of bij een wissing wel', () => {
  const over = () => { const vak = maakVak('schrift', true, { a: 'nieuw' }); vak.waarde.a = 'oud'; return { opslaan: true, vakken: new Map([['schrift', vak]]) }; };
  const metWerk = new Map([['accounts', { fase: 'open', heeftWerk: () => true }]]), betaald = { stappen: new Set(['betaling']) };
  for (const [ctx, verwacht] of [[over(), true], [{ ...over(), ...betaald }, false], [{ ...over(), wissing: { key: 'k' } }, false]]) {
    const req = kwam('lid-r');
    assert.equal(volgorde.wijkt({ req, ctx: nepCtx() }, {}), false);
    assert.equal(volgorde.wijkt({ req, ctx }, {}), verwacht);
    volgorde.klaar(req);
  }
  const oud = kwam('lid-ra');
  volgorde.legdeVast({ req: kwam('lid-ra') }, [], true);
  assert.equal(volgorde.wijkt({ req: oud, ctx: { ...nepCtx(), deelnemers: metWerk, ...betaald } }, {}), false);
  volgorde.klaar(oud);
});

test('elke collectie wordt met zichzelf vergeleken; een die er de vorige keer niet bij was, las wat er nu staat', () => {
  const oud = kwam('lid-c');
  volgorde.legdeVast({ req: kwam('lid-c') }, in_('schrift', 'kaft'));
  assert.equal(volgorde.wijkt({ req: oud, ctx: nepCtx() }, {}), false);
  const ronde = { req: oud }; oud[Symbol.for('rtg.ronde')] = ronde;
  const w = (sleutel, was, wordt) => ({ sleutel, basisJson: JSON.stringify({ a: was }), waardeJson: JSON.stringify({ a: wordt }) });
  assert.equal(volgorde.rondeIngehaald(ronde, [w('kaft', 'nieuw', 'oud')]), false);
  assert.equal(volgorde.rondeIngehaald(ronde, [w('schrift', 'nieuw', 'oud')]), true);
  ronde.wissing = { key: 'k' };
  assert.equal(volgorde.rondeIngehaald(ronde, [w('schrift', 'nieuw', 'oud')]), false, 'een wissing gaat altijd door');
});

test('een accountwijziging is niet te vergelijken, en blijft dus een nee', () => {
  const metWerk = new Map([['accounts', { fase: 'open', heeftWerk: () => true }]]);
  const oud = kwam('lid-acc');
  volgorde.legdeVast({ req: kwam('lid-acc') }, in_('schrift'), true);
  assert.equal(volgorde.wijkt({ req: oud, ctx: nepCtx() }, {}), false, 'alleen het schrift: te vergelijken');
  assert.equal(volgorde.wijkt({ req: oud, ctx: { ...nepCtx(), deelnemers: metWerk } }, {}), true);
  const ronde = { ...nepCtx(true), req: oud, deelnemers: metWerk }; oud[Symbol.for('rtg.ronde')] = ronde;
  assert.equal(volgorde.rondeIngehaald(ronde, []), true);
});

/* Als laatste: deze toetsen geven zelf een tijd op, ver na die van de toetsen hierboven. */

test('na twee minuten telt een vastlegging niet meer', () => {
  const T = 1e9, oud = kwam('lid-6'), nieuw = kwam('lid-6');
  volgorde.legdeVast({ req: nieuw }, in_('schrift'), false, T);
  volgorde.legdeVast({ req: kwam('lid-7') }, in_('schrift'), false, T + volgorde.HOUD_MS - 1);
  assert.equal(ingehaald(oud, in_('schrift')), true, 'vlak voor het einde nog wel');
  volgorde.legdeVast({ req: kwam('lid-8') }, in_('schrift'), false, T + volgorde.HOUD_MS);
  assert.equal(ingehaald(oud, in_('schrift')), false);
  assert.equal(volgorde.HOUD_MS, 120000);
});

test('het geheugen is begrensd: bij te veel afzenders gaat wie het langst niets vastlegde', () => {
  const T = 2e9, schrift = in_('schrift'), kaft = in_('kaft');
  const trouwOud = kwam('lid-10'), oud = kwam('lid-9');
  volgorde.legdeVast({ req: kwam('lid-10') }, kaft, false, T);
  volgorde.legdeVast({ req: kwam('lid-9') }, schrift, false, T);
  for (let i = 2; i < volgorde.MAX; i++) volgorde.legdeVast({ req: kwam('veel-' + i) }, schrift, false, T);
  volgorde.legdeVast({ req: kwam('alleen-logboek') }, in_('apiSpoor'), false, T);   // wie niets vastlegde, neemt geen plek in
  assert.deepEqual([ingehaald(trouwOud, kaft), ingehaald(oud, schrift)], [true, true], 'precies vol: alles staat er nog');
  volgorde.legdeVast({ req: kwam('lid-10') }, kaft, false, T);   // lid-10 legt weer iets vast en is daarmee de jongste
  volgorde.legdeVast({ req: kwam('veel-' + volgorde.MAX) }, schrift, false, T);
  assert.deepEqual([ingehaald(trouwOud, kaft), ingehaald(oud, schrift)], [true, false], 'lid-9 legde het langst niets vast');
  assert.equal(volgorde.MAX, 50000);
});

/* Splitsen, samenvoegen, alles wissen: het verzoek noemt alleen WAT het doet, en haalt weg wat er nu staat. */
test('een rij die een ander erbij zette, is alleen verdrongen als het verzoek zelf een lijst meebracht', () => {
  const { overschrijft, metLijst } = require('../server/db/overschrijft');
  const a = { id: 'a' }, b = { id: 'b' };
  for (const [las, schreef, leest, schrijft] of [[[a], [], [a, b], []], [{ a }, {}, { a, b }, {}], [['x'], [], ['x', 'y'], []]]) {
    assert.equal(overschrijft(las, schreef, leest, schrijft, false), false);
    assert.equal(overschrijft(las, schreef, leest, schrijft, true), true);
  }
  // een ander veld telt ook zonder lijst, en een rij die de ander weghaalde komt niet stil terug
  assert.equal(overschrijft([{ id: 'a', p: 1 }], [{ id: 'a', p: 2 }], [{ id: 'a', p: 3 }], [{ id: 'a', p: 2 }], false), true);
  assert.equal(overschrijft(['x', 'z'], ['z', 'x'], ['z'], ['z', 'x'], false), true);
  assert.deepEqual([{ id: 1, n: 'x' }, {}, { l: [] }, { k: {} }, { t: ' [1]' }, { t: '{"a":1}' }, undefined, null, []].map(metLijst),
    [false, false, true, true, true, true, true, true, true]);
});
test('de regel kijkt in het lijf van het verzoek zelf', () => {
  const rij = [{ id: 'a' }], twee = [{ id: 'a' }, { id: 'b' }];
  for (const [body, verwacht] of [[{ id: 'a' }, false], [{ rijen: [] }, true], [undefined, true]]) {
    const req = kwam('lid-lijst'); req.body = body;
    const ctx = { opslaan: true, req, vakken: new Map([['bak', (() => { const v = maakVak('bak', true, rij); v.waarde.length = 0; return v; })()]]) };
    assert.equal(volgorde.wijkt({ req, ctx }, {}), false);
    const ronde = { req }; req[Symbol.for('rtg.ronde')] = ronde;
    assert.equal(volgorde.rondeIngehaald(ronde, [{ sleutel: 'bak', basisBestaat: true, basisJson: JSON.stringify(twee), waardeBestaat: true, waardeJson: '[]' }]), verwacht);
    volgorde.klaar(req);
  }
});
test('kwam er eerst alleen een rij bij en is er nu een weg, dan telt dat alleen met een lijst uit het verzoek', () => {
  const ronde = require('../server/db/vorigeronde'), a = '[{"id":"a"}]', ab = '[{"id":"a"},{"id":"b"}]';
  const v = ronde.bewaar([{ sleutel: 'x', basisJson: a, waardeJson: ab }]), nu = { sleutel: 'x', basisJson: ab, waardeJson: '[{"id":"b"}]' };
  assert.deepEqual([ronde.verdringt(v, nu, true), ronde.verdringt(v, nu, false)], [true, false]);
  ronde.laatGaan(v);
});
