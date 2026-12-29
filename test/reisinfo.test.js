/* DE REISINFORMATIE (kern/luchthaven/reisinfo.js, reisinfo-overstap.js en
   reisinfo-reis.js): zes antwoorden op een reisdag die elkaar niet tegenspreken.
   Wat hier bewezen wordt:
   - "er is niets te vragen" staat er alleen als de hele reis loopt zoals gepland:
     niet bij een gemiste overstap verderop, niet als een ander deel geschrapt is
     en niet als de terugreis niet meer te halen is;
   - loopt het bord achter, dan weten we ook niet wat uw rechten zijn;
   - wat later vertrekt of landt, noemt de oude tijd, de nieuwe tijd en de reden,
     ook als het niet bij ons vertrekt;
   - na de landing staat er dat de vlucht geland is en op welke band de koffers
     komen;
   - een trein, bus of boot heet nergens vlucht en heeft nergens een airline;
   - er staat nooit dat u kunt kiezen als er bij de order niets te kiezen is;
   - en dat alles in elke stand en voor elk deel van de reis.
   Draai los: node --test test/reisinfo.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const melding = require('./lib/meldingstub');
const crypto = require('node:crypto');
const klok = require('../server/lib/klok');
const tz = require('../server/kern/tijdzone');
const { maakLuchthaven } = require('../server/kern/luchthaven');
const V = require('../server/kern/luchthaven/verbinding');

const BEGIN = Date.now(), DELEN = ['a', 'b', 'c', 'd'];
const dag = n => new Date(BEGIN + n * 86400000).toISOString().slice(0, 10), nl = n => dag(n).split('-').reverse().join('-');
const S = { key: 'x' };
let teller = 0;
const idem = () => 'ri-' + (++teller);
const plek = (label, meer) => Object.assign({ label, lat: 40, lng: 1 }, meer);
/* Zet de klok op een Nederlands uur van een dag, en daarna altijd weer terug. */
const opUur = async (d, uur, fn) => { const echt = klok.nu; klok.nu = () => tz.moment(dag(d), Math.round(uur * 60)).getTime(); try { return await fn(); } finally { klok.nu = echt; } };

function wereld() {
  const db = { data: {} };
  let rij = Promise.resolve();
  const bewerkCollectie = (naam, fn) => (rij = rij.catch(() => {}).then(async () => { await null; const k = structuredClone(db.data[naam] || {}), uit = fn(k); db.data[naam] = k; return uit; }));
  const { lucht } = maakLuchthaven({ db, save() {}, bewerkCollectie, crypto, visumtaakVan: () => null,
    kern: () => ({ reiswereld: { komend: () => ({ komend: [], stil: [] }) }, ervaringLid: { agendaVoor: () => ({ dagen: [] }) }, agenda: { lijst: () => [] }, notify: melding(),
      reiswijzer: p => (p === 'Oslo' ? { ok: true, naam: 'Noorwegen', visum: { tekst: 'visumvrij' } } : { status: 404 }),
      mobiliteitReis: { heelGevolg: () => ({ regels: [], bijkomend: 0 }), heelVolg: async () => ({ verzet: 0, mislukt: [] }) } }) });
  const goed = r => { assert.ok(r.ok, JSON.stringify(r)); return r; };
  const koop = m => Object.assign({ stoelen: 50, prijs: 10000, airline: 'Een' }, m);
  /* van het eigen veld; ertussen; en terug naar het eigen veld */
  const weg = async (nummer, naar, d, tijd) => { const v = goed(lucht.vluchtMaak('t', { nummer, bestemming: naar, datum: dag(d), tijd })).vlucht;
    goed(await lucht.verkoopZet('t', v.id, koop({ aankomst: plek(naar, { minuten: 120 }) }))); return v.id; };
  const tussen = async (nummer, van, naar, d, tijd, m) => goed(await lucht.eldersMaak('t', koop(Object.assign({ nummer, bestemming: naar, datum: dag(d), tijd,
    vertrek: plek(van, { plaats: van }), aankomst: plek(naar, { minuten: 120 }) }, m)))).vluchtId;
  const thuis = async (nummer, van, d, tijd) => { const v = goed(lucht.vluchtMaak('t', { nummer, soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(d), tijd })).vlucht;
    goed(await lucht.verkoopZet('t', v.id, koop({ vertrek: plek(van, { plaats: van, minuten: 120 }) }))); return v.id; };
  const kenmerk = rij => (rij ? V.kenmerk(V.verbinding(db.data.luchthaven, rij.join('+'))) : undefined);
  const maak = async (heen, terug) => goed(await lucht.orderMaak(S, 'Codenaam', { id: heen.join('+'), aantal: 1, prijs: 10000 * (heen.length + (terug || []).length), kenmerk: kenmerk(heen), terugKenmerk: kenmerk(terug), idem: idem(), terug: terug && terug.join('+') })).order;
  const later = async (id, minuten, reden = 'mist') => goed(await lucht.vluchtVertraag('t', id, minuten, reden));
  const status = async (id, naar) => goed(await lucht.vluchtStatus('t', id, naar));
  const zet = (id, m) => Object.assign(db.data.luchthaven.vluchten.find(v => v.id === id), m);
  const duurt = (id, minuten) => { db.data.luchthaven.vluchten.find(v => v.id === id).verkoop.aankomst.minuten = minuten; };
  /* De zes antwoorden bij een deel van de reis, ook op naam (op-tijd heet optijd). */
  const info = async id => {
    const orders = (await lucht.mijnOrders('x')).orders, b = db.data.luchthaven.boekingen.find(q => q.vluchtId === id);
    const r = goed(await lucht.reisinfo('x', b.id, orders)), uit = { order: orders[0], rij: r.antwoorden, grens: r.grens };
    for (const a of r.antwoorden) uit[a.id.replace('-', '')] = a;
    return uit;
  };
  return { db, lucht, goed, weg, tussen, thuis, maak, later, status, zet, duurt, info };
}

/* Een retour: met onze vlucht A1 naar Parijs en met B2 verder naar Oslo, dan met C3
   terug naar Parijs en met D4 naar huis. B2 en C3 zijn een vlucht van dezelfde
   airline (beschermd), of een trein, bus of boot (zelfstandig). */
async function retour({ wijze, b = '14:00', c = '08:00', d = '16:00', terug = 9 } = {}) {
  const w = wereld(), m = wijze ? { wijze, airline: undefined } : {};
  w.a = await w.weg('A1', 'Parijs', 5, '08:00'); w.b = await w.tussen('B2', 'Parijs', 'Oslo', 5, b, m);
  w.c = await w.tussen('C3', 'Oslo', 'Parijs', terug, c, m); w.d = await w.thuis('D4', 'Parijs', terug, d);
  w.order = await w.maak([w.a, w.b], [w.c, w.d]);
  return w;
}
const GEEN_KEUZE = 'We zien nu geen andere verbinding waar u op past. ', RUST = 'Er is nu geen annulering of lange vertraging gemeld';

test('een overstap die u niet haalt: ook bij het stuk ervoor staat wat uw rechten zijn', async () => {
  const w = await retour({ b: '12:00' });
  assert.equal((await w.info(w.a)).rechten.antwoord, RUST + ', dus er is niets te vragen.', 'zolang alles loopt mag het er staan');
  await w.later(w.a, 110);                                   // landt om 11:50, B2 gaat om 12:00
  for (const k of ['a', 'b']) {
    const i = await w.info(w[k]); assert.equal(i.order.status, 'overstap-gemist');
    assert.equal(i.optijd.antwoord, 'U haalt de overstap in Parijs waarschijnlijk niet meer.', k);
    assert.deepEqual([i.rechten.stand, i.rechten.antwoord], ['verwachting', 'De overstap in Parijs is beschermd: de airline hoort u kosteloos een volgende verbinding te geven.'], k);
    assert.equal(i.hulp.antwoord, GEEN_KEUZE + 'De balie van de airline helpt u verder.', k);
    assert.doesNotMatch(JSON.stringify(i.rij), /Kies bij uw order/, 'er is niets te kiezen');
  }
  await w.tussen('B9', 'Parijs', 'Oslo', 5, '17:00');
  for (const k of ['a', 'b']) {
    const i = await w.info(w[k]); assert.equal(i.hulp.antwoord, 'U kunt zelf omboeken naar B9 op ' + nl(5) + ' om 17:00 (NL-tijd).', k);
    for (const a of [i.optijd, i.rechten, i.hulp]) assert.equal(a.doe, 'Kies bij uw order een andere verbinding.', k + ' ' + a.id);
    assert.equal(i.hulp.bron, 'De verkoop van RTG', 'een andere verbinding staat niet op het bord');
  }
  await w.later(w.a, 40);
  const lang = (await w.info(w.a)).rechten;
  assert.match(lang.antwoord, /^De overstap in Parijs is beschermd: .* Bij een lange vertraging hoort u in de regel eten en drinken/, 'een late vlucht en een gemiste overstap zijn allebei waar');
  assert.match(lang.bron, /De afspraken bij uw order; EU-regels/);
  const t = await retour({ wijze: 'trein' }); await t.later(t.a, 200);
  for (const k of ['a', 'b']) assert.match((await t.info(t[k])).rechten.antwoord, /^De overstap in Parijs is zelfstandig: een nieuwe verbinding betaalt u in de regel zelf\./, k);
});

test('drie delen: mist u de tweede overstap, dan zegt het eerste deel dat al', async () => {
  const w = wereld(), ids = [await w.weg('A1', 'Parijs', 5, '08:00'), await w.tussen('B2', 'Parijs', 'Oslo', 5, '12:00'), await w.tussen('C3', 'Oslo', 'Bergen', 5, '16:00')];
  await w.maak(ids); await w.later(ids[1], 100);             // B2 landt om 15:40, C3 gaat om 16:00
  for (const id of ids) {
    const i = await w.info(id); assert.equal(i.order.status, 'overstap-gemist');
    assert.equal(i.optijd.antwoord, 'U haalt de overstap in Oslo waarschijnlijk niet meer.');
    assert.match(i.rechten.antwoord, /^De overstap in Oslo is beschermd/); assert.match(i.hulp.antwoord, /helpt u verder/);
  }
});

test('een ander deel is geschrapt: elk deel zegt dat, en noemt dezelfde keuze', async () => {
  const w = await retour(); await w.weg('A9', 'Parijs', 5, '09:00'); await w.status(w.a, 'geannuleerd');
  const b = await w.info(w.b); assert.equal(b.order.status, 'vlucht-vervallen');
  assert.deepEqual([b.optijd.stand, b.optijd.antwoord], ['zeker', 'A1 van RTG Airport naar Parijs gaat niet door.']);
  assert.deepEqual([b.rechten.antwoord, b.rechten.doe], ['A1 van RTG Airport naar Parijs gaat niet door.', 'Kijk bij de vragen over A1 wat uw rechten zijn.']);
  assert.equal(b.hulp.antwoord, 'U kunt zelf omboeken naar A9 op ' + nl(5) + ' om 09:00.');
  const a = await w.info(w.a); assert.equal(a.hulp.antwoord, b.hulp.antwoord); assert.match(a.rechten.antwoord, /^Bij een geschrapte vlucht/);
  assert.deepEqual([a.optijd.stand, a.mee.antwoord], ['zeker', 'Deze vlucht gaat niet door.']);

  const x = await retour(); await x.status(x.b, 'geannuleerd');
  const voor = await x.info(x.a);
  assert.equal(voor.optijd.antwoord, 'B2 van Parijs naar Oslo gaat niet door.', 'geen 240 minuten om over te stappen op iets dat niet gaat');
  assert.equal(voor.rechten.doe, 'Kijk bij de vragen over B2 wat uw rechten zijn.'); assert.equal(voor.hulp.antwoord, GEEN_KEUZE + 'De balie van de airline helpt u verder.');
  /* De terugreis zelf gaat door; daar staat het alleen bij de rechten. */
  const c = await x.info(x.c); assert.match(c.optijd.antwoord, /^In Parijs heeft u 240 minuten/); assert.equal(c.rechten.antwoord, 'B2 van Parijs naar Oslo gaat niet door.');
  const e = (await x.info(x.b)).vlucht; assert.equal(e.bron, 'De opgave van de vervoerder, niet live', 'B2 staat niet op ons bord');
});

test('een terugreis die niet meer te halen is staat bij elk deel, met de keuze voor de terugreis', async () => {
  const w = await retour({ terug: 5, c: '18:00', d: '23:30' }); await w.later(w.b, 110);   // landt om 17:50
  for (const k of DELEN) {
    const i = await w.info(w[k]); assert.deepEqual([i.order.status, i.order.terugStatus], ['actief', 'terugreis-gemist']);
    assert.equal(i.optijd.antwoord, 'Uw heenreis komt waarschijnlijk te laat aan voor uw terugreis.', k);
    assert.equal(i.rechten.antwoord, 'Uw terugreis is beschermd: de airline hoort u kosteloos een volgende verbinding te geven.', k);
    assert.equal(i.hulp.antwoord, GEEN_KEUZE + 'De balie van de airline helpt u verder.', k);
  }
  await w.tussen('C9', 'Oslo', 'Parijs', 6, '08:00'); await w.thuis('D9', 'Parijs', 6, '16:00');
  for (const k of DELEN) {
    const i = await w.info(w[k]); assert.equal(i.hulp.antwoord, 'U kunt uw terugreis omboeken naar C9 op ' + nl(6) + ' om 08:00 (NL-tijd).', k); assert.equal(i.hulp.doe, 'Kies bij uw order een andere terugreis.', k);
  }
  /* Landt de heenreis bij ons, dan blijft dit ook na de landing het antwoord. */
  const x = wereld(); x.a = await x.thuis('A1', 'Parijs', 5, '10:00'); x.d = await x.weg('D4', 'Parijs', 5, '12:00');
  await x.maak([x.a], [x.d]); await x.later(x.a, 110); await x.status(x.a, 'geland');
  assert.equal((await x.info(x.a)).optijd.antwoord, 'Uw heenreis komt waarschijnlijk te laat aan voor uw terugreis.');
});

test('het bord loopt achter: dan weten we ook niet wat uw rechten zijn', async () => {
  const w = await retour(), STIL = 'Dat weten we nog niet: het bord is niet bijgewerkt.';
  await opUur(5, 12.5, async () => {                         // vertrek was om 08:00, en hij staat nog op gepland
    const a = await w.info(w.a); assert.match(a.vlucht.antwoord, /08:00 is voorbij, maar het bord is niet bijgewerkt/);
    for (const q of [a.optijd, a.rechten]) assert.deepEqual([q.stand, q.antwoord, q.bron], ['onbekend', STIL, 'Bord van RTG Airport']);
    assert.equal(a.rechten.doe, 'Duurt het lang, vraag dan de airline wat u kunt krijgen.');
    const b = await w.info(w.b);
    for (const q of [b.optijd, b.rechten]) assert.deepEqual([q.stand, q.antwoord], ['onbekend', 'Dat weten we nog niet: het bord is voor A1 niet bijgewerkt.'], 'bij het volgende deel weten we het dan ook niet');
  });
  await opUur(9, 17, async () => {
    const d = await w.info(w.d); assert.match(d.vlucht.antwoord, /^Dat weten we nog niet: de landingstijd van 16:00 is voorbij/);
    for (const q of [d.vlucht, d.optijd, d.rechten]) assert.equal(q.stand, 'onbekend');
  });
  await w.later(w.a, 150);
  await opUur(5, 12.5, async () => { const r = (await w.info(w.a)).rechten; assert.equal(r.stand, 'onbekend', 'ook met een gemelde vertraging'); assert.match(r.antwoord, /niet bijgewerkt\. Bij een lange vertraging/); });
  /* Loopt het bord voor de heenreis achter, dan loopt niet alles zoals gepland. */
  const x = wereld(); x.a = await x.thuis('A1', 'Parijs', 5, '10:00'); x.d = await x.weg('D4', 'Parijs', 7, '12:00'); await x.maak([x.a], [x.d]);
  assert.equal((await x.info(x.d)).rechten.antwoord, RUST + ', dus er is niets te vragen.');
  await opUur(5, 12, async () => assert.equal((await x.info(x.d)).rechten.antwoord, RUST + '.'));
});

test('wat later gaat, noemt de oude tijd, de nieuwe tijd en de reden, ook van elders', async () => {
  for (const wijze of [undefined, 'trein', 'bus', 'boot']) {
    const w = await retour({ wijze });
    assert.equal((await w.info(w.b)).vlucht.antwoord, 'B2 vertrekt volgens de dienstregeling om 14:00 op ' + nl(5) + ' uit Parijs, Nederlandse tijd.');
    await w.later(w.b, 180, 'storing');
    const v = (await w.info(w.b)).vlucht;
    assert.deepEqual([v.stand, v.antwoord], ['verwachting', 'B2 vertrekt naar verwachting om 17:00 op ' + nl(5) + ' uit Parijs, Nederlandse tijd. Gepland was 14:00; 180 minuten later door: storing.'], wijze || 'vlucht');
    if (wijze) { await w.later(w.a, 150); const r = (await w.info(w.b)).rechten; assert.match(r.antwoord, new RegExp('^Voor een ' + wijze + ' gelden andere regels'), 'de eigen vertraging gaat voor die van een ander deel'); assert.equal(r.doe, 'Vraag het de vervoerder en bewaar uw bonnen.'); }
    await w.later(w.d, 45);
    assert.equal((await w.info(w.d)).vlucht.antwoord, 'D4 landt volgens ons bord om 16:45 op ' + nl(9) + '. Gepland was 16:00; 45 minuten later door: mist. Vertrek uit Parijs: 14:45 op ' + nl(9) + ', Nederlandse tijd.');
    /* Na die nieuwe tijd weten we het niet meer: elders hebben we geen bord. */
    await w.status(w.a, 'inchecken'); w.zet(w.a, { status: 'vertrokken' });
    await opUur(5, 17.5, async () => { const i = await w.info(w.b);
      assert.equal(i.vlucht.antwoord, 'Dat weten we nog niet: de vertrektijd van 17:00 (Nederlandse tijd) is voorbij, en een live bron hebben we niet.');
      for (const q of [i.vlucht, i.rechten]) assert.equal(q.stand, 'onbekend'); });
  }
});

test('na de landing: geland, geen inchecken meer, en de band waar de koffers komen', async () => {
  const w = await retour();
  assert.equal((await w.info(w.d)).koffer.antwoord, 'Dat weten we pas na de landing. Dan noemt het bord de bagageband.');
  await opUur(9, 16.3, async () => {
    for (const [status, stand, komt] of [['geland', 'verwachting', 'komen'], ['bagage-op-band', 'zeker', 'komen'], ['afgerond', 'zeker', 'kwamen']]) {
      await w.status(w.d, status); const i = await w.info(w.d), band = w.db.data.luchthaven.vluchten.find(v => v.id === w.d).band; assert.ok(band);
      assert.deepEqual([i.vlucht.stand, i.vlucht.antwoord, i.vlucht.doe], ['zeker', 'D4 is geland.', ''], status);
      assert.deepEqual([i.koffer.stand, i.koffer.antwoord, i.koffer.bron], [stand, 'De koffers van deze vlucht ' + komt + ' op band ' + band + '.', 'Bord van RTG Airport'], status);
      for (const q of [i.mee, i.optijd]) assert.deepEqual([q.stand, q.antwoord], ['zeker', 'Deze vlucht is al geland.'], status);
      assert.doesNotMatch(JSON.stringify(i.rij), /checkt in|inchecken|bagagekelder/, status);
    }
  });
});

test('een trein, bus of boot heet nergens vlucht en heeft nergens een airline', async () => {
  for (const wijze of ['trein', 'bus', 'boot']) {
    const w = await retour({ wijze }), kijk = async () => { const i = await w.info(w.b), tekst = JSON.stringify([i.rij, i.grens]).replace('"id":"vlucht"', '').replace('andere regels dan voor een vlucht', '');
      assert.doesNotMatch(tekst, /vlucht|airline/i, wijze); return i; };
    const i = await kijk(); assert.match(i.mee.antwoord, /^Noorwegen: visumvrij/); assert.match(i.mee.doe, /De vervoerder beslist of u mee mag\.$/); assert.equal(i.vlucht.vraag, 'Waar is mijn ' + wijze + '?');
    await w.later(w.b, 60); await kijk();
    await w.status(w.b, 'geannuleerd');
    const x = await kijk(); assert.deepEqual([x.optijd.stand, x.optijd.antwoord], ['zeker', 'Deze ' + wijze + ' gaat niet door.']);
    assert.equal(x.hulp.antwoord, GEEN_KEUZE + 'De vervoerder helpt u verder.'); assert.match(x.rechten.doe, /Vraag het de vervoerder/);
    assert.equal((await w.info(w.a)).hulp.antwoord, GEEN_KEUZE + 'De vervoerder helpt u verder.', 'en bij de vlucht ervoor stuurt niemand u naar de verkeerde balie');
  }
});

test('zelf geannuleerd, te laat om in te checken, en een boeking zonder order', async () => {
  const w = await retour(), p = (await w.lucht.orderVoorstel(S, w.order.id, { soort: 'annuleer' })).voorstel;
  w.zet(w.a, { status: 'boarding' });
  const laat = await w.info(w.a); assert.equal(laat.vlucht.doe, 'Het inchecken is gesloten. Ga naar de balie van de airline.', 'niet naar de gate zonder instapkaart');
  assert.deepEqual([laat.koffer.stand, laat.koffer.antwoord], ['zeker', 'Bij ons heeft u geen koffer ingeleverd.']);
  w.zet(w.a, { status: 'gepland' });
  w.goed(await w.lucht.orderWijzig(S, w.order.id, { soort: 'annuleer', versie: p.versie, verschil: p.verschil, kenmerk: p.kenmerk, bijkomend: p.gevolgen.bijkomend, idem: idem() }));
  for (const k of DELEN) {
    const i = await w.info(w[k]); for (const q of [i.mee, i.optijd]) assert.deepEqual([q.stand, q.antwoord, q.bron], ['zeker', 'Deze boeking is geannuleerd.', 'Uw boeking bij RTG'], k);
    assert.match(i.rechten.antwoord, /^Deze boeking is geannuleerd\. Wat u terugkrijgt, hangt af van de voorwaarden/); assert.equal(i.vlucht.doe, '', 'inchecken hoeft niet meer');
  }
  w.zet(w.d, { status: 'bagage-op-band', band: 3 }); assert.doesNotMatch((await w.info(w.d)).koffer.antwoord, /band/, 'er staat niets van u op de band');
  /* Zonder order is er niets gezocht, en dan zeggen we ook niet dat er niets is. */
  const los = wereld(), id = los.goed(los.lucht.vluchtMaak('t', { nummer: 'L1', bestemming: 'Oslo', datum: dag(5), tijd: '10:00' })).vlucht.id;
  los.goed(await los.lucht.boek(S, 'Codenaam', id)); await los.status(id, 'geannuleerd');
  assert.equal((await los.info(id)).hulp.antwoord, 'De balie van de airline helpt u verder.');
});

test('stapt u bij ons over, dan kennen we het stuk ervoor, en na vertrek telt dat niet meer', async () => {
  const w = wereld(); w.a = await w.thuis('A1', 'Parijs', 5, '10:00'); w.b = await w.weg('B2', 'Rome', 5, '14:00'); await w.maak([w.a, w.b]);
  w.db.data.luchthaven.security.push({ id: 'f1', naam: 'Filter 1', open: true, wachtMinuten: 8 });
  const i = await w.info(w.b); assert.match(i.optijd.antwoord, /^De controle duurt nu ongeveer 8 minuten\. U heeft hiervoor 240 minuten in RTG Airport/);
  assert.doesNotMatch(i.optijd.antwoord, /kennen we hier niet/);
  await opUur(5, 10.2, async () => { await w.status(w.a, 'geland'); assert.equal((await w.info(w.a)).koffer.doe, 'Stapt u over, dan gaat uw koffer meestal door. Controleer het label.'); });
  w.zet(w.b, { status: 'vertrokken' }); assert.doesNotMatch((await w.info(w.b)).optijd.antwoord, /U heeft hiervoor/);
});

/* Alle zes de antwoorden naast elkaar, in elke stand en voor elk deel. `stand` is het
   oordeel van de order zelf (heen, terug): is een geval niet meer wat zijn naam zegt,
   dan zakt de proef daarop. */
const LOOPT = 'actief', MIST = 'overstap-gemist', LAAT = 'terugreis-gemist', WEG = 'vlucht-vervallen', ELK = async (w, minuten) => { for (const k of DELEN) await w.later(w[k], minuten); };
const GEVALLEN = [
  { naam: 'gewoon', rustig: true },
  ...DELEN.map(k => ({ naam: 'alleen ' + k + ' iets later', doe: w => w.later(w[k], 30) })),
  { naam: 'veel later', tijden: { b: '18:00', d: '21:00' }, doe: w => ELK(w, 180) },
  ...DELEN.map(k => ({ naam: 'geschrapt ' + k, stand: 'ab'.includes(k) ? [WEG, LOOPT] : [LOOPT, WEG], doe: w => w.status(w[k], 'geannuleerd') })),
  { naam: 'geschrapt met een keuze', stand: [WEG, LOOPT], doe: async (w, m) => { await w.tussen('B9', 'Parijs', 'Oslo', 5, '17:00', m); await w.status(w.b, 'geannuleerd'); } },
  { naam: 'krappe overstap', krap: true, doe: (w, m) => w.later(w.a, m.wijze ? 175 : 200) },
  { naam: 'gemiste overstap heen', stand: [MIST, LOOPT], doe: w => w.later(w.a, 230) },
  { naam: 'gemiste overstap terug', stand: [LOOPT, MIST], doe: w => w.later(w.c, 230) },
  /* Ook als niemand een vertraging meldde: het gaat om hoe de reis ervoor staat. */
  { naam: 'krappe overstap zonder melding', krap: true, doe: (w, m) => w.duurt(w.a, m.wijze ? 295 : 320) },
  { naam: 'gemiste overstap terug zonder melding', stand: [LOOPT, MIST], doe: w => w.duurt(w.c, 350) },
  { naam: 'gemiste overstap met een keuze', stand: [MIST, LOOPT], doe: async (w, m) => { await w.tussen('B9', 'Parijs', 'Oslo', 5, '19:00', m); await w.later(w.a, 230); } },
  { naam: 'terugreis niet te halen', stand: [LOOPT, LAAT], tijden: { terug: 5, c: '17:15', d: '23:30' }, doe: w => w.later(w.b, 60) },
  { naam: 'bord achter op de heenreis', uur: [5, 11] },
  { naam: 'bord achter op de terugreis', uur: [9, 17], doe: w => w.zet(w.a, { status: 'vertrokken' }) },
  ...['geland', 'bagage-op-band', 'afgerond'].map(status => ({ naam: status, rustig: true, uur: [9, 16.3], doe: w => { w.zet(w.a, { status: 'vertrokken' }); w.zet(w.d, { status, band: 3 }); } }))
];
test('alle zes de antwoorden naast elkaar: in geen enkele stand spreekt er een een ander tegen', async () => {
  for (const wijze of [undefined, 'trein']) for (const { naam, rustig = false, krap, stand = [LOOPT, LOOPT], tijden, uur, doe } of GEVALLEN) {
    const w = await retour(Object.assign({ wijze }, tijden)); if (doe) await doe(w, wijze ? { wijze, airline: undefined } : {});
    const kijk = async () => { for (const k of DELEN) {
      const i = await w.info(w[k]), waar = [wijze || 'vlucht', naam, k].join(' / ');
      assert.deepEqual([i.order.status, i.order.terugStatus], stand, waar);
      assert.deepEqual(i.rij.map(q => q.id), ['mee', 'vlucht', 'koffer', 'op-tijd', 'rechten', 'hulp'], waar);
      for (const q of i.rij) {
        assert.ok(['zeker', 'verwachting', 'onbekend'].includes(q.stand) && q.antwoord && q.bron, waar + ' ' + q.id);
        assert.doesNotMatch([q.vraag, q.antwoord, q.doe, q.bron].join(' '), /undefined|null|NaN|-\d+ minuten|[\u2013\u2014]/, waar + ' ' + q.id);
      }
      const alles = i.rij.map(q => [q.vraag, q.antwoord, q.doe].join(' ')).join(' ');
      assert.equal(/niets te vragen/.test(alles), rustig && k === 'a', waar + ': niets te vragen, alleen als alles loopt zoals gepland');
      const mis = /gaat niet door|waarschijnlijk/.test(i.optijd.antwoord);
      assert.equal(/omboeken naar|helpt u verder/.test(i.hulp.antwoord), mis, waar + ': wie het niet haalt, leest wie er verder helpt; wie het wel haalt, niet');
      if (mis) assert.doesNotMatch(i.rechten.antwoord, /geen annulering/, waar);
      if (krap && 'ab'.includes(k)) { assert.match(i.optijd.doe, /^Dit is krap/, waar); assert.doesNotMatch(i.optijd.antwoord, /waarschijnlijk/, waar); }
      if (/Kies bij uw order/.test(alles)) assert.match(i.hulp.antwoord, /omboeken naar/, waar + ': kiezen kan alleen als er iets te kiezen is');
      if (i.vlucht.stand === 'onbekend') assert.equal(i.rechten.stand, 'onbekend', waar + ': weten we niet waar hij is, dan ook niet wat u kunt krijgen');
      if (/is geland/.test(i.vlucht.antwoord)) assert.doesNotMatch(alles, /checkt in|landt/, waar);
      if (wijze && 'bc'.includes(k)) assert.doesNotMatch(alles.replace('andere regels dan voor een vlucht', ''), /vlucht|airline/i, waar);
    } };
    await (uur ? opUur(...uur, kijk) : kijk());
  }
});
