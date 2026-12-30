/* EEN VROEGE COMMIT LAAT NIETS VAN HET VERZOEK VALLEN.

   Op PostgreSQL werkt een verzoek op een eigen kopie, die aan het eind in een keer wordt
   vastgelegd. Twee soorten stappen leggen al halverwege vast: een collectietransactie en een
   economische boeking. Had het verzoek zelf al iets in dezelfde collectie gezet, dan zag die stap
   dat niet, en daarna was het weg. Een pakket met twee betalingen, waarvan de tweede eerst het
   saldo aanvulde, bewaarde zo maar een van de twee; het pakket stond op betaald en het antwoord
   was 200. Op de JSON-opslag kan dat niet, want daar werkt zo'n stap op dezelfde stand.

   Hier draait de echte opslaglaag op een nagespeelde verbinding (test/lib/verzoekopslag.js). Tegen een
   echte PostgreSQL en langs de echte deur: test/care.test.js met DATABASE_URL.
   Draai los: node --test test/vroege-commit.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const state = require('../server/db/state');
const context = require('../server/db/verzoekcontext');
const { maakSleutel } = require('../server/db/economische-identiteit');
const { nuVast } = require('../server/db/blijvend');
const keten = require('../server/lib/keten');
const { opslag, db, kopie } = require('./lib/verzoekopslag');

/* Een boeking zoals kern/pay/boeking.js hem doet: twee saldi en een regel. */
function boekRij(id, van, naar, centen) {
  if ((db.data.paySaldi[van] || 0) < centen && !van.startsWith('extern:')) return { ok: false, status: 402 };
  const rij = { id, van, naar, centen, soort: 'zaak', ref: id };
  db.data.paySaldi[van] = (db.data.paySaldi[van] || 0) - centen;
  db.data.paySaldi[naar] = (db.data.paySaldi[naar] || 0) + centen;
  db.data.payBoekingen.unshift(rij);
  context.noteerSave();
  return { ok: true, boeking: rij };
}
const metSleutel = (o, id, van, naar, centen) => o.boek({ sleutel: maakSleutel('pay-oplaad', [id]), afdruk: 'a'.repeat(64),
  identiteit: { domein: 'pay', van, naar, centen, soort: 'zaak', ref: id }, collecties: ['paySaldi', 'payBoekingen'] },
() => boekRij(id, van, naar, centen));
const GELD = { paySaldi: { 'lid:a': 100 }, payBoekingen: [] };

test('twee betalingen in een verzoek, met een aanvulling ertussen: alle drie staan vast', async () => {
  const o = opslag(GELD);
  await o.verzoek(async () => {
    assert.equal(boekRij('B1', 'lid:a', 'partner:zorg', 80).ok, true);
    const op = await metSleutel(o, 'OP', 'extern:kaart', 'lid:a', 50);
    assert.equal(op.ok, true);
    assert.equal(db.data.paySaldi['lid:a'], 70, 'het verzoek ziet beide');
    assert.equal(boekRij('B2', 'lid:a', 'partner:hotel', 60).ok, true);
  });
  assert.deepEqual(o.bewaard('paySaldi'), { 'lid:a': 10, 'partner:zorg': 80, 'extern:kaart': -50, 'partner:hotel': 60 });
  assert.deepEqual(o.bewaard('payBoekingen').map(r => r.id).sort(), ['B1', 'B2', 'OP']);
  assert.deepEqual(state.getRuweData().paySaldi, o.bewaard('paySaldi'), 'en de gedeelde stand zegt hetzelfde');
});

test('de tweede betaling ziet de eerste: er gaat nooit meer af dan er is', async () => {
  const o = opslag(GELD);
  await o.verzoek(async () => {
    boekRij('B1', 'lid:a', 'partner:zorg', 80);
    assert.equal((await metSleutel(o, 'B2', 'lid:a', 'partner:hotel', 60)).ok, false, '100 - 80 is geen 60');
  });
  assert.deepEqual(o.bewaard('paySaldi'), { 'lid:a': 20, 'partner:zorg': 80 }, 'de weigering nam de eerste betaling niet mee');
  assert.deepEqual(o.bewaard('payBoekingen').map(r => r.id), ['B1']);
});

/* Of geld weg mag, hangt ook af van wat er vastgezet staat. Dat is een andere collectie dan de saldi, en
   wat het verzoek DAAR net wijzigde zag de boeking niet: een geinde borg telde nog mee als vastgezet. */
test('de boeking ziet wat het verzoek in een andere collectie klaar heeft staan, naast het werk van een ander', async () => {
  const begin = { ...GELD, vast: [{ id: 'V1', centen: 80 }, { id: 'V2', centen: 5 }], log: [] };
  const o = opslag(begin), gezien = [];
  const inn = (id, centen, doe) => o.verzoek(async () => {
    doe(); context.noteerSave();
    return o.boek({ sleutel: maakSleutel('pay-oplaad', [id]), afdruk: 'a'.repeat(64),
      identiteit: { domein: 'pay', van: 'lid:a', naar: 'partner:Z', centen, soort: 'zaak', ref: id }, collecties: ['paySaldi', 'payBoekingen'] },
    () => {
      const vast = (db.data.vast || []).reduce((s, v) => s + v.centen, 0); gezien.push(vast);
      return db.data.paySaldi['lid:a'] - vast < centen ? { status: 402 } : boekRij(id, 'lid:a', 'partner:Z', centen);
    });
  });
  assert.equal((await inn('b0', 60, () => { db.data.log.push({ id: 'l0' }); })).status, 402, 'zonder vrijgave staat het geld vast');
  const uit = await inn('b1', 60, () => {
    db.data.vast.splice(0, 1);                                      // het verzoek geeft V1 vrij
    state.getRuweData().vast = [...kopie(begin.vast), { id: 'V3', centen: 7 }];   // en een ander zet er intussen een bij
    o.ander('vast', v => { v.push({ id: 'V3', centen: 7 }); });
  });
  assert.equal(uit.ok, true, JSON.stringify(uit));
  assert.deepEqual(gezien, [85, 12]);
  assert.deepEqual([o.bewaard('paySaldi'), o.bewaard('vast')], [{ 'lid:a': 40, 'partner:Z': 60 }, [{ id: 'V2', centen: 5 }, { id: 'V3', centen: 7 }]]);
  // Alleen zolang hij kijkt: een geweigerd verzoek laat niets achter.
  const ervoor = kopie(state.getRuweData());
  const nee = await o.verzoek(async () => { db.data.vast = []; context.noteerSave(); delete db.data.log;
    return o.boek({ sleutel: maakSleutel('pay-oplaad', ['b2']), afdruk: 'a'.repeat(64),
      identiteit: { domein: 'pay', van: 'lid:a', naar: 'partner:Z', centen: 1, soort: 'zaak', ref: 'b2' }, collecties: ['paySaldi', 'payBoekingen'] },
    () => { gezien.push([db.data.vast.length, db.data.log]); return { status: 402 }; }); }, { geweigerd: true });
  assert.deepEqual([nee.status, gezien.pop()], [402, [0, undefined]]);
  assert.deepEqual(kopie(state.getRuweData()), ervoor);
});

test('een sleutel die al bekend is: het eigen werk wordt pas aan het eind vastgelegd, en een keer', async () => {
  const o = opslag(GELD);
  await o.verzoek(() => metSleutel(o, 'OP', 'extern:kaart', 'lid:a', 50));
  await o.verzoek(async () => {
    boekRij('B1', 'lid:a', 'partner:zorg', 80);
    const nog = await metSleutel(o, 'OP', 'extern:kaart', 'lid:a', 50);
    assert.equal(nog.herhaald, true);
    assert.equal(state.getRuweData().paySaldi['partner:zorg'], undefined, 'nog niet gecommit, dus nog niet voor een ander te zien');
  });
  assert.deepEqual(o.bewaard('paySaldi'), { 'lid:a': 70, 'extern:kaart': -50, 'partner:zorg': 80 });
});

test('de collectiestap ziet het eigen werk van het verzoek, en legt het samen met het zijne vast', async () => {
  const o = opslag({ kamers: [{ id: 'k1', vol: false }] });
  await o.verzoek(async () => {
    db.data.kamers.push({ id: 'k2', vol: false }); context.noteerSave();
    assert.equal(await o.stap('kamers', bak => { bak.find(k => k.id === 'k2').vol = true; return bak.length; }), 2);
    assert.deepEqual(o.bewaard('kamers'), [{ id: 'k1', vol: false }, { id: 'k2', vol: true }], 'samen, in een transactie');
  }, { geweigerd: true });
  assert.equal(o.bewaard('kamers').length, 2);
});

test('wijzigt de collectiestap niets, dan legt hij ook niets vast: het eigen werk volgt het antwoord', async () => {
  for (const geweigerd of [true, false]) {
    const o = opslag({ kamers: [{ id: 'k1' }], los: { n: 1 } });
    await o.verzoek(async () => {
      db.data.kamers.push({ id: 'k2' }); db.data.los.n = 2; context.noteerSave();
      assert.equal(await o.stap('kamers', bak => (bak.length > 1 ? 'vol' : bak.push({ id: 'x' }))), 'vol');
      assert.equal(o.bewaard('kamers').length, 1, 'nog niet vastgelegd');
      assert.equal(state.getRuweData().kamers.length, 1, 'en nog niet voor een ander te zien');
      assert.equal(db.data.kamers.length, 2, 'het verzoek ziet zijn eigen werk nog');
    }, { geweigerd });
    assert.deepEqual([o.bewaard('kamers').length, o.bewaard('los').n], geweigerd ? [1, 1] : [2, 2]);
  }
});

test('twee collecties in een stap: verandert er een, dan gaat het eigen werk van allebei mee', async () => {
  const o = opslag({ vragen: [{ id: 'v1' }], bonnen: {} });
  await o.verzoek(async () => {
    db.data.vragen.push({ id: 'v2' }); context.noteerSave();
    await o.stap({ vragen: 'lijst', bonnen: 'kaart' }, s => { s.bonnen.b = s.vragen.length; });
  }, { geweigerd: true });
  assert.deepEqual([o.bewaard('vragen').length, o.bewaard('bonnen')], [2, { b: 2 }]);
});

test('een rij die de handler vasthoudt krijgt na de tussenstap nog haar eindstand, nieuw of bestaand', async () => {
  const o = opslag({ taken: [{ id: 't1', stand: 'open' }] });
  await o.verzoek(async () => {
    const oud = db.data.taken.find(t => t.id === 't1'), nieuw = { id: 't2', stand: 'open' };
    oud.stand = 'bezig'; db.data.taken.push(nieuw); context.noteerSave();
    await o.stap('taken', bak => { bak.push({ id: 't3', stand: 'open' }); });
    assert.equal(oud.stand, 'bezig', 'de vastgehouden rij leest nog wat het verzoek erop zette');
    oud.stand = 'klaar'; nieuw.stand = 'klaar'; context.noteerSave();
    assert.equal(oud.stand, 'klaar');
  });
  assert.deepEqual(o.bewaard('taken'), [{ id: 't1', stand: 'klaar' }, { id: 't2', stand: 'klaar' }, { id: 't3', stand: 'open' }]);
});

test('een verse lezing na de tussenstap en een vastgehouden rij wijzigen allebei: samen, en een botsing is luid', async () => {
  const o = opslag({ taken: [{ id: 't1', stand: 'open', n: 5, gezien: 0 }] });
  const doe = werk => o.verzoek(async () => {
    const oud = db.data.taken[0]; oud.stand = 'bezig'; context.noteerSave();
    await o.stap('taken', bak => { bak[0].gezien += 1; });
    werk(oud, db.data.taken[0]); context.noteerSave();
  });
  await doe((oud, vers) => { oud.stand = 'klaar'; vers.door = 'b'; });
  assert.deepEqual(o.bewaard('taken'), [{ id: 't1', stand: 'klaar', n: 5, gezien: 1, door: 'b' }]);
  // twee keer een eraf is geen een eraf
  await assert.rejects(doe((oud, vers) => { oud.n -= 1; vers.n -= 1; delete vers.door; }), { code: 'PG_REQUEST_CONFLICT' });
  assert.equal(o.bewaard('taken')[0].n, 5);
});

/* Alleen gelezen voor de tussenstap, en daarna langs twee wegen gewijzigd. Dat gaf een botsing waar niemand
   anders bij was: het verzoek kreeg 409, en bij elke nieuwe poging opnieuw. */
test('een rij die voor de eigen tussenstap alleen is gelezen, is daarna gewoon te wijzigen, ook na een verse wijziging', async () => {
  const o = opslag({ taken: [{ id: 't1', stand: 'open' }, { id: 't2', stand: 'open' }] });
  await o.verzoek(async () => {
    const oud = db.data.taken[0], lijst = db.data.taken;
    await o.stap('taken', bak => { bak.push({ id: 't3', stand: 'open' }); });
    db.data.taken[1].stand = 'bezig';
    oud.stand = 'klaar'; lijst.push({ id: 't4', stand: 'open' }); context.noteerSave();
    assert.deepEqual([oud.stand, lijst.length], ['klaar', 3]);
  });
  assert.deepEqual(o.bewaard('taken').map(t => t.id + ' ' + t.stand).sort(), ['t1 klaar', 't2 bezig', 't3 open', 't4 open']);
});

test('een lijst van voor de eigen tussenstap in haar geheel terugzetten laat staan wat de stap erin zette', async () => {
  for (const metEigenWerk of [false, true]) {
    const o = opslag({ taken: [{ id: 't1', stand: 'open' }, { id: 't2', stand: 'open' }] });
    await o.verzoek(async () => {
      const lijst = db.data.taken;
      if (metEigenWerk) { lijst[1].stand = 'bezig'; context.noteerSave(); }
      await o.stap('taken', bak => { bak.push({ id: 't3', stand: 'open' }); });
      db.data.taken = lijst.filter(t => t.id !== 't1'); context.noteerSave();
      assert.deepEqual(db.data.taken.map(t => t.id), ['t2'], 'wie teruglees, ziet wat er net is neergezet');
    });
    assert.deepEqual(o.bewaard('taken'), [{ id: 't2', stand: metEigenWerk ? 'bezig' : 'open' }, { id: 't3', stand: 'open' }]);
  }
});

test('een stap die niet wordt afgewacht: wat er intussen bijkomt, landt aan het eind, en niets dubbel', async () => {
  const o = opslag({ log: [{ id: 'a' }] });
  await o.verzoek(async () => {
    db.data.log.push({ id: 'b' }); context.noteerSave();
    o.stand.voorCommit = () => { db.data.log.push({ id: 'c' }); context.noteerSave(); };
    o.stap('log', bak => { bak.push({ id: 'stap' }); });   // met opzet niet afgewacht
  });
  assert.deepEqual(o.bewaard('log').map(r => r.id).sort(), ['a', 'b', 'c', 'stap']);
});

test('een tussenstap die na de eindcommit aan de beurt komt, biedt het werk van het verzoek niet nog eens aan', async () => {
  const o = opslag({ log: [{ n: 1 }] }); let later;   // rijen zonder nummer: twee keer aanbieden zou botsen
  await o.verzoek(async () => {
    db.data.log.push({ n: 2 }); context.noteerSave();
    o.stand.voorCommit = () => { later = o.stap('log', bak => { bak.push({ n: 3 }); }); };
  });
  await later;
  assert.deepEqual(o.bewaard('log'), [{ n: 1 }, { n: 2 }, { n: 3 }]);
});

test('veranderde een ander intussen hetzelfde, dan botst de stap en staat er niets', async () => {
  const o = opslag({ kamers: [{ id: 'k1', door: null }] });
  await assert.rejects(o.verzoek(async () => {
    db.data.kamers[0].door = 'ik'; context.noteerSave();
    o.ander('kamers', bak => { bak[0].door = 'een ander'; });
    await o.stap('kamers', bak => { bak.push({ id: 'k2' }); });
  }), { code: 'PG_REQUEST_CONFLICT' });
  assert.deepEqual(o.bewaard('kamers'), [{ id: 'k1', door: 'een ander' }]);
});

/* Een saldo is een optelling. Boekt een ander hetzelfde bedrag, dan staat er aan beide kanten hetzelfde getal: dat is
   twee keer, en niet een keer. Ook op een rekening die er nog niet was, en ook bij de laatste cent. */
for (const [collectie, begin, doe] of [
  ['paySaldi', { 'lid:a': 100 }, (s) => { s['lid:a'] -= 40; }],
  ['paySaldi', { 'lid:a': 100 }, (s) => { s['lid:b'] = (s['lid:b'] || 0) + 40; }],
  ['paySaldi', { 'lid:a': 100 }, (s) => { s['lid:a'] -= 100; }],
  ['bankSaldi', { NL1: 100 }, (s) => { s.NL1 += 5; }],
  ['directOntvangsten', {}, (s) => { s.HOSHI = { totaal: ((s.HOSHI || {}).totaal || 0) + 5 }; }]
]) test('boeken twee verzoeken tegelijk hetzelfde bedrag op ' + collectie + ', dan telt het niet stil een keer: ' + doe, async () => {
  const o = opslag({ [collectie]: begin });
  const boek = (tussendoor) => o.verzoek(() => { doe(db.data[collectie]); context.noteerSave(); if (tussendoor) tussendoor(); });
  await assert.rejects(boek(() => o.ander(collectie, doe)), e => e.code === 'PG_REQUEST_CONFLICT');
  const een = kopie(begin); doe(een);
  assert.deepEqual(o.bewaard(collectie), een, 'die van de ander staat, en de onze doet het opnieuw');
});

test('raken twee verzoeken elk een andere rekening, of staat er al nul, dan gaan ze gewoon samen', async () => {
  const o = opslag({ paySaldi: { 'lid:a': 100, 'lid:b': 50 } });
  await o.verzoek(() => { db.data.paySaldi['lid:a'] -= 40; db.data.paySaldi['lid:c'] = 0; context.noteerSave();
    o.ander('paySaldi', (s) => { s['lid:b'] -= 40; s['lid:c'] = 0; }); });
  assert.deepEqual(o.bewaard('paySaldi'), { 'lid:a': 60, 'lid:b': 10, 'lid:c': 0 });
});

/* Hetzelfde voor wat opraakt of waarde heeft, waar het ook staat. Twee klanten die tegelijk elk een stuk kopen,
   halen er samen twee van de plank; zaken staan in een lijst zonder `id`, dus gelijk was hier echt weg. */
const VOORRAAD = { suppliers: [{ code: 'HOEVE', boerderij: { producten: [{ id: 'p1', voorraad: 10 }] } }], beds: { B1: { bezet: 0 } },
  punten: { 'user-1': { saldo: 200, tegoedCenten: 0 } }, meter: { gezien: 4 }, stand: { 'z-1': { open: 1 } },
  horeca: { ZAAK: { bezorg: { sloten: { '2026-12-30': { '18:00': 5 } } } }, NIEUW: {} } };
/* Keukenminuten in een bezorgmoment, zoals ../server/kern/horeca/bezorglaag.js ze bijschrijft: ook het eerste verzoek van
   een moment, van een dag of van een zaak telt, want dat begint op niets. */
const minuten = (zaak, dag, tijd) => h => {
  const b = h[zaak].bezorg || (h[zaak].bezorg = { zones: [], sloten: {}, open: true, ritten: {} });
  b.sloten[dag] = b.sloten[dag] || {};
  b.sloten[dag][tijd] = (b.sloten[dag][tijd] || 0) + 5;
};
for (const [wat, collectie, doe] of [
  ['een stuk van de plank', 'suppliers', l => { l[0].boerderij.producten[0].voorraad -= 1; }],
  ['een bed bezet', 'beds', b => { b.B1.bezet++; }],
  ['punten verzilverd', 'punten', p => { p['user-1'].saldo -= 100; p['user-1'].tegoedCenten += 1000; }],
  ['keukenminuten in een moment dat al liep', 'horeca', minuten('ZAAK', '2026-12-30', '18:00')],
  ['keukenminuten in een leeg moment', 'horeca', minuten('ZAAK', '2026-12-30', '19:00')],
  ['keukenminuten op een dag die er nog niet was', 'horeca', minuten('ZAAK', '2026-12-31', '18:00')],
  ['keukenminuten bij een zaak die nog niet bezorgde', 'horeca', minuten('NIEUW', '2026-12-30', '18:00')]
]) test('doen twee verzoeken tegelijk hetzelfde met wat opraakt, dan telt het niet stil een keer: ' + wat, async () => {
  const o = opslag(VOORRAAD);
  await assert.rejects(o.verzoek(() => { doe(db.data[collectie]); context.noteerSave(); o.ander(collectie, doe); }),
    e => e.code === 'PG_REQUEST_CONFLICT');
  const een = kopie(VOORRAAD[collectie]); doe(een);
  assert.deepEqual(o.bewaard(collectie), een, 'die van de ander staat, en de onze doet het opnieuw');
});

test('een kijkteller, dezelfde stand gezet of dezelfde beginstand is geen botsing', async () => {
  const o = opslag(VOORRAAD);
  for (const [collectie, doe] of [
    ['meter', m => { m.gezien++; }],
    ['stand', s => { s['z-1'].open = 0; }],
    ['stand', s => { s['z-2'] = { voorraad: 5, saldo: 0 }; }]
  ]) {
    await o.verzoek(() => { doe(db.data[collectie]); context.noteerSave(); o.ander(collectie, doe); });
  }
  assert.deepEqual([o.bewaard('meter'), o.bewaard('stand')],
    [{ gezien: 5 }, { 'z-1': { open: 0 }, 'z-2': { voorraad: 5, saldo: 0 } }]);
});

/* Regels horen bij elkaar op hun eigen nummer, en zonder nummer op wat erin staat; niet op hun plek. Anders leek het
   weghalen van een regel op een ander aantal bij de regel erna, en kreeg de tweede voor niets "laad opnieuw". */
for (const [soort, plank] of Object.entries({
  'met een nummer': [{ id: 'A', voorraad: 5 }, { id: 'B', voorraad: 3 }, { id: 'C', voorraad: 8 }],
  'op code': [{ code: 'A', voorraad: 5 }, { code: 'B', voorraad: 3 }, { code: 'C', voorraad: 8 }],
  'zonder nummer': [{ naam: 'sjaal', voorraad: 5 }, { naam: 'das', voorraad: 3 }, { naam: 'riem', voorraad: 8 }]
})) test('halen twee verzoeken dezelfde regel weg, dan is dat geen botsing, en van een regel allebei een stuk wel: ' + soort, async () => {
  const o = opslag({ zaak: { plank } });
  const samen = doe => o.verzoek(() => { doe(db.data.zaak.plank); context.noteerSave(); o.ander('zaak', z => doe(z.plank)); });
  await samen(l => { l.splice(0, 1); });
  assert.deepEqual(o.bewaard('zaak').plank, plank.slice(1));
  await o.motor.haalNieuwer(state.getRuweData());
  await assert.rejects(samen(l => { l[0].voorraad -= 1; }), { code: 'PG_REQUEST_CONFLICT' });
  assert.equal(o.bewaard('zaak').plank[0].voorraad, 2, 'die van de ander staat');
  if (soort === 'zonder nummer') return;
  // met een nummer is ook te zien dat van de laatste regel alleen de naam veranderde, naast de regel die wegging
  await o.motor.haalNieuwer(state.getRuweData());
  await samen(l => { l.splice(0, 1); l[0].naam = 'uitverkoop'; });
  assert.deepEqual(o.bewaard('zaak').plank, [{ ...plank[2], naam: 'uitverkoop' }]);
});

test('haalde het verzoek de collectie zelf weg, dan begint de stap met een lege', async () => {
  const o = opslag({ kamers: { a: 1 } });
  await o.verzoek(async () => {
    delete db.data.kamers; context.noteerSave();
    await o.stap('kamers', bak => { assert.deepEqual(bak, {}); bak.b = 2; });
  });
  assert.deepEqual(o.bewaard('kamers'), { b: 2 });
});

/* WAT DE HANDLER UIT DE STAP MEENEEMT, HOORT BIJ ZIJN VERZOEK. De bewerker geeft een rij terug, of zet
   er een object in dat de handler nog heeft. De gedeelde stand kreeg datzelfde object: wat er daarna op
   gebeurde stond zonder commit bij iedereen, ook na een weigering, en een klok die iets anders bewaarde
   legde het dan alsnog vast. */
const UIT_DE_STAP = {
  'een rij die de bewerker teruggeeft': async o => [await o.stap('zaken', l => { l[0].geteld = 1; return l[0]; }), 'zaken', v => v[0]],
  'een rij uit een stap die niets veranderde': async o => [await o.stap('zaken', l => l[0]), 'zaken', v => v[0]],
  'een object dat de handler er zelf in zette': async o => { const n = { id: 'Z9' }; await o.stap('zaken', l => { l.push(n); }); return [n, 'zaken', v => v[1]]; },
  'een rij van een andere collectie erin': async o => { const r = db.data.zaken[0]; await o.stap('bonnen', b => { b.B1 = { zaak: r }; }); return [r, 'bonnen', v => v.B1.zaak]; },
  'de regel van een boeking': async o => [(await metSleutel(o, 'B1', 'lid:a', 'partner:zorg', 80)).boeking, 'payBoekingen', v => v[0]]
};
for (const [naam, doe] of Object.entries(UIT_DE_STAP)) test('na de stap gewijzigd, ' + naam + ': met een weigering nergens, met een goed antwoord vast', async () => {
  for (const geweigerd of [true, false]) {
    const o = opslag({ ...GELD, zaken: [{ id: 'Z1', naam: 'Een' }], bonnen: {} }); let plek;
    await o.verzoek(async () => {
      const [rij, sleutel, vind] = await doe(o); plek = () => [vind(o.bewaard(sleutel)), vind(state.getRuweData()[sleutel])];
      rij.naam = 'later'; context.noteerSave();
      assert.notEqual(plek()[1].naam, 'later', 'nog niet voor een ander te zien');
    }, { geweigerd });
    for (const r of plek()) assert.equal(r.naam === 'later', !geweigerd, JSON.stringify(r));
  }
});

test('na de stap gewijzigd zonder save(): de opslag ziet het, en zegt het', async () => {
  const o = opslag({ zaken: [{ id: 'Z1' }] });
  await o.verzoek(async ctx => {
    const rij = await o.stap('zaken', l => l[0]);
    assert.deepEqual(context.onbevestigdeWijzigingen(ctx), []);
    rij.naam = 'vergeten';
    assert.deepEqual(context.onbevestigdeWijzigingen(ctx).map(w => w.sleutel), ['zaken']);
  }, { geweigerd: true });
});

test('na de stap gewijzigd bij de getypeerde vorm: nergens, zoals op elke andere opslag', async () => {
  const o = opslag({ vragen: [{ id: 'v1' }], bonnen: {} });
  await o.verzoek(async () => {
    const rij = await o.stap({ vragen: 'lijst', bonnen: 'kaart' }, s => { s.bonnen.b = 1; return s.vragen[0]; });
    rij.naam = 'later'; context.noteerSave();
  });
  assert.deepEqual([o.bewaard('vragen'), state.getRuweData().vragen], [[{ id: 'v1' }], [{ id: 'v1' }]]);
});

/* EERST VASTLEGGEN, DAN NAAR BUITEN BELLEN (server/db/blijvend.js nuVast). Een betaling moet er staan
   voordat de bank wordt gebeld, en "zij wacht op bevestiging" is een weigering: aan het eind van het
   verzoek wordt dan niets meer bewaard. */
test('nuVast: het eigen werk in die collecties staat meteen, met zijn spoor, en blijft bij een weigering; de rest volgt het antwoord', async () => {
  const o = opslag({ betalingen: { oud: { stand: 'klaar' } }, los: { n: 1 }, handelingLog: [] });
  await o.verzoek(async () => {
    db.data.betalingen.b1 = { stand: 'gestart' };
    db.data.los.n = 2; keten.noteerIn(db.data.handelingLog, { at: '2026-12-28T10:00:00.000Z', wie: 'user-1', wat: 'betaling gestart' }, 100); context.noteerSave();
    await nuVast(o.stap, { betalingen: 'kaart' });
    assert.deepEqual(o.bewaard('betalingen'), { oud: { stand: 'klaar' }, b1: { stand: 'gestart' } }, 'voor de bank wordt gebeld');
    assert.equal(o.bewaard('handelingLog').length, 1);
    db.data.betalingen.b1.stand = 'wacht'; context.noteerSave();
    await nuVast(o.stap, { betalingen: 'kaart' });
    assert.equal(o.bewaard('betalingen').b1.stand, 'wacht', 'en zodra zij antwoordt');
  }, { geweigerd: true });
  assert.deepEqual([o.bewaard('betalingen').b1.stand, o.bewaard('los').n], ['wacht', 1]);
  assert.deepEqual(o.storingen, []);
});

test('nuVast: niets veranderd is niets geschreven, een ander zijn werk blijft staan, en buiten een verzoek doet het niets', async () => {
  const o = opslag({ betalingen: { b1: { stand: 'gestart' } } });
  await o.verzoek(async () => {
    const mijn = db.data.betalingen.b1; mijn.poging = 1; context.noteerSave();
    o.ander('betalingen', kast => { kast.b2 = { stand: 'gestart' }; });
    await nuVast(o.stap, { betalingen: 'kaart' });
    const schrijfsels = []; o.stand.faal = sql => { schrijfsels.push(sql); return false; };
    await nuVast(o.stap, { betalingen: 'kaart' });
    assert.ok(!schrijfsels.some(sql => sql.startsWith('INSERT')), 'een tweede keer zonder werk schrijft niet');
  });
  assert.deepEqual(o.bewaard('betalingen'), { b1: { stand: 'gestart', poging: 1 }, b2: { stand: 'gestart' } });
  assert.equal(nuVast(() => assert.fail('buiten een verzoek hoeft het niet'), { betalingen: 'kaart' }), undefined);
  await o.verzoek(async () => assert.equal(nuVast(undefined, { betalingen: 'kaart' }), undefined));
});

/* EEN NEE VAN DE BEWERKER IS GEEN STORING (server/db/postgres-poorten.js). Hij gooit zijn weigering, de
   transactie is teruggedraaid en er staat niets. Sloot dat de opslag, dan kreeg iedereen even een fout
   omdat een ander iets niet mocht. Hapert de database zelf, dan gaat zij juist wel dicht. */
const STAPPEN = {
  collectiestap: { bron: 'collectietransactie', stand: o => o.bewaard('payBoekingen').length,
    doe: (o, nee) => o.stap('payBoekingen', bak => { bak.unshift({ id: 'half' }); if (nee) throw nee; }) },
  boeking: { bron: 'economische-transactie', stand: o => o.bewaard('paySaldi')['lid:a'] - 100,
    doe: (o, nee) => o.boek({ sleutel: maakSleutel('pay-oplaad', ['P1']), afdruk: 'a'.repeat(64),
      identiteit: { domein: 'pay', van: 'extern:bank', naar: 'lid:a', centen: 5, soort: 'zaak', ref: 'P1' }, collecties: ['paySaldi', 'payBoekingen'] },
    () => { const r = boekRij('P1', 'extern:bank', 'lid:a', 5); if (nee) throw nee; return r; }) }
};
for (const [naam, s] of Object.entries(STAPPEN)) {
  test('een ' + naam + ' die weigert laat de opslag open, en het verzoek houdt zijn eigen werk', async () => {
    const nee = Object.assign(new Error('Dat mag nu niet.'), { status: 403 });
    const o = opslag({ ...GELD, los: { n: 1 } });
    await o.verzoek(async () => {
      db.data.los.n = 2; db.data.payBoekingen.push({ id: 'eigen' }); context.noteerSave();
      await assert.rejects(s.doe(o, nee), e => e === nee, 'de weigering komt ongewijzigd aan');
      assert.equal(s.stand(o), 0, 'er staat niets half');
      assert.deepEqual(db.data.payBoekingen.map(r => r.id), ['eigen']);
    });
    assert.deepEqual([o.storingen, o.bewaard('los').n, o.bewaard('payBoekingen').map(r => r.id)], [[], 2, ['eigen']]);
  });

  test('hapert de database bij een ' + naam + ', dan sluit de opslag', async () => {
    for (const waar of ['CONNECT', 'BEGIN', 'COMMIT']) {
      const o = opslag({ ...GELD });
      o.stand.faal = sql => sql === waar;
      await o.verzoek(() => assert.rejects(s.doe(o), /lukt niet/), { geweigerd: true });
      assert.equal(o.storingen.length, 1, waar); assert.ok(o.storingen[0].startsWith(s.bron), o.storingen[0]);
    }
  });

  test('is na de weigering van een ' + naam + ' niet zeker dat er is teruggedraaid, dan sluit de opslag ook', async () => {
    const nee = new Error('Dat mag nu niet.');
    const o = opslag({ ...GELD });
    o.stand.faal = sql => sql === 'ROLLBACK';
    await o.verzoek(() => assert.rejects(s.doe(o, nee), e => e === nee), { geweigerd: true });
    assert.equal(o.storingen.length, 1);
    // en dezelfde fout die een volgende keer van de database zelf komt, telt gewoon mee
    o.stand.faal = () => false;
    await o.verzoek(() => assert.rejects(s.doe(o, nee)), { geweigerd: true });
    assert.equal(o.storingen.length, 1, 'een gewone weigering');
    o.stand.faal = sql => { if (sql === 'COMMIT') throw nee; return false; };
    await o.verzoek(() => assert.rejects(s.doe(o)), { geweigerd: true });
    assert.equal(o.storingen.length, 2, 'dezelfde fout uit de database');
  });
}

/* DE RIJ IN HET TRANSACTIEGROOTBOEK (tx_ledger) staat in een andere tabel dan de lijst en het saldo, en
   gaat dus niet mee terug als de boeking niet doorgaat. Zij hoort er pas te komen als de boeking vaststaat.
   Stond zij er eerder, dan bleef er na een mislukte commit een regel zonder saldo achter. */
const grootboekRijen = [];
const metGrootboek = async () => {
  const tx = require('../server/db/tx');
  if (!tx.txLedgerActief()) {
    await tx.initLedger({ query: async (sql, args) => {
      if (/^INSERT INTO tx_ledger/.test(sql)) grootboekRijen.push(args[1]);
      return { rows: [] };
    } });
  }
  grootboekRijen.length = 0;
  return tx;
};
const rust = () => new Promise(r => setImmediate(r));
const viaGrootboek = (tx, id, nee) => () => {
  const rij = { id, van: 'extern:kaart', naar: 'lid:a', centen: 25, soort: 'zaak', ref: id, at: 1 };
  db.data.paySaldi['lid:a'] += 25; db.data.paySaldi['extern:kaart'] = (db.data.paySaldi['extern:kaart'] || 0) - 25;
  tx.payBoekingenVoegToe(rij);
  return nee || { ok: true, boeking: rij };
};
const opladen = (o, id, werk) => o.boek({ sleutel: maakSleutel('pay-oplaad', [id]), afdruk: 'a'.repeat(64),
  identiteit: { domein: 'pay', van: 'extern:kaart', naar: 'lid:a', centen: 25, soort: 'zaak', ref: id },
  collecties: ['paySaldi', 'payBoekingen'] }, werk);

test('de grootboekrij van een boeking komt pas als die vaststaat, en een keer', async () => {
  const tx = await metGrootboek(), o = opslag(GELD);
  await o.verzoek(async () => {
    o.stand.voorCommit = async () => { await rust(); assert.deepEqual(grootboekRijen, [], 'nog niet vastgelegd, dus nog geen rij'); };
    assert.equal((await opladen(o, 'G1', viaGrootboek(tx, 'G1'))).ok, true);
    await rust();
    assert.deepEqual(grootboekRijen, ['G1'], 'zodra de boeking vaststaat, ook als het verzoek nog loopt');
    assert.equal((await opladen(o, 'G1', viaGrootboek(tx, 'G1'))).herhaald, true);
  });
  await rust();
  assert.deepEqual(grootboekRijen, ['G1']);
});

test('ging een boeking niet door, dan is er ook geen grootboekrij, en lukt dezelfde daarna gewoon', async () => {
  const tx = await metGrootboek(), o = opslag(GELD);
  o.stand.faal = sql => sql === 'COMMIT';
  await o.verzoek(() => assert.rejects(opladen(o, 'G2', viaGrootboek(tx, 'G2')), /COMMIT lukt niet/), { geweigerd: true });
  o.stand.faal = () => false;
  assert.equal((await o.verzoek(() => opladen(o, 'G3', viaGrootboek(tx, 'G3', { ok: false, status: 402 })))).status, 402);
  await rust();
  assert.deepEqual(grootboekRijen, [], 'niet na een mislukte commit, en niet na een weigering');
  assert.equal((await o.verzoek(() => opladen(o, 'G2', viaGrootboek(tx, 'G2')))).ok, true);
  await rust();
  assert.deepEqual([grootboekRijen, o.bewaard('paySaldi')['lid:a'], o.bewaard('payBoekingen').map(r => r.id)], [['G2'], 125, ['G2']]);
});
