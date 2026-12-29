/* WIE VAN DEZELFDE AFZENDER HET LAATST KWAM (server/db/volgorde.js).

   Een verzoek dat botst loopt nog een keer (server/db/herkans.js). Bewaart een lid twee keer achter elkaar, dan mag
   het eerste daarbij niet over het tweede heen komen: het laatste blijft staan. Het oudere verzoek krijgt dan het
   antwoord van de botsing, zoals altijd al. Wie niets met elkaar te maken heeft, merkt er niets van.

   Op een echte HTTP-server met de echte opslaglaag; alleen de databaseverbinding is nagespeeld (./lib/verzoekdeur.js).
   De volgorde ligt vast met haltes: een route meldt dat zij er is en wacht tot de toets haar doorlaat. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { opzet, save, state } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');
const volgorde = require('../server/db/volgorde');
const { SPOREN } = require('../server/db/verzoekspoor');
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
  const liep = {};
  const routes = (app, stap) => {
    app.use(herkans.terugpunt);
    app.post('/api/schrift', async (req, res) => {
      const { plek, tekst, vak = 'schrift', vroeg, claimIn2, weiger } = req.body, nr = liep[tekst] = (liep[tekst] || 0) + 1;
      const h = haltes[tekst + ' ' + nr], wacht = async () => { h.meld(); await h.door; };
      if (h && h.voor) await wacht();
      if (claimIn2 && nr > 1) await stap('claims', kaart => { kaart[plek] = tekst; });
      if (vroeg) await stap(vak, kaart => { kaart[plek] = tekst; });
      else { state.db.data[vak][plek] = tekst; save(); }
      if (h && !h.voor) await wacht();
      if (weiger) return res.status(400).json({ error: 'nee' });
      return res.json({ ok: true, ronde: nr });
    });
  };
  return { liep, routes, basis: { schrift: {}, kaft: {}, claims: {} } };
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
    assert.deepEqual([h.liep, sinds(voor)], [{ een: 1, twee: 1 }, [0, 1]], 'het eerste liep een keer en kreeg geen nieuwe ronde');
  });
});

test('ingehaald terwijl het op zijn beurt wachtte: de nieuwe ronde begint niet meer', t => {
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
    assert.deepEqual([h.liep, sinds(voor)], [{ ander: 2, een: 1, twee: 1 }, [1, 1]], 'alleen het andere lid kreeg een nieuwe ronde');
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

/* Zonder legitimatie is er geen afzender: een adres is geen mens. Het zijn dan twee verzoeken als tussen twee mensen,
   en het eerste krijgt zijn nieuwe ronde. */
test('zonder legitimatie geldt de regel niet: het verzoek dat botst krijgt zijn nieuwe ronde', t => {
  const haltes = { 'een 1': halte() };
  return proef(t, haltes, async (h, w, voor) => {
    const een = stuur(w, null, { plek: 'a', tekst: 'een' });
    await haltes['een 1'].er;
    const twee = await stuur(w, null, { plek: 'a', tekst: 'twee' });
    haltes['een 1'].laatDoor();
    assert.deepEqual([(await een).status, twee.status, h.liep, sinds(voor)], [200, 200, { een: 2, twee: 1 }, [1, 0]]);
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
