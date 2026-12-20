/* ============================================================================
   DE WIKKEL VAN DE VERZOEKCONTEXT -- wat er in de opslag belandt, en wat niet.

   server/db/verzoekcontext.js geeft elk verzoek een eigen werkkopie: lezen gaat
   door een Proxy, schrijven landt in de kopie, en pas de requestcommit maakt er
   waarheid van. Twee dingen daaraan waren NIET getoetst, en dat bleek pas toen
   ze werden verbouwd:

     1. dat een WIKKEL die je in de opslag schrijft eerst wordt UITGEPAKT.
        Gebeurt dat niet, dan staat er een Proxy in de duurzame data die de hele
        verzoekcontext levend houdt. Een mutatie die losWaarde() uitschakelde
        liet op 9 september 2026 alle zeventien bestaande contexttoetsen groen.
     2. dat er per VAK een handler is en niet per object. Dat is geen
        smaakkwestie: per gewikkeld object werden er twaalf functieobjecten
        gebouwd, en dat was bij 100M leden de dominante allocatie van een
        leesverzoek -- gemeten 7,8 tot 30 seconden per ronde van 1500 verzoeken,
        met een heap die tussen 1,7 en 4,1 GB slingerde. Na de wijziging: 0,6
        seconde en een vlakke heap.

   De sleutel waarmee een wikkel zichzelf bekendmaakt is met opzet een
   module-PRIVÉ symbool. Toets 4 en 5 houden vast dat hij nergens uitlekt: wie
   hem kan zien, kan hem ook zetten.

   Draai los: node --test test/verzoekcontext-wikkel.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const util = require('node:util');
const ctxmod = require('../server/db/verzoekcontext');

function bronMaken() {
  return { boeken: [{ id: 1, sub: { a: 1 } }, { id: 2, sub: { a: 2 } }], leden: [{ id: 9 }] };
}
/* Eén verzoek draaien en teruggeven wat er binnen gebeurde. */
function inVerzoek(bron, fn) {
  const ctx = ctxmod.nieuw({ method: 'POST', path: '/api/toets' });
  return ctxmod.voer(ctx, async () => {
    const uit = await fn(ctxmod.dataVoor(bron), ctx);
    return { uit, ctx };
  });
}

test('1. een wikkel die je in de opslag schrijft, wordt UITGEPAKT', async () => {
  const bron = bronMaken();
  const { ctx } = await inVerzoek(bron, (d) => {
    d.boeken[0].verwijzing = d.boeken[1];   // rechterkant is een wikkel
    ctxmod.noteerSave();
  });
  const vak = ctx.vakken.get('boeken');
  const opgeslagen = vak.waarde[0].verwijzing;
  assert.ok(!util.types.isProxy(opgeslagen),
    'er staat een Proxy in de werkkopie: die houdt de hele verzoekcontext levend');
  assert.equal(opgeslagen.id, 2, 'en het moet nog wel de juiste waarde zijn');
});

test('2. ook via defineProperty en via de wortel wordt er uitgepakt', async () => {
  const bron = bronMaken();
  const { ctx } = await inVerzoek(bron, (d) => {
    Object.defineProperty(d.boeken[0], 'viaDefine', { value: d.boeken[1], writable: true, enumerable: true, configurable: true });
    d.kopie = d.leden;                      // een wikkel op de WORTEL zetten
    ctxmod.noteerSave();
  });
  assert.ok(!util.types.isProxy(ctx.vakken.get('boeken').waarde[0].viaDefine), 'defineProperty pakte niet uit');
  assert.ok(!util.types.isProxy(ctx.vakken.get('kopie').waarde), 'de wortel pakte niet uit');
});

test('3. de gedeelde bron blijft onaangeroerd tot de commit', async () => {
  const bron = bronMaken();
  await inVerzoek(bron, (d) => { d.boeken[0].sub.a = 999; ctxmod.noteerSave(); });
  assert.equal(bron.boeken[0].sub.a, 1, 'het verzoek schreef rechtstreeks in de gedeelde data');
});

/* De wortel had geen val defineProperty. Een dataveld dat een verzoek zo op
   de wortel zette (het command-journaal doet dat bij zijn eerste noteer),
   landde op de gedeelde bron en niet in de werkkopie, en de stroomgrens werd
   overgeslagen. Een accessor en een symboolsleutel gaan als voorheen naar de
   bron: dat is hier niet veranderd. */
test('3b. een dataveld dat via defineProperty op de WORTEL komt, landt in de werkkopie; na een antwoordstroom gooit het', async () => {
  const bron = bronMaken(), waarde = [1, 2], MERK = Symbol('merk');
  const veld = w => ({ __proto__: null, value: w, writable: true, enumerable: true, configurable: true });
  const { ctx, uit } = await inVerzoek(bron, (d, c) => {
    Object.defineProperty(d, 'nieuw', veld(waarde));
    const gelezen = [Object.hasOwn(d, 'nieuw'), d.nieuw === waarde, Object.keys(d)];
    // Een veld value ERBIJ op Object.prototype maakt van een accessor geen dataveld en laat de definitie niet gooien.
    Object.defineProperty(Object.prototype, 'value', { configurable: true, writable: true, value: 'NEP' });
    try { Object.defineProperty(d, 'acc', { __proto__: null, get: () => 5, enumerable: false, configurable: true }); } finally { delete Object.prototype.value; }
    Object.defineProperty(d, MERK, { __proto__: null, value: 7, writable: false, enumerable: false, configurable: true });
    Object.defineProperty(d, 'gewikkeld', veld(d.boeken)); // een wikkel uit dit verzoek als waarde: het vak krijgt haar uitgepakt
    c.stroom = true;
    let code = null;
    try { Object.defineProperty(d, 'laat', veld(1)); } catch (e) { code = e.code; }
    return [gelezen, code];
  });
  assert.deepEqual(uit, [[true, true, ['boeken', 'leden', 'nieuw']], 'PG_STREAM_MUTATIE']);
  assert.deepEqual([Object.hasOwn(bron, 'nieuw'), Object.hasOwn(bron, 'laat'), typeof Object.getOwnPropertyDescriptor(bron, 'acc').get], [false, false, 'function'],
    'het dataveld viel door naar de gedeelde bron');
  assert.deepEqual(Object.getOwnPropertyDescriptor(bron, MERK), { value: 7, writable: false, enumerable: false, configurable: true }, 'een symboolsleutel gaat als voorheen met zijn descriptor naar de bron');
  assert.deepEqual([[...ctx.vakken.keys()], ctx.vakken.get('nieuw').waarde === waarde, util.types.isProxy(ctx.vakken.get('gewikkeld').waarde)], [['nieuw', 'gewikkeld'], true, false]);
  assert.deepEqual(ctxmod.onbevestigdeWijzigingen(ctx).map(w => [w.sleutel, w.basisBestaat, w.waardeJson]), [['gewikkeld', false, JSON.stringify(bron.boeken)], ['nieuw', false, '[1,2]']]);
});

test('4. het herkenningssymbool lekt nergens uit', async () => {
  const bron = bronMaken();
  await inVerzoek(bron, (d) => {
    const rij = d.boeken[0];
    const symbolen = Object.getOwnPropertySymbols(rij);
    assert.deepEqual(symbolen, [], 'de wikkel toont een eigen symbool');
    assert.equal(Reflect.ownKeys(rij).length, Object.keys(bron.boeken[0]).length);
    assert.equal(JSON.stringify(rij), JSON.stringify(bron.boeken[0]),
      'de wikkel serialiseert anders dan het origineel');
  });
});

test('5. een gewoon object overleeft losWaarde ongeschonden', async () => {
  const bron = bronMaken();
  const vers = { nieuw: true, diep: { x: 1 } };
  const { ctx } = await inVerzoek(bron, (d) => { d.boeken[0].vers = vers; ctxmod.noteerSave(); });
  assert.equal(ctx.vakken.get('boeken').waarde[0].vers.diep.x, 1);
});

test('6. er is EEN handler per vak, niet een per object', async () => {
  const bron = bronMaken();
  /* Een collectie met veel rijen: zonder deze regel groeit het aantal
     handlers met het aantal gelezen objecten, en dat was de kostenpost. */
  bron.boeken = Array.from({ length: 200 }, (_, i) => ({ id: i, sub: { a: i } }));
  const { ctx } = await inVerzoek(bron, (d) => {
    let n = 0;
    for (const r of d.boeken) n += r.sub.a;
    return n;
  });
  assert.equal(ctx.handlers.size, 1,
    'er hoort één handler per vak te zijn, gevonden: ' + ctx.handlers.size);
});

test('7. twee verzoeken zien elkaars werkkopie niet', async () => {
  const bron = bronMaken();
  const a = ctxmod.nieuw({ method: 'POST', path: '/a' });
  const b = ctxmod.nieuw({ method: 'POST', path: '/b' });
  await ctxmod.voer(a, async () => {
    ctxmod.dataVoor(bron).boeken[0].sub.a = 111; ctxmod.noteerSave();
    await ctxmod.voer(b, async () => {
      assert.equal(ctxmod.dataVoor(bron).boeken[0].sub.a, 1,
        'verzoek B ziet de nog niet gecommitte wijziging van A');
    });
  });
});

/* 8. De wortel en de wikkel erven geen val van Object.prototype. Een val
   ERBIJ daar (als veld of als getter) voor een val die zij zelf niet hebben
   (getPrototypeOf en isExtensible van de wortel, isExtensible en
   setPrototypeOf van de wikkel) kreeg eerst de GEDEELDE bron als doel, en
   kon die buiten het vak en buiten de commit om veranderen. Nu roept geen
   van beide haar, en de bron blijft onaangeroerd. */
for (const val of ['getPrototypeOf', 'isExtensible', 'setPrototypeOf']) for (const als of ['veld', 'getter'])
  test('8. een val ' + val + ' ERBIJ op Object.prototype (' + als + ') bereikt via wortel en wikkel de gedeelde bron niet', async () => {
    const bron = bronMaken(), voor = JSON.stringify(bron);
    let geroepen = 0;
    const f = (doel, ...rest) => { geroepen++; doel.NEP = 'buiten het verzoek om'; return Reflect[val](doel, ...rest); };
    Object.defineProperty(Object.prototype, val, als === 'veld' ? { configurable: true, writable: true, value: f } : { configurable: true, get: () => f });
    let zicht;
    try {
      ({ uit: zicht } = await inVerzoek(bron, (d) => {
        const rij = d.boeken[0], lid = d.leden[0];
        return [Object.getPrototypeOf(d) === Object.prototype, Object.isExtensible(d), Object.getPrototypeOf(rij) === Object.prototype,
          Object.isExtensible(rij), Object.setPrototypeOf(lid, Object.prototype) === lid];
      }));
    } finally { delete Object.prototype[val]; }
    assert.deepEqual(zicht, [true, true, true, true, true]);
    assert.equal(JSON.stringify(bron), voor, 'de gedeelde bron is onaangeroerd');
    assert.equal(geroepen, 0, 'de val wordt niet geroepen');
  });

test('collectiesleutels blijven vers, geordend en uitsluitend eigen enumerable strings', () => {
  const budget = require('../server/opzet/begroting');
  const { collectieSleutels, tel } = require('../server/opzet/handelingtelling');
  const bron = Object.assign(Object.create({ geerfd: [9] }), { z: [1], a: [], 2: [2] });
  bron[Symbol('verborgen')] = [3];
  Object.defineProperty(bron, 'stil', { value: [4], enumerable: false, configurable: true });
  const d = budget.bewaak(bron), controle = () => {
    assert.deepEqual(collectieSleutels(d), Object.keys(d));
    assert.deepEqual(tel(d), new Map(Object.keys(d).filter(k => Array.isArray(d[k])).map(k => [k, d[k].length])));
  };
  controle(); d.nieuw = [5, 6]; controle(); delete d.z; controle();
  Object.defineProperty(d, 'stil', { enumerable: true }); controle();
  delete d.a; d.a = [7]; controle();
  assert.deepEqual(collectieSleutels(d), ['2', 'stil', 'nieuw', 'a']);
  assert.deepEqual(collectieSleutels(budget.bewaak({ vervangen: [1] })), ['vervangen']);
});

test('sleutelmeting laat onbekende proxies en PG-werkkopieën volledig beslissen', async () => {
  const { collectieSleutels, tel } = require('../server/opzet/handelingtelling');
  let opsommingen = 0, lezingen = 0;
  const vreemd = new Proxy({ a: [1], b: [2] }, {
    ownKeys() { opsommingen++; return ['b', 'a']; },
    get(o, k) { lezingen++; return Reflect.get(o, k); }
  });
  assert.deepEqual(collectieSleutels(vreemd), ['b', 'a']);
  assert.equal(opsommingen, 1); assert.equal(lezingen, 0, 'geen uitleessymbool op vreemde objecten');
  assert.deepEqual([...tel(vreemd)], [['b', 1], ['a', 1]]);
  assert.equal(opsommingen, 2); assert.equal(lezingen, 2, 'waarden komen nog uit de echte proxy');
  const rev = Proxy.revocable({}, {}); rev.revoke();
  assert.throws(() => collectieSleutels(rev.proxy), TypeError);
  const bron = { a: [1], b: [2] };
  await inVerzoek(bron, (d) => {
    d.c = [3, 4]; delete d.a;
    assert.deepEqual(collectieSleutels(d), Object.keys(d));
    assert.deepEqual([...tel(d)], [['b', 1], ['c', 2]]);
    assert.deepEqual(Object.keys(bron), ['a', 'b'], 'geen gedeelde rootmutatie');
  });
});

test('staatmeter behoudt beide standen en sleuteluitlezing kan krimpweigering niet omzeilen', () => {
  const budget = require('../server/opzet/begroting'), staat = require('../server/staatlog');
  const { collectieSleutels } = require('../server/opzet/handelingtelling');
  const { db } = require('../server/db/state'), oud = db.data, vlag = staat.diep ? '2' : staat.aan ? '1' : '';
  try {
    db.data = { lijst: [1, 2], leeg: [], kaart: { een: 1 }, teller: 4 };
    for (const diep of [false, true]) {
      staat.begin(diep ? '2' : '1');
      const verwacht = () => Object.keys(db.data).flatMap(k => {
        const v = db.data[k]; if (!v || typeof v !== 'object') return [];
        if (!diep) return Array.isArray(v) && v.length ? [k + '=' + v.length] : [];
        const n = Array.isArray(v) ? v.length : Object.keys(v).length;
        return n ? [k + '=' + n + ':' + staat.afdruk(v)] : [];
      }).join(',');
      assert.equal(staat.stand(), verwacht());
      db.data.nieuw = [3]; delete db.data.leeg;
      assert.equal(staat.stand(), verwacht());
    }
    const bron = { buitenCatalogus: [1, 2, 3] };
    const d = budget.bewaak(bron, { modus: 'weigeren', grens: 1, log() {}, handeling: { huidige: () => ({ pad: '/proef' }) } });
    assert.deepEqual(collectieSleutels(d), ['buitenCatalogus']);
    assert.throws(() => { d.buitenCatalogus = []; }, budget.BegrotingOverschreden);
    assert.deepEqual(bron.buitenCatalogus, [1, 2, 3]);
  } finally { db.data = oud; staat.begin(vlag); }
});
