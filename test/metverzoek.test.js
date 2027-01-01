/* EEN TUSSENSTAP DIE MET HET VERZOEK MEEGAAT (server/db/metverzoek.js).

   Een gast betaalt met zijn cadeaubon: het bedrag gaat van de bon, en de betaling komt op de rekening. Op PostgreSQL waren
   dat twee vastleggingen. Kozen twee gasten tegelijk dezelfde regel, dan kreeg er een terecht "nee", en was het bedrag toch
   van zijn bon af. Zo'n stap hoort dus alles of niets te zijn met de rest van het verzoek, en twee mensen met dezelfde code
   horen er nog steeds maar een binnen te laten.
   Op een echte HTTP-server met de echte opslaglaag; alleen de databaseverbinding is nagespeeld (./lib/verzoekdeur.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { opzet, save, state, context, duurt } = require('./lib/verzoekdeur');
const { opslag } = require('./lib/verzoekopslag');
const herkans = require('../server/db/herkans');
const { weiger, uitkomst } = require('../server/db/collectie-afwijzing');
const { dubbelBeslist } = require('../server/pg/verzoektelling');
const { blijvend } = require('../server/db/blijvend');

const MEE = { metVerzoek: true };
const botst = (w, keer = 1) => { w.motor.code = 'PG_REQUEST_CONFLICT'; w.motor.faal = () => keer-- > 0; };
/* `/api/doe` voert `doe(req, stap)` uit, en geeft terug wat dat gaf. `kans: false`: zonder tweede kans. */
const wereld = (t, basis, doe, { kans = true } = {}) => opzet(t, { boek: [], ...basis }, (app, stap) => {
  if (kans) app.use(herkans.terugpunt);
  app.post('/api/doe', async (req, res) => {
    const uit = (await doe(req, stap)) || {};
    res.status(uit.status || 200).json(uit);
  });
});
/* Een code voor eenmalig gebruik, en daarna de regel in het boek. */
const scan = (naam, wie, stap) => stap('codes', c => {
  if (!c[naam] || c[naam].door) return { status: 409, error: 'Deze code is al gebruikt.' };
  c[naam].door = wie; return { ok: true };
}, MEE);
const balie = async (req, stap) => {
  const uit = await scan(req.body.code, req.body.wie, stap);
  if (uit.ok) { state.db.data.boek.push({ code: req.body.code, wie: req.body.wie }); save(); }
  return uit;
};

test('de code en de regel in het boek staan er samen, in een vastlegging', async t => {
  const w = await wereld(t, { codes: { A: {}, B: {} } }, balie);
  assert.equal((await w.post('/api/doe', { code: 'A', wie: 'balie 1' })).status, 200);
  assert.deepEqual(w.motor.commits, [['boek', 'codes']]);
  assert.deepEqual([w.bewaard('codes'), w.bewaard('boek')], [{ A: { door: 'balie 1' }, B: {} }, [{ code: 'A', wie: 'balie 1' }]]);
  assert.deepEqual(w.data().codes, w.bewaard('codes'), 'en de server zelf weet het ook');
});

test('weigert het verzoek daarna, of gaat het stuk, dan is de code niet gebruikt', async t => {
  const w = await wereld(t, { codes: { A: {} } }, async (req, stap) => {
    await scan('A', 'balie 1', stap);
    if (req.body.stuk) throw new Error('proef: de route gaat stuk');
    return { status: 409, error: 'De bestelling is al weg.' };
  });
  assert.equal((await w.post('/api/doe', {})).status, 409);
  assert.equal((await w.post('/api/doe', { stuk: true })).status, 500);
  assert.deepEqual([w.bewaard('codes'), w.data().codes, w.motor.commits], [{ A: {} }, { A: {} }, []]);
});

test('botst de rest, dan begint de server opnieuw en is de code nog vrij', async t => {
  const w = await wereld(t, { codes: { A: {} } }, balie);
  botst(w, 2);
  assert.equal((await w.post('/api/doe', { code: 'A', wie: 'balie 1' })).status, 200);
  assert.deepEqual([w.bewaard('codes'), w.bewaard('boek')], [{ A: { door: 'balie 1' } }, [{ code: 'A', wie: 'balie 1' }]]);
});

for (const kans of [true, false]) test('vijf balies scannen tegelijk dezelfde code: een krijgt ja' + (kans ? '' : ', ook zonder tweede kans'), async t => {
  const w = await wereld(t, { codes: { A: {} } }, async (req, stap) => { const uit = await balie(req, stap); await duurt(5); return uit; }, { kans });
  w.motor.traag = 10;
  const uit = await Promise.all([1, 2, 3, 4, 5].map(n => w.post('/api/doe', { code: 'A', wie: 'balie ' + n })));
  assert.deepEqual(uit.map(r => r.status).sort(), [200, 409, 409, 409, 409]);
  assert.equal(w.bewaard('boek').length, 1);
  assert.equal(w.bewaard('codes').A.door, w.bewaard('boek')[0].wie);
  if (kans) assert.deepEqual([...new Set(uit.filter(r => r.status === 409).map(r => r.body.error))], ['Deze code is al gebruikt.']);
});

test('ook als twee verzoeken er precies hetzelfde van maken, telt er een', async t => {
  const w = await wereld(t, { codes: { A: {} }, uitgegeven: {} }, async (req, stap) => {
    const uit = await scan('A', 'balie', stap);
    if (uit.ok) { state.db.data.uitgegeven[req.body.nr] = true; save(); }
    await duurt(5);
    return uit;
  });
  w.motor.traag = 10;
  const uit = await Promise.all([1, 2, 3].map(nr => w.post('/api/doe', { nr })));
  assert.deepEqual(uit.map(r => r.status).sort(), [200, 409, 409]);
  assert.equal(Object.keys(w.bewaard('uitgegeven')).length, 1);
});

test('twee balies met elk hun eigen code zitten elkaar niet in de weg', async t => {
  const w = await wereld(t, { codes: { A: {}, B: {} }, klaar: {} }, async (req, stap) => {
    const uit = await scan(req.body.code, req.body.wie, stap); await duurt(5);
    state.db.data.klaar[req.body.code] = true; save();
    return uit;
  }, { kans: false });
  w.motor.traag = 10;
  const uit = await Promise.all(['A', 'B'].map(code => w.post('/api/doe', { code, wie: 'balie ' + code })));
  assert.deepEqual(uit.map(r => r.status), [200, 200]);
  assert.deepEqual(w.bewaard('codes'), { A: { door: 'balie A' }, B: { door: 'balie B' } });
});

test('de stap ziet wat een andere server net vastlegde, ook als de route al had gekeken', async t => {
  let o;
  const w = await opzet(t, { boek: [], codes: { A: {} } }, (app, stap, opslagVan) => {
    o = opslagVan;
    app.post('/api/doe', async (req, res) => {
      const zag = !!state.db.data.codes.A.door;
      o.ander('codes', c => { c.A.door = 'een andere server'; });
      const uit = await balie({ body: { code: 'A', wie: 'balie 1' } }, stap);
      res.status(uit.status || 200).json({ zag, ...uit });
    });
  });
  const r = await w.post('/api/doe', {});
  assert.deepEqual([r.status, r.body.zag, r.body.error], [409, false, 'Deze code is al gebruikt.']);
  assert.deepEqual(w.bewaard('boek'), []);
});

test('wat de route zelf al in die lijst zette, ziet de stap; en wat zij er daarna op zet, telt ook mee', async t => {
  let zag;
  const w = await wereld(t, { codes: { A: { nr: 1 } } }, async (req, stap) => {
    const rij = state.db.data.codes.A;
    if (req.body.vooraf) { rij.vooraf = true; save(); }
    const uit = await stap('codes', c => { zag = { ...c.A }; c.A.door = 'balie'; return c.A; }, MEE);
    rij.route = true;   // de rij van voor de stap
    uit.stap = true;    // en de rij die de stap teruggaf
    save();
  });
  assert.equal((await w.post('/api/doe', { vooraf: true })).status, 200);
  assert.deepEqual([zag, w.bewaard('codes').A], [{ nr: 1, vooraf: true }, { nr: 1, vooraf: true, door: 'balie', route: true, stap: true }]);
  assert.equal((await w.post('/api/doe', {})).status, 200, 'en zonder eigen werk vooraf net zo');
});

test('gooit de bewerker halverwege, dan blijft alleen staan wat de route er zelf in had gezet', async t => {
  const w = await wereld(t, { codes: { A: { l: [1, 2], o: { x: 1 } } } }, async (req, stap) => {
    const rij = state.db.data.codes.A; rij.vooraf = true; save();
    const doe = c => { c.A.l.push(3); c.A.l[0] = 9; delete c.A.o.x; c.A.o.y = 2; c.A.half = 1; c.B = {}; if (req.body.nee) weiger({ status: 409, error: 'nee' }); throw new Error('stuk'); };
    if (req.body.nee) { const uit = await stap('codes', doe, MEE); return { nee: uitkomst(uit).error }; }
    await stap('codes', doe, MEE).catch(e => { rij.fout = e.message; });
    rij.l.push(4); save();
  });
  await w.post('/api/doe', {});
  assert.deepEqual(w.bewaard('codes'), { A: { l: [1, 2, 4], o: { x: 1 }, vooraf: true, fout: 'stuk' } });
  assert.equal((await w.post('/api/doe', { nee: true })).body.nee, 'nee', 'een nette weigering komt gewoon terug');
  assert.deepEqual(w.bewaard('codes'), { A: { l: [1, 2, 4], o: { x: 1 }, vooraf: true, fout: 'stuk' } });
  assert.deepEqual(w.storingen, [], 'en voor de opslag is het geen storing');
});

test('een stap die niets verandert, legt niets klaar', async t => {
  const w = await wereld(t, { codes: { A: {} } }, async (req, stap) => {
    await stap('codes', c => c.A, MEE); await stap('bestaatNiet', c => Object.keys(c).length, MEE);
  });
  assert.equal((await w.post('/api/doe', {})).status, 200);
  assert.deepEqual([w.motor.commits, w.bewaard('bestaatNiet')], [[], undefined]);
});

test('een getypeerde stap over twee collecties: samen of niet, en de vorm wordt bewaakt', async t => {
  const VORM = { codes: 'kaart', gebruik: 'lijst' };
  const w = await wereld(t, { codes: { A: {} } }, async (req, stap) => stap(VORM, (v, wat) => {
    if (req.body.vorm) v.gebruik = {};
    else if (req.body.wacht) return Promise.resolve();
    else { v.codes.A.door = 'balie'; v.gebruik.push({ bestond: wat.bestaat }); }
    return {};
  }, MEE));
  for (const fout of ['vorm', 'wacht']) assert.equal((await w.post('/api/doe', { [fout]: true })).status, 500, fout);
  assert.deepEqual([w.bewaard('codes'), w.bewaard('gebruik')], [{ A: {} }, undefined]);
  assert.equal((await w.post('/api/doe', {})).status, 200);
  assert.deepEqual([w.bewaard('codes'), w.bewaard('gebruik')], [{ A: { door: 'balie' } }, [{ bestond: { codes: true, gebruik: false } }]]);
});

test('een vaste collectie kan niet mee', async t => {
  const w = await wereld(t, {}, async (req, stap) => { await assert.rejects(stap({ vast: 'vastelijst' }, () => {}, MEE), /kan niet met het verzoek mee/); });
  assert.equal((await w.post('/api/doe', {})).status, 200);
});

test('legt een latere stap dezelfde lijst toch zelf vast, dan gaat het eigen werk daarin mee', async t => {
  const w = await wereld(t, { codes: { A: {}, B: {} } }, async (req, stap) => {
    await scan('A', 'balie', stap);
    await stap('codes', c => { c.B.door = c.A.door + ' twee'; });
    return { status: 409, error: 'te laat' };
  });
  assert.equal((await w.post('/api/doe', {})).status, 409);
  assert.deepEqual(w.bewaard('codes'), { A: { door: 'balie' }, B: { door: 'balie twee' } });
});

test('wat een weigering hoort na te laten, blijft staan; de stap niet', async t => {
  const w = await wereld(t, { codes: { A: {} }, foute: { n: 0 } }, async (req, stap) => {
    await scan('A', 'balie', stap);
    blijvend(() => { state.db.data.foute.n++; save(); });
    return { status: 403, error: 'mag niet' };
  });
  assert.equal((await w.post('/api/doe', {})).status, 403);
  assert.deepEqual([w.bewaard('codes'), w.bewaard('foute')], [{ A: {} }, { n: 1 }]);
});

test('buiten een verzoek, en in een antwoord dat al loopt, legt de stap zelf vast', async () => {
  const o = opslag({ codes: { A: {}, B: {} } });
  await o.stap('codes', c => { c.A.door = 'klok'; }, MEE);
  assert.deepEqual(o.bewaard('codes'), { A: { door: 'klok' }, B: {} });
  await o.verzoek(async ctx => {
    void state.db.data; ctx.stroom = true;
    await o.stap('codes', c => { c.B.door = 'stroom'; }, MEE);
    assert.equal(o.bewaard('codes').B.door, 'stroom');
  });
});

test('hapert de database bij het bijlezen, dan hoort de route dat en blijft alles zoals het was', async () => {
  const o = opslag({ codes: { A: {} } });
  await o.verzoek(async () => {
    o.stand.faal = sql => sql.includes('WHERE ver > $1');
    await assert.rejects(o.stap('codes', c => { c.A.door = 'x'; }, MEE), /proef/);
    o.stand.faal = () => false;
    assert.equal(state.db.data.codes.A.door, undefined);
  });
  assert.deepEqual(o.bewaard('codes'), { A: {} });
});

test('was het verzoek tijdens het bijlezen al klaar, dan legt de stap zelf vast', async () => {
  const o = opslag({ codes: { A: {} } });
  let los;
  await o.verzoek(async () => { los = o.stap('codes', c => { c.A.door = 'laat'; }, MEE); });
  await los;
  assert.deepEqual(o.bewaard('codes'), { A: { door: 'laat' } });
  assert.equal(context.huidige(), null);
});

test('komt een stap die niet werd afgewacht pas als het verzoek al vastlegt, dan legt zij zelf vast', async t => {
  let los;
  const w = await wereld(t, { codes: { A: {} } }, (req, stap) => {
    state.db.data.boek.push('regel'); save();
    los = duurt(10).then(() => scan('A', 'laat', stap));   // het antwoord is dan al gegeven, en de database is bezig
  });
  w.motor.traag = 40;
  assert.equal((await w.post('/api/doe', {})).status, 200);
  assert.deepEqual(await los, { ok: true });
  assert.deepEqual([w.bewaard('codes'), w.bewaard('boek')], [{ A: { door: 'laat' } }, ['regel']]);
});

test('leest zij nog bij terwijl het verzoek zijn werk al heeft klaargelegd, dan legt zij ook zelf vast', async t => {
  let los;
  const w = await opzet(t, { boek: [], codes: { A: {} } }, (app, stap, o) => app.post('/api/doe', (req, res) => {
    state.db.data.boek.push('regel'); save();
    o.slot(() => duurt(20));          // de database is nog met een ander bezig
    los = scan('A', 'laat', stap);   // en deze leest daarna pas bij; de vastlegging staat er dan al achter
    res.json({});
  }));
  assert.equal((await w.post('/api/doe', {})).status, 200);
  assert.deepEqual(await los, { ok: true });
  assert.deepEqual([w.bewaard('codes'), w.bewaard('boek')], [{ A: { door: 'laat' } }, ['regel']]);
});

test('een stap uit een haak na de vastlegging legt zelf vast', async t => {
  let los;
  const w = await wereld(t, { codes: { A: {} } }, (req, stap) => {
    context.haakNaCommit(() => { los = scan('A', 'haak', stap); });
    state.db.data.boek.push('regel'); save();
  });
  assert.equal((await w.post('/api/doe', {})).status, 200);
  assert.deepEqual([await los, w.bewaard('codes')], [{ ok: true }, { A: { door: 'haak' } }]);
});

test('een tweede stap op dezelfde lijst vergeet de plek van de eerste niet', async t => {
  const plek = { metVerzoek: { plek: r => r.van } };
  let klaar, samen;   // geen van beide legt vast voordat de ander zijn stappen heeft gedaan
  const w = await wereld(t, { codes: {} }, async (req, stap) => {
    await stap('codes', c => { c['nieuw' + req.body.n] = { van: 'balie' }; }, plek);
    await stap('codes', c => { c['nieuw' + req.body.n].klaar = true; }, req.body.anders ? { metVerzoek: { plek: r => r.anders } } : MEE);
    if (++samen.aantal === 2) samen.open();
    await klaar;
  }, { kans: false });
  w.motor.traag = 10;
  for (const anders of [false, true]) {
    await w.zet(d => { d.codes = {}; });
    samen = { aantal: 0 }; klaar = new Promise(r => { samen.open = r; });
    const uit = await Promise.all([1, 2].map(n => w.post('/api/doe', { n, anders })));
    assert.deepEqual([uit.map(r => r.status).sort(), Object.keys(w.bewaard('codes')).length], [[200, 409], 1], anders ? 'met een eigen plek' : 'zonder plek');
  }
});

test('twee nieuwe rijen op dezelfde plek botsen; op een andere plek, of zonder plek, niet', () => {
  const plek = r => r.van, een = { X: { van: 'a' } }, twee = { Y: { van: 'a' } }, elders = { Z: { van: 'b' } };
  assert.equal(dubbelBeslist({}, een, twee, [plek]), 'plek');
  assert.equal(dubbelBeslist({}, een, elders, [plek]), null);
  assert.equal(dubbelBeslist({}, een, twee), null);
  assert.equal(dubbelBeslist({}, { X: {} }, { Y: {} }, [plek]), null, 'een rij zonder plek neemt er geen in');
  assert.equal(dubbelBeslist({ A: { van: 'a' } }, { A: { van: 'a' }, ...een }, { A: { van: 'a' }, ...elders }, [plek]), null, 'wat er al stond, telt niet mee');
  assert.equal(dubbelBeslist({ A: { van: 'a' } }, { A: { van: 'a', uit: 1 } }, { A: { van: 'a' }, ...twee }, [plek]), 'plek', 'een gewijzigde rij wel');
  assert.equal(dubbelBeslist([], [{ id: 1, van: 'a' }], [{ id: 2, van: 'a' }], [plek]), 'plek', 'een lijst ook');
});

test('een rij waar twee verzoeken over beslisten, is een botsing; samen opruimen of een lege bak klaarzetten niet', () => {
  const b = { A: { n: 1 }, B: { n: 1 } };
  assert.equal(dubbelBeslist(b, { A: { n: 2 }, B: { n: 1 } }, { A: { n: 2 }, B: { n: 1 } }), 'A', 'precies gelijk');
  assert.equal(dubbelBeslist(b, { A: { n: 1, x: 1 }, B: { n: 1 } }, { A: { n: 1, y: 1 }, B: { n: 1 } }), 'A', 'elk een ander veld');
  assert.equal(dubbelBeslist(b, { B: { n: 1 } }, { A: { n: 2 }, B: { n: 1 } }), 'A', 'weggehaald en gewijzigd');
  assert.equal(dubbelBeslist(b, { A: { n: 2 }, B: { n: 1 } }, { A: { n: 1 }, B: { n: 2 } }), null, 'elk een eigen rij');
  assert.equal(dubbelBeslist(b, { B: { n: 1 } }, { B: { n: 1 } }), null, 'allebei opgeruimd');
  assert.equal(dubbelBeslist(b, { ...b, C: { n: 1 } }, { ...b, C: { n: 1 } }), 'C', 'allebei dezelfde nieuwe rij');
  assert.equal(dubbelBeslist(undefined, {}, {}), null);
  assert.equal(dubbelBeslist({}, { zaak: {} }, { zaak: {} }), null, 'een lege bak');
  assert.equal(dubbelBeslist([{ id: 1, n: 1 }, { id: 2 }], [{ id: 1, n: 2 }, { id: 2 }], [{ id: 2 }, { id: 1, n: 2 }]), 'id:1', 'een lijst op nummer');
  assert.equal(dubbelBeslist([{ id: 1 }], [{ id: 1 }, { id: 2 }], [{ id: 1 }, { id: 3 }]), null);
});
