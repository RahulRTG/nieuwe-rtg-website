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

   Toets 9 gaat over een verzoek dat onderweg op iets WACHT. Een ander verzoek kan
   dan een nieuwe versie van dezelfde collectie bewaren, en een verwijzing van
   daarvoor staat niet in die nieuwe versie. De schrijfactie viel terug op de
   wortel van de collectie: van vijf zaken bleven er drie over, en het antwoord
   was 200.

   Toets 10 gaat over een object uit de ENE collectie dat in een ANDERE wordt gezet.
   Zolang het in zijn eigen collectie nog niet gewijzigd is, bestaat er geen
   werkkopie van. Uitgepakt kwam daar het gedeelde object te hangen: de volgende
   schrijfactie trof iedereen, zonder commit. Daar blijft de wikkel dus staan (zie
   ook 3b). Duurzaam wordt hij niet: de commit bewaart en publiceert JSON.

   Draai los: node --test test/verzoekcontext-wikkel.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const util = require('node:util');
const ctxmod = require('../server/db/verzoekcontext');
const { voegVeilig } = require('../server/pg/verzoekmerge');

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
    d.kopie = d.boeken;                     // een wikkel op de WORTEL zetten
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
  assert.deepEqual([[...ctx.vakken.keys()], ctx.vakken.get('nieuw').waarde === waarde, util.types.isProxy(ctx.vakken.get('gewikkeld').waarde)], [['nieuw', 'gewikkeld'], true, true]);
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

/* 9. Twee verzoeken tegelijk. `anderBewaart` doet wat de commit van een ander doet:
   de collectie wordt vervangen. `naCommit` rekent uit wat er in de database staat
   als dit verzoek daarna commit, met de samenvoeging van de requestcommit zelf. */
const zaken = () => [1, 2, 3, 4, 5].map(n => ({ id: 'Z' + n, naam: 'Zaak ' + n, berichten: [{ id: 'b' + n }] }));
function anderBewaart(bron, sleutel, werk) {
  const vers = JSON.parse(JSON.stringify(bron[sleutel]));
  werk(vers); bron[sleutel] = vers;
}
function naCommit(ctx, bron, sleutel) {
  const w = ctxmod.wijzigingen(ctx).filter(x => x.sleutel === sleutel);
  assert.ok(w.length, 'er is niets om te bewaren van ' + sleutel);
  return w.reduce((stand, x) => JSON.parse(JSON.stringify(voegVeilig(JSON.parse(x.basisJson), JSON.parse(x.waardeJson), stand, sleutel))),
    JSON.parse(JSON.stringify(bron[sleutel])));
}

test('9a. wie tijdens het wachten een lijst vasthoudt, schrijft op zijn eigen plek en niet tussen de rijen van de collectie', async () => {
  const bron = { zaken: zaken() };
  const { ctx } = await inVerzoek(bron, async (d) => {
    const zaak = d.zaken.find(z => z.id === 'Z2');
    await null;
    anderBewaart(bron, 'zaken', v => { v[4].naam = 'Zaak vijf'; });
    zaak.berichten.push({ id: 'nieuw' });
    zaak.naam = 'Zaak twee';
    ctxmod.noteerSave();
    assert.deepEqual(d.zaken.map(z => z.id), ['Z1', 'Z2', 'Z3', 'Z4', 'Z5'], 'het verzoek zelf ziet een heel andere lijst');
    assert.equal(d.zaken[1].berichten.length, 2, 'het verzoek leest zijn eigen wijziging niet terug');
  });
  const na = naCommit(ctx, bron, 'zaken');
  assert.deepEqual(na.map(z => z.id), ['Z1', 'Z2', 'Z3', 'Z4', 'Z5']);
  assert.deepEqual([na[1].naam, na[1].berichten.map(b => b.id), na[4].naam], ['Zaak twee', ['b2', 'nieuw'], 'Zaak vijf'],
    'de eigen wijziging en die van de ander horen er allebei te staan');
});

test('9b. hetzelfde in een kaart: de sleutel komt niet in de wortel terecht, ook niet via defineProperty en delete', async () => {
  const bron = { kamers: { W1: { c: { titel: 'oud', weg: 1, plat: 1 } }, W2: { c: { titel: 'x' } } } };
  const { ctx } = await inVerzoek(bron, async (d) => {
    const c = d.kamers.W1.c;
    await null;
    anderBewaart(bron, 'kamers', v => { v.W2.c.titel = 'y'; });
    c.titel = 'NIEUW'; delete c.weg;
    Object.defineProperty(c, 'plat', { value: 2, writable: true, enumerable: true, configurable: true });
    ctxmod.noteerSave();
  });
  assert.deepEqual(naCommit(ctx, bron, 'kamers'), { W1: { c: { titel: 'NIEUW', plat: 2 } }, W2: { c: { titel: 'y' } } });
});

test('9c. staat het object ook in de nieuwe versie, dan bouwt het verzoek daarop verder en verliest het niets uit het oog', async () => {
  const bron = { kaart: { a: { n: 1 }, b: { n: 1 } } };
  const { ctx } = await inVerzoek(bron, async (d) => {
    const b = d.kaart.b;
    await null;
    bron.kaart = { a: { n: 2 }, b: bron.kaart.b };   // een vroege eigen commit laat ongewijzigde stukken staan
    assert.equal(d.kaart.b, b, 'hetzelfde object hoort dezelfde wikkel te houden');
    b.n = 5; ctxmod.noteerSave();
    assert.deepEqual([d.kaart.a.n, d.kaart.b.n, b.n], [2, 5, 5]);
  });
  const w = ctxmod.wijzigingen(ctx)[0];
  assert.deepEqual([JSON.parse(w.basisJson), JSON.parse(w.waardeJson)], [{ a: { n: 2 }, b: { n: 1 } }, { a: { n: 2 }, b: { n: 5 } }]);
});

test('9d. schreef het verzoek al in de nieuwe versie, dan landt een oudere verwijzing ernaast, en wat echt botst blijft een botsing', async () => {
  const doe = async (werk) => {
    const bron = { zaken: zaken() };
    const { ctx } = await inVerzoek(bron, async (d) => {
      const oud = d.zaken[1], lijst = oud.berichten;
      await null;
      anderBewaart(bron, 'zaken', v => { v[1].naam = 'door een ander'; });
      d.zaken[0].naam = 'vers'; ctxmod.noteerSave();
      werk(oud, lijst, d);
    });
    assert.deepEqual(bron.zaken.map(z => z.naam), ['Zaak 1', 'door een ander', 'Zaak 3', 'Zaak 4', 'Zaak 5'], 'de gedeelde bron bleef niet heel');
    return naCommit(ctx, bron, 'zaken');
  };
  const na = await doe((oud, lijst, d) => {
    lijst.push({ id: 'y' });
    Object.defineProperty(oud, 'z', { value: 1, writable: true, enumerable: true, configurable: true });
    oud.sinds = 'vandaag'; delete oud.sinds;
    assert.deepEqual([oud.naam, oud.z, lijst.length, d.zaken[0].naam], ['Zaak 2', 1, 2, 'vers'], 'elke verwijzing leest terug wat er langs haar is geschreven');
  });
  assert.deepEqual([na.map(z => z.naam), na[1].berichten.map(b => b.id), na[1].z, Object.keys(na)],
    [['vers', 'door een ander', 'Zaak 3', 'Zaak 4', 'Zaak 5'], ['b2', 'y'], 1, ['0', '1', '2', '3', '4']]);
  for (const werk of [(oud) => { oud.naam = 'x'; }, (oud) => { delete oud.naam; }])
    await assert.rejects(doe(werk), { code: 'PG_REQUEST_CONFLICT' }, 'hetzelfde veld dat een ander intussen wijzigde');
});

test('9e. een object dat uit de gedeelde lijst is gehaald, krijgt geen schrijfactie meer; na het verzoek gaat zij nergens heen', async () => {
  const bron = { zaken: zaken() };
  let laat;
  const { ctx } = await inVerzoek(bron, async (d) => {
    const weg = d.zaken[4];
    await null;
    bron.zaken.pop();                                 // werk buiten een verzoek om wijzigt de lijst op haar plek
    assert.throws(() => { weg.naam = 'x'; }, { code: 'PG_REQUEST_CONFLICT' });
    laat = () => { weg.naam = 'te laat'; return weg.naam; };
  });
  ctxmod.sluit(ctx);
  assert.equal(laat(), 'Zaak 5');
  assert.deepEqual(bron.zaken.map(z => z.naam), ['Zaak 1', 'Zaak 2', 'Zaak 3', 'Zaak 4']);
});

/* `lijst = lijst.filter(...)` en dan de hele lijst terugzetten is gewoon hier. Was de lijst van voor
   het wachten, dan haalde dat stil weg wat een ander intussen had toegevoegd. */
test('9f. een lijst of kaart van voor het wachten in haar geheel terugzetten draait het werk van een ander niet terug', async () => {
  for (const eerstVers of [false, true]) {
    const bron = { zaken: zaken(), kaart: { a: { n: 1 }, b: { n: 1 } } };
    const { ctx } = await inVerzoek(bron, async (d) => {
      const lijst = d.zaken, kaart = d.kaart;
      await null;
      anderBewaart(bron, 'zaken', v => { v.push({ id: 'Z6', naam: 'van een ander', berichten: [] }); v[2].naam = 'Zaak drie'; });
      anderBewaart(bron, 'kaart', v => { v.c = { n: 3 }; });
      if (eerstVers) { d.zaken[4].naam = 'Zaak vijf'; d.kaart.b.n = 2; }
      d.zaken = lijst.filter(z => z.id !== 'Z1');
      d.kaart = Object.fromEntries(Object.entries(kaart).filter(([k]) => k !== 'a'));
      ctxmod.noteerSave();
    });
    assert.deepEqual(naCommit(ctx, bron, 'zaken').map(z => z.id + ' ' + z.naam),
      ['Z2 Zaak 2', 'Z3 Zaak drie', 'Z4 Zaak 4', 'Z5 ' + (eerstVers ? 'Zaak vijf' : 'Zaak 5'), 'Z6 van een ander']);
    assert.deepEqual(naCommit(ctx, bron, 'kaart'), { b: { n: eerstVers ? 2 : 1 }, c: { n: 3 } });
  }
  // Een lijst uit een ANDERE collectie zegt niets over deze: die vervangt gewoon.
  const bron = { zaken: zaken(), oud: [{ id: 'O1' }] };
  const { ctx } = await inVerzoek(bron, (d) => { d.oud = d.zaken.filter(z => z.id === 'Z2'); ctxmod.noteerSave(); });
  assert.deepEqual(naCommit(ctx, bron, 'oud').map(z => z.id), ['Z2']);
});

test('9g. bevriezen treft nooit de gedeelde data: het gooit bij wie het doet, en een ander kan de rij gewoon wijzigen', async () => {
  const bron = { zaken: zaken() };
  await inVerzoek(bron, (d) => {
    for (const wat of [() => Object.freeze(d.zaken[0]), () => Object.freeze(d.zaken), () => Object.seal(d.zaken[0].berichten), () => Object.freeze(d)])
      assert.throws(wat, TypeError);
  });
  assert.deepEqual([bron, bron.zaken, bron.zaken[0], bron.zaken[0].berichten].map(Object.isExtensible), [true, true, true, true]);
  const { ctx } = await inVerzoek(bron, (d) => { d.zaken[0].naam = 'gewijzigd'; ctxmod.noteerSave(); });
  assert.equal(naCommit(ctx, bron, 'zaken')[0].naam, 'gewijzigd');
});

test('10. een object uit een andere collectie blijft een wikkel: een latere wijziging raakt de gedeelde data niet en gaat nergens verloren', async () => {
  const bron = { actief: [{ id: 1, naam: 'Een' }, { id: 2, naam: 'Twee' }], archief: [], leden: [{ id: 9 }] };
  const voor = JSON.stringify(bron);
  const { ctx } = await inVerzoek(bron, d => {
    const rij = d.actief[0];
    d.archief.push(rij);
    d.archief[0].klaar = 'via het archief';
    rij.naam = 'via de lijst';
    d.actief.splice(0, 1);
    d.kopie = d.leden;
    d.kopie[0].naam = 'via de wortel';
    Object.defineProperty(d.archief[0], 'lid', { value: d.leden[0], writable: true, enumerable: true, configurable: true });
    d.archief[0].lid.pas = 'rtg';
    ctxmod.noteerSave();
  });
  assert.equal(JSON.stringify(bron), voor, 'er kwam iets in de gedeelde data zonder commit');
  const lid = { id: 9, naam: 'via de wortel', pas: 'rtg' };
  assert.deepEqual(Object.fromEntries(ctxmod.wijzigingen(ctx).map(w => [w.sleutel, JSON.parse(w.waardeJson)])), {
    actief: [{ id: 2, naam: 'Twee' }],
    archief: [{ id: 1, naam: 'via de lijst', klaar: 'via het archief', lid }],
    kopie: [lid], leden: [lid]
  });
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
