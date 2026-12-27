/* DE HELE REIS IN EEN KEER (kern/mobiliteit/heelreis*.js): vlucht, ritten en
   kaartjes van losse vervoerders als een geheel. Wat hier bewezen wordt:
   - heel of niets: welk onderdeel ook weigert of omvalt, er blijft niets staan
     en een al betaald kaartje wordt terugbetaald;
   - een uitval halverwege is op te ruimen zonder iets dubbel te doen;
   - dezelfde tik boekt een keer, ook tegelijk;
   - een andere vlucht neemt de ritten mee, na akkoord en met hun kosten;
   - over HTTP: van plan tot verplaatsen, met echte kaartverkoop.
   Draai los: node --test test/heelreis.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const S = { key: 'lid1', tier: 'rtg' };

/* Een wereld met een namaakvlucht, -rit en -kaartje die elk kunnen weigeren of
   omvallen, zodat elke breuk op elke plek te zetten is. */
function wereld(breuk = {}, bewaard = null) {
  const db = { data: bewaard?.data || { mobHeleReizen: [], mobOpdrachten: [] } };
  const orders = new Map(bewaard?.orders), kaarten = new Map(bewaard?.kaarten);
  const boekingen = bewaard?.boekingen || [], terugboekingen = new Map(bewaard?.terugboekingen);
  let teller = bewaard?.teller || 0, klokt = bewaard?.klokt || Date.now(), beurt = {};
  const breek = (soort, fase) => { const nr = beurt[soort + fase] = (beurt[soort + fase] || 0) + 1, b = breuk[soort + fase];
    if (b && b.nr === nr) { if (b.val) throw new Error('uitval'); return { status: 409, error: 'nee' }; } return null; };
  const plek = (label, x) => ({ lat: 38 + x, lng: 1, label });
  const vlucht = { id: 'v1', nummer: 'RT1', bestemming: 'Porto', prijs: 10000, vertrekAt: new Date(klokt + 5 * 86400000).toISOString(),
    aankomstAt: new Date(klokt + 5 * 86400000 + 7200000).toISOString(), aankomst: plek('Porto', 3) };
  const lucht = { plek: () => ({ zaak: 'LUCHT' }), reisVlucht: () => vlucht,
    async orderMaak(s, c, d) {
      const al = [...orders.values()].find(o => o.idem === d.idem); if (al) return { ok: true, order: al };
      const b = breek('vlucht', 'leg'); if (b) return b;
      const o = { id: 'o' + (++teller), idem: d.idem, status: 'actief', vlucht: { id: 'v1', nummer: 'RT1', bestemming: 'Porto' } }; orders.set(o.id, o); return { ok: true, order: o };
    },
    async orderVoorstel(s, id) { return orders.get(id).status === 'actief' ? { ok: true, voorstel: { versie: 1, verschil: 0, gevolgen: { bijkomend: 0 } } } : { status: 409, error: 'Deze order is geannuleerd.' }; },
    async orderWijzig(s, id) { const b = breek('vlucht', 'los'); if (b) return b; orders.get(id).status = 'geannuleerd'; return { ok: true }; },
    async mijnOrders() { return { orders: [...orders.values()] }; }, vluchtTijden: () => ctx.nieuweVlucht || vlucht };
  const ov = i => ({ wijze: 'ov', kaartTeKoop: true, prijs: 300, minuten: 20, lijnId: 'L' + i, lijnNaam: 'Lijn ' + i, vervoerder: 'V' + i, van: Object.assign(plek('a', 1), { id: 'a' }), naar: Object.assign(plek('b', 2), { id: 'b' }) });
  const ctx = { klok: () => klokt, nu: () => new Date(klokt).toISOString(), id: p => p + (++teller), schoon: (v, n) => String(v == null ? '' : v).slice(0, n),
    save() {}, notify() {}, codenaamVan: () => 'Zwaluw', hierAlsNaam: p => p, lucht: () => lucht, magVerkopen: () => ({ mag: true }),
    opslag: { bak: n => db.data[n] }, kaartStand: () => ({ stand: 'geldig' }), kaartMet: id => kaarten.get(id) || null,
    async bewerkCollectie(vorm, werk) { await null; const k = structuredClone(db.data.mobHeleReizen), uit = werk({ mobHeleReizen: k }); db.data.mobHeleReizen = k; return uit; },
    reisPlan: (s, b) => ({ ok: true, van: plek('Thuis', 0), naar: plek('Veld', 1), afgevallen: [], opties: [{ id: 'mix', naam: 'Mix', totaal: { minuten: 60 },
      etappes: [{ wijze: 'taxi', prijs: 1500, minuten: 20, van: plek('Thuis', 0), naar: plek('Halte', 1) }, ov(b.van.zaak || b.naar.zaak ? 1 : 2), ov(3)] }] }),
    opdrachtMaak(a, b) { const f = breek('taxi', 'leg'); if (f) return f; const o = { ref: 'r' + (++teller), status: 'aangevraagd', prijs: 1500, gemaakt: ctx.nu(), van: b.van, naar: b.naar, vertrek: b.vertrek, reizigers: b.reizigers,
      annulering: { gratisTotMin: 5, kostenDeel: 0.5 } }; db.data.mobOpdrachten.push(o); return { ok: true, opdracht: o }; },
    opdrachtMet: ref => db.data.mobOpdrachten.find(o => o.ref === ref) || null,
    opdrachtAnnuleer(ref) { const f = breek('taxi', 'los'); if (f) return f; ctx.opdrachtMet(ref).status = 'geannuleerd'; return { ok: true }; },
    async kaartKoop(s, b) { const id = 'k:' + b.idem; if (kaarten.has(id)) return { ok: true, kaartje: { id } };
      const f = breek('kaartje', 'leg'); if (f) return f; kaarten.set(id, { id, prijs: 300, vervoerder: b.vervoerder, codenaam: 'Zwaluw' }); boekingen.push(300);
      if (breuk.naBetalen === kaarten.size) throw new Error('uitval na betalen'); return { ok: true, kaartje: { id } }; },
    pay: { async boekAsync(b) {
      const f = breek('kaartje', 'los'); if (f) return f;
      const oud = terugboekingen.get(b.economischeSleutel), velden = ['van', 'naar', 'centen', 'soort', 'ref'];
      if (oud && !velden.every(v => oud[v] === b[v])) return { status: 409, error: 'De economische sleutel hoort bij een andere beweging.' };
      const rij = oud || { id: 'pay-' + (terugboekingen.size + 1), at: breuk.boekingAt ?? ctx.nu(),
        ...Object.fromEntries(velden.map(v => [v, b[v]])) };
      // De eigenaar bewaart de boeking vóór het antwoord, ook als dat wegvalt.
      if (!oud) { terugboekingen.set(b.economischeSleutel, rij); boekingen.push(-b.centen); }
      const uit = { ok: true, boeking: structuredClone(rij), herhaald: !!oud };
      return breuk.ontvangst ? breuk.ontvangst(uit) : uit;
    } } };
  for (const m of ['heelreis-plan', 'heelreis-stappen', 'heelreis', 'heelreis-volg']) Object.assign(ctx, require('../server/kern/mobiliteit/' + m)(ctx));
  const open = () => ({ orders: [...orders.values()].filter(o => o.status === 'actief').length, ritten: db.data.mobOpdrachten.filter(o => o.status !== 'geannuleerd').length, saldo: boekingen.reduce((a, b) => a + b, 0) });
  const herladen = () => wereld({}, JSON.parse(JSON.stringify({ data: db.data, orders: [...orders], kaarten: [...kaarten],
    boekingen, terugboekingen: [...terugboekingen], teller, klokt })));
  return { ctx, db, open, orders, kaarten, terugboekingen, herladen,
    vooruit: ms => { klokt += ms; }, vlucht, heel: () => { for (const k of Object.keys(breuk)) delete breuk[k]; } };
}
// 5 reizigers: 2 taxi's per kant, en 5 kaartjes per lijn
const BODY = { vluchtId: 'v1', aantal: 5, van: {}, naar: {}, voor: 'mix', na: 'mix', idem: 'tik' };
const TOTAAL = 5 * 10000 + 2 * (2 * 1500 + 2 * 5 * 300);
const boek = (w, extra) => w.ctx.heelBoek(S, Object.assign({}, BODY, { totaal: TOTAAL }, extra));
const LEEG = { orders: 0, ritten: 0, saldo: 0 };

test('Reisrefundbron: bevestigde terugboeking blijft aan kaartje en oorspronkelijke ontvangst gebonden na herladen', async () => {
  for (const boekingAt of [undefined, Date.parse('2026-12-27T09:00:00.000Z'), 0]) {
    const w = wereld({ boekingAt }); await boek(w);
    const r = w.db.data.mobHeleReizen[0], d = r.onderdelen.find(x => x.soort === 'kaartje'), k = w.kaarten.get(d.ref);
    assert.equal((await w.ctx.heelStap.laatLos(S, r, d)).ok, true);
    const bewijs = [...w.terugboekingen.values()][0];
    assert.deepEqual(bewijs, { id: 'pay-1', at: boekingAt ?? w.ctx.nu(), van: 'partner:' + k.vervoerder,
      naar: 'lid:' + k.codenaam, centen: k.prijs, soort: 'ovteruggave', ref: 'heelreis/' + k.id });
    assert.deepEqual(k.terugbetaald, { at: bewijs.at, centen: bewijs.centen, laatste: bewijs.centen,
      storing: null, soort: 'heelreis', volledig: true, boekingRef: bewijs.id });
    const q = w.herladen(), voor = structuredClone(q.kaarten.get(k.id)), saldo = q.open().saldo;
    q.vooruit(60000);
    assert.equal((await q.ctx.heelStap.laatLos(S, r, d)).ok, true);
    assert.deepEqual(q.kaarten.get(k.id), voor); assert.equal(q.open().saldo, saldo);
    assert.equal(q.terugboekingen.size, 1, 'herhaling keert geen tweede keer uit');
  }
});

test('Reisrefundbron: ontbrekende, tegenstrijdige of afwijkende ontvangst blijft herstelbaar op dezelfde economische sleutel', async () => {
  const ontvangsten = [() => null, () => undefined, () => ({}), () => ({ ok: true }),
    u => ({ ...u, ok: false }), u => ({ ...u, error: 'tegenstrijdig' }),
    ...[null, 42, '', ' '].map(id => u => ({ ...u, boeking: { ...u.boeking, id } })),
    u => { delete u.boeking.at; return u; },
    ...[undefined, null, NaN, Infinity, -Infinity, -1, 1.5, 8640000000000001, true, {}, [], '', ' ',
      'geen tijd', '2026-12-27', '2026-02-30T12:00:00.000Z'].map(at => u => ({ ...u, boeking: { ...u.boeking, at } })),
    ...['van', 'naar', 'centen', 'soort', 'ref'].map(veld => u => ({ ...u,
      boeking: { ...u.boeking, [veld]: veld === 'centen' ? u.boeking.centen + 1 : 'vreemd' } }))];
  for (const ontvangst of ontvangsten) {
    const w = wereld({ ontvangst }); await boek(w);
    const r = w.db.data.mobHeleReizen[0], d = r.onderdelen.find(x => x.soort === 'kaartje'), k = w.kaarten.get(d.ref);
    const voor = structuredClone(k);
    const uit = await w.ctx.heelStap.laatLos(S, r, d);
    assert.equal(uit.status, 503); assert.ok(uit.error); assert.deepEqual(k, voor);
    assert.equal(w.terugboekingen.size, 1, 'een onbruikbaar antwoord sluit een echte boeking niet uit');
    const bewijs = structuredClone([...w.terugboekingen.values()][0]), q = w.herladen(), saldo = q.open().saldo;
    assert.equal((await q.ctx.heelStap.laatLos(S, r, d)).ok, true);
    assert.equal(q.kaarten.get(k.id).terugbetaald.boekingRef, bewijs.id);
    assert.equal(q.kaarten.get(k.id).terugbetaald.at, bewijs.at);
    assert.deepEqual([...q.terugboekingen.values()], [bewijs]); assert.equal(q.open().saldo, saldo);
  }
});

test('Reisrefundbron: verloren ontvangst na commit laat de reis in herstel tot dezelfde boekingen na herstart bevestigd zijn', async () => {
  const w = wereld({ kaartjeleg: { nr: 3 }, ontvangst: () => { throw new Error('antwoord kwijt na commit'); } });
  const uit = await boek(w);
  assert.equal(uit.status, 503); assert.equal(w.db.data.mobHeleReizen[0].status, 'herstel');
  assert.equal(w.terugboekingen.size, 2); assert.deepEqual(w.open(), LEEG, 'Pay boekte wel, ontvangst is nog onbevestigd');
  for (const k of w.kaarten.values()) assert.equal(k.terugbetaald, undefined);
  const q = w.herladen(), bewijs = structuredClone([...q.terugboekingen.values()]);
  q.vooruit(60000);
  assert.equal((await q.ctx.heelLoslaten(S, uit.id)).ok, true);
  assert.equal(q.db.data.mobHeleReizen[0].status, 'mislukt'); assert.deepEqual(q.open(), LEEG);
  for (const k of q.kaarten.values()) {
    const b = bewijs.find(x => x.ref === 'heelreis/' + k.id);
    assert.equal(k.terugbetaald.boekingRef, b.id); assert.equal(k.terugbetaald.at, b.at);
  }
  assert.deepEqual([...q.terugboekingen.values()], bewijs);
  assert.equal((await q.ctx.heelLoslaten(S, uit.id)).status, 409); assert.deepEqual(q.open(), LEEG);
});

test('Reisrefundbron: veranderde kaartgrond krijgt geen bevestiging en oude volledige teruggave geen achterafbewijs', async () => {
  const breuk = {}, w = wereld(breuk); await boek(w);
  const r = w.db.data.mobHeleReizen[0], d = r.onderdelen.find(x => x.soort === 'kaartje'), k = w.kaarten.get(d.ref);
  const prijs = k.prijs;
  breuk.ontvangst = uit => { k.prijs++; return uit; };
  assert.equal((await w.ctx.heelStap.laatLos(S, r, d)).status, 503);
  assert.equal(k.terugbetaald, undefined);
  const q = w.herladen(), saldo = q.open().saldo;
  assert.equal((await q.ctx.heelStap.laatLos(S, r, d)).status, 409, 'de eigenaar weigert een andere beweging op dezelfde sleutel');
  q.kaarten.get(k.id).prijs = prijs;
  assert.equal((await q.ctx.heelStap.laatLos(S, r, d)).ok, true);
  assert.equal(q.terugboekingen.size, 1); assert.equal(q.open().saldo, saldo);
  const oud = q.kaarten.get(k.id); delete oud.terugbetaald.boekingRef;
  const historisch = structuredClone(oud);
  assert.equal((await q.ctx.heelStap.laatLos(S, r, d)).ok, true);
  assert.deepEqual(oud, historisch, 'een bronloze historische bevestiging wordt niet stilzwijgend aangevuld');
  assert.equal(q.terugboekingen.size, 1); assert.equal(q.open().saldo, saldo);
});

for (const soort of ['taxi', 'kaartje']) test('Reisherstelbron: ontbrekende geboekte ' + soort + ' blijft open tot dezelfde bron terug is', async () => {
  const w = wereld({ kaartjeleg: { nr: 3 }, [soort + 'los']: { nr: 1 } });
  const eerste = await boek(w);
  assert.equal(eerste.status, 503);
  const r = w.db.data.mobHeleReizen[0], d = r.onderdelen.find(x => x.soort === soort && x.stand === 'vast');
  assert.ok(d?.ref);
  const bron = structuredClone(soort === 'taxi' ? w.ctx.opdrachtMet(d.ref) : w.kaarten.get(d.ref));
  if (soort === 'taxi') w.db.data.mobOpdrachten = w.db.data.mobOpdrachten.filter(o => o.ref !== d.ref);
  else w.kaarten.delete(d.ref);
  const voor = { data: structuredClone(w.db.data), saldo: w.open().saldo, refunds: [...w.terugboekingen.values()] };
  assert.equal((await w.ctx.heelLoslaten({ key: 'ander' }, r.id)).status, 404);
  assert.deepEqual(w.db.data, voor.data, 'een andere reiziger krijgt geen hersteltoegang');
  assert.equal((await w.ctx.heelLoslaten(S, r.id)).status, 503, 'ontbrekende bron bewijst geen annulering of terugbetaling');
  assert.deepEqual(w.db.data, voor.data, 'de open verplichting en oorspronkelijke verwijzing blijven behouden');
  assert.equal(w.open().saldo, voor.saldo);
  assert.deepEqual([...w.terugboekingen.values()], voor.refunds);

  const q = w.herladen();
  assert.equal((await q.ctx.heelLoslaten(S, r.id)).status, 503, 'ook na herladen blijft de verplichting open');
  assert.deepEqual(q.db.data, voor.data);
  assert.equal(q.open().saldo, voor.saldo);
  assert.deepEqual([...q.terugboekingen.values()], voor.refunds);
  assert.equal((await q.ctx.heelMijn(S)).reizen[0].status, 'herstel');
  if (soort === 'taxi') q.db.data.mobOpdrachten.push(bron);
  else q.kaarten.set(d.ref, bron);
  assert.equal((await q.ctx.heelLoslaten(S, r.id)).ok, true);
  assert.equal(q.db.data.mobHeleReizen[0].status, 'mislukt');
  assert.equal(q.db.data.mobHeleReizen[0].onderdelen.find(x => x.id === d.id).stand, 'los');
  assert.deepEqual(q.open(), LEEG);
  assert.equal(q.terugboekingen.size, 2, 'de twee gekochte kaartjes worden ieder eenmaal terugbetaald');
  const klaar = structuredClone([...q.terugboekingen.values()]);
  assert.equal((await q.ctx.heelLoslaten(S, r.id)).status, 409);
  assert.deepEqual([...q.terugboekingen.values()], klaar);
  assert.deepEqual(q.open(), LEEG);
});

/* De domeineigenaar schrijft eerst. Alleen diens antwoord gaat hier verloren;
   herhalen gebruikt nog steeds de bestaande boeking en haar herhaalsleutel. */
const onzekereReisantwoorden = [
  ['serverfout', () => ({ status: 503, error: 'antwoord onbekend' })],
  ['timeout', () => ({ status: 408, error: 'antwoord onbekend' })],
  ['bezet', () => ({ status: 429, error: 'antwoord onbekend' })],
  ['zonder status', () => ({ error: 'antwoord onbekend' })],
  ['leeg', () => null], ['ontbrekend', () => undefined], ['zonder bewijs', () => ({})],
  ['zonder verwijzing', () => ({ ok: true })],
  ['tegenstrijdig', uit => ({ ...uit, status: 409, error: 'antwoord onbekend' })],
  ['uitval', () => { throw new Error('antwoord kwijt na vastleggen'); }]
];
for (const [naam, antwoord] of onzekereReisantwoorden) test('Reisboekingsuitkomst: ' + naam + ' laat betaald onderdeel herstelbaar', async () => {
  const w = wereld(), legVast = w.ctx.heelStap.legVast;
  w.ctx.heelStap.legVast = async (...args) => {
    const uit = await legVast(...args);
    return args[2].soort === 'kaartje' ? antwoord(uit) : uit;
  };
  const eerste = await boek(w);
  assert.equal(eerste.status, 503, 'een opgeslagen kaart zonder bruikbare ontvangst is geen volledige terugdraaiing');
  assert.doesNotMatch(eerste.error, /Alles is teruggedraaid/);
  const r = w.db.data.mobHeleReizen[0], d = r.onderdelen.find(x => x.soort === 'kaartje');
  assert.equal(r.status, 'herstel'); assert.equal(d.stand, 'bezig');
  assert.equal(w.kaarten.size, 1); assert.equal(w.terugboekingen.size, 0);
  assert.deepEqual(w.open(), { orders: 0, ritten: 0, saldo: 300 }, 'overige onderdelen worden wel vrijgegeven');
  const bewaard = structuredClone(w.db.data), kaart = structuredClone([...w.kaarten.values()][0]);
  assert.equal((await w.ctx.heelLoslaten({ key: 'ander' }, r.id)).status, 404);
  assert.deepEqual(w.db.data, bewaard);
  assert.equal((await boek(w)).status, 409); assert.equal(w.kaarten.size, 1, 'herhaling start geen nieuwe reis');
  assert.equal((await w.ctx.heelLoslaten(S, r.id)).status, 503);
  assert.deepEqual(w.db.data, bewaard, 'onzeker opnieuw proberen houdt dezelfde opdracht open');
  const q = w.herladen();
  assert.equal((await q.ctx.heelMijn(S)).reizen[0].status, 'herstel');
  assert.equal((await q.ctx.heelLoslaten(S, r.id)).ok, true);
  assert.equal(q.db.data.mobHeleReizen[0].status, 'mislukt');
  assert.equal(q.db.data.mobHeleReizen[0].onderdelen.find(x => x.id === d.id).ref, kaart.id);
  assert.equal(q.kaarten.size, 1); assert.equal(q.terugboekingen.size, 1); assert.deepEqual(q.open(), LEEG);
  assert.equal((await q.ctx.heelLoslaten(S, r.id)).status, 409);
  assert.equal(q.terugboekingen.size, 1);
});

test('Reisboekingsuitkomst: weigering na een verloren ontvangst bewijst geen afwezigheid', async () => {
  const w = wereld(), legVast = w.ctx.heelStap.legVast;
  let geschreven = false;
  w.ctx.heelStap.legVast = async (...args) => {
    if (args[2].soort !== 'kaartje') return legVast(...args);
    if (geschreven) return { status: 409, error: 'verkoop is inmiddels gesloten' };
    await legVast(...args); geschreven = true; throw new Error('antwoord kwijt na betalen');
  };
  const uit = await boek(w);
  assert.equal(uit.status, 503);
  assert.equal(w.db.data.mobHeleReizen[0].onderdelen.find(x => x.soort === 'kaartje').stand, 'bezig');
  assert.equal((await w.ctx.heelLoslaten(S, uit.id)).status, 503);
  assert.deepEqual(w.open(), { orders: 0, ritten: 0, saldo: 300 });
  const q = w.herladen();
  assert.equal((await q.ctx.heelLoslaten(S, uit.id)).ok, true);
  assert.equal(q.kaarten.size, 1); assert.equal(q.terugboekingen.size, 1); assert.deepEqual(q.open(), LEEG);
});

for (const [naam, antwoord] of onzekereReisantwoorden.filter(([n]) => ['leeg', 'zonder bewijs', 'tegenstrijdig'].includes(n)))
  test('Reisboekingsuitkomst: herstelantwoord ' + naam + ' bevestigt geen loslaten', async () => {
    const w = wereld({ kaartjeleg: { nr: 2 } }), laatLos = w.ctx.heelStap.laatLos;
    w.ctx.heelStap.laatLos = async (...args) => {
      const uit = await laatLos(...args);
      return args[2].soort === 'kaartje' ? antwoord(uit) : uit;
    };
    const uit = await boek(w);
    assert.equal(uit.status, 503);
    const r = w.db.data.mobHeleReizen[0], d = r.onderdelen.find(x => x.soort === 'kaartje');
    assert.equal(r.status, 'herstel'); assert.equal(d.stand, 'vast'); assert.ok(d.ref);
    assert.deepEqual(w.open(), LEEG, 'terugbetaling bestaat al; bevestiging ontbreekt');
    const bewijs = structuredClone([...w.terugboekingen.values()]), q = w.herladen();
    assert.equal((await q.ctx.heelLoslaten(S, r.id)).ok, true);
    assert.deepEqual([...q.terugboekingen.values()], bewijs); assert.equal(q.kaarten.size, 1);
    assert.deepEqual(q.open(), LEEG);
  });

for (const bekend of [false, true]) test('Reisboekingsuitkomst: taxi-opzoeking met bekende verwijzing ' + bekend, async () => {
  const w = wereld(); await boek(w);
  const r = w.db.data.mobHeleReizen[0], d = r.onderdelen.find(x => x.soort === 'taxi');
  const bron = structuredClone(w.ctx.opdrachtMet(d.ref));
  r.status = 'herstel'; d.stand = 'bezig';
  w.db.data.mobOpdrachten = w.db.data.mobOpdrachten.filter(o => o.ref !== d.ref);
  if (!bekend) delete d.ref;
  const uit = await w.ctx.heelLoslaten(S, r.id);
  const na = w.db.data.mobHeleReizen[0], deel = na.onderdelen.find(x => x.id === d.id);
  assert.equal(na.status, bekend ? 'herstel' : 'mislukt');
  assert.equal(deel.stand, bekend ? 'bezig' : 'los');
  assert.equal(w.db.data.mobOpdrachten.length, 3, 'opzoeken maakt geen vervangende taxi');
  assert.equal(w.terugboekingen.size, 20); assert.deepEqual(w.open(), LEEG);
  if (bekend) {
    assert.equal(uit.status, 503); assert.equal(deel.ref, bron.ref);
    const q = w.herladen(); q.db.data.mobOpdrachten.push(bron);
    assert.equal((await q.ctx.heelLoslaten(S, r.id)).ok, true);
    assert.equal(q.db.data.mobOpdrachten.length, 4); assert.equal(q.terugboekingen.size, 20);
    assert.deepEqual(q.open(), LEEG);
  } else assert.equal(uit.ok, true);
});

test('vijf reizigers: vlucht, vier ritten en twintig kaartjes in een keer, en het totaal klopt', async () => {
  const w = wereld(), r = await boek(w);
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(w.open(), { orders: 1, ritten: 4, saldo: 6000 });
  assert.deepEqual(w.db.data.mobOpdrachten.map(o => o.reizigers), [4, 1, 4, 1]);
  const v = Date.parse(w.vlucht.vertrekAt), eerste = Date.parse(w.db.data.mobOpdrachten[0].vertrek);
  assert.equal((v - eerste) / 60000, 120 + 15 + 60, 'twee uur voor de vlucht op het veld, met speling');
  const m = (await w.ctx.heelMijn(S)).reizen[0];
  assert.equal(m.rond, false, 'zonder chauffeur is de reis nog niet rond'); assert.match(m.uitleg, /chauffeur/);
  assert.doesNotMatch(JSON.stringify(w.db.data.mobHeleReizen), /"lat"|"lng"/, 'geen coordinaten in de bewaarde reis');
});

/* De twee bestaande projecties delen alleen bronverwijzingen; de boeking blijft
   in het vluchtdomein, de rit of het kaartje. */
function reisbeeld(w) {
  const kern = { db: { data: { suppliers: [{ code: 'VERVOER', name: 'De vervoerder' }, { code: 'Naam van kaartvervoerder', name: 'Onverwante zaak' }] } },
    lucht: { mijnOrders: async () => ({ orders: [...w.orders.values()] }) }, mobiliteitReis: w.ctx,
    mijnVerblijven: () => [], ervaringLid: { mijnReserveringen: () => [] }, transactiesLid: { boekingenVanKlant: () => [] } };
  return require('../server/kern/reisoverzicht').maakReisoverzicht({ kern });
}

test('Reisbron: beide projecties behouden de echte boeking en afzender zonder naamverwisseling', async () => {
  const w = wereld(); await boek(w);
  w.db.data.mobOpdrachten[0].vervoerder = 'VERVOER';
  const k = [...w.kaarten.values()][0]; k.vervoerderNaam = 'Naam van kaartvervoerder';
  const bron = structuredClone(w.db.data), m = (await w.ctx.heelMijn(S)).reizen[0];
  for (const d of m.onderdelen) {
    const bewaard = bron.mobHeleReizen[0].onderdelen.find(x => x.id === d.id);
    assert.deepEqual(d.bron, { soort: { vlucht: 'vluchtorder', taxi: 'vervoersopdracht', kaartje: 'vervoerbewijs' }[d.soort], id: bewaard.ref, beschikbaar: true });
  }
  const r = (await reisbeeld(w).reisoverzicht(S)).reizen[0];
  assert.equal(r.diensten[0].id, m.orderId, 'vluchtorder blijft de bestaande bron');
  for (const d of r.diensten.filter(x => x.soort !== 'vlucht')) assert.deepEqual(d.bron, m.onderdelen.find(x => x.id === d.id).bron);
  assert.equal(r.diensten.find(d => d.soort === 'taxi').wie, 'De vervoerder');
  const kaart = r.diensten.find(d => d.bron && d.bron.id === k.id);
  assert.equal(kaart.code, k.vervoerder); assert.equal(kaart.wie, k.vervoerderNaam, 'een naam is geen zaakcode');
  assert.deepEqual(w.db.data, bron, 'lezen schrijft geen nieuwe bronadministratie');
  assert.deepEqual((await w.ctx.heelMijn({ key: 'ander' })).reizen, [], 'de andere reiziger krijgt geen bronverwijzingen');
});

test('Reisbron: na verplaatsen verwijst dezelfde regel naar de nieuwe rit en behoudt hij het kaartje', async () => {
  const w = wereld(); await boek(w);
  const voor = (await w.ctx.heelMijn(S)).reizen[0], later = t => new Date(Date.parse(t) + 3600000).toISOString();
  w.ctx.nieuweVlucht = { ...w.vlucht, vertrekAt: later(w.vlucht.vertrekAt), aankomstAt: later(w.vlucht.aankomstAt) };
  assert.equal((await w.ctx.heelBijwerken(S, { id: voor.id, akkoord: 0 })).verzet, 4);
  const na = (await reisbeeld(w).reisoverzicht(S)).reizen[0];
  for (const d of na.diensten.filter(x => x.soort !== 'vlucht')) {
    const oud = voor.onderdelen.find(x => x.id === d.id);
    if (d.soort === 'taxi') {
      assert.notEqual(d.bron.id, oud.bron.id); assert.equal(w.ctx.opdrachtMet(oud.bron.id).status, 'geannuleerd');
      assert.equal(w.ctx.opdrachtMet(d.bron.id).status, 'aangevraagd');
    } else assert.deepEqual(d.bron, oud.bron);
  }
  const taxi = na.diensten.find(d => d.soort === 'taxi');
  w.ctx.opdrachtAnnuleer(taxi.bron.id);
  const geannuleerd = (await reisbeeld(w).reisoverzicht(S)).reizen[0].diensten.find(d => d.id === taxi.id);
  assert.deepEqual(geannuleerd.bron, taxi.bron); assert.equal(geannuleerd.signaal, 'let-op');
});

test('Reisbron: een verdwenen bron houdt de referentie maar geen bevestiging of betaalclaim', async () => {
  const w = wereld(); await boek(w);
  const r = w.db.data.mobHeleReizen[0], taxi = r.onderdelen.find(d => d.soort === 'taxi'), kaart = r.onderdelen.find(d => d.soort === 'kaartje');
  w.db.data.mobOpdrachten = w.db.data.mobOpdrachten.filter(o => o.ref !== taxi.ref); w.kaarten.delete(kaart.ref);
  const m = (await w.ctx.heelMijn(S)).reizen[0];
  for (const d of [taxi, kaart]) {
    const beeld = m.onderdelen.find(x => x.id === d.id);
    assert.equal(beeld.bron.id, d.ref); assert.equal(beeld.bron.beschikbaar, false); assert.equal(beeld.vast, false);
  }
  const over = (await reisbeeld(w).reisoverzicht(S)).reizen[0], kwijt = over.diensten.find(d => d.id === kaart.id);
  assert.equal(kwijt.betaald, null); assert.equal(over.betalingOnbekend, true);
  assert.equal(over.betaald, 6000 - kaart.prijs, 'alleen betaalde bedragen uit beschikbare kaartbronnen tellen mee');
  assert.match(kwijt.betaling, /onbekend/i); assert.equal(kwijt.signaal, 'let-op'); assert.equal(kwijt.code, null);
  w.orders.clear();
  const zonderVlucht = (await w.ctx.heelMijn(S)).reizen[0].onderdelen.find(d => d.soort === 'vlucht');
  assert.equal(zonderVlucht.bron.id, m.orderId); assert.equal(zonderVlucht.bron.beschikbaar, false);
  assert.equal(zonderVlucht.stand, 'onbekend'); assert.equal(zonderVlucht.vast, false);
});

test('een overstap op een andere luchthaven: de rit ertussen hoort erbij, moet op tijd zijn en schuift mee', async () => {
  const w = wereld(), T = m => new Date(Date.parse(w.vlucht.vertrekAt) + m * 60000).toISOString(), p = (label, x) => ({ lat: 45 + x, lng: 2, label });
  const over = (land, weg) => [{ plaats: 'Parijs', landt: T(land), vertrekt: T(weg), van: p('CDG', 0), naar: p('Orly', 1) }];
  w.vlucht.wissels = over(90, 400); w.vlucht.aankomstAt = T(520);
  const plan = w.ctx.heelPlan(S, { vluchtId: 'v1', aantal: 2 }); assert.equal(plan.ok, true, plan.error);
  assert.deepEqual([plan.over[0].id, plan.over[0].plaats, plan.over[0].opties.length], ['over-0', 'Parijs', 1]);
  const r = await w.ctx.heelBoek(S, { vluchtId: 'v1', aantal: 2, 'over-0': 'mix', totaal: 20000 + plan.over[0].opties[0].prijs, idem: 'over' }); assert.equal(r.ok, true, r.error);
  const rit = w.db.data.mobOpdrachten[0]; assert.equal(rit.vertrek, T(90 + 45), 'drie kwartier na de landing');
  const g = w.ctx.heelGevolg(S.key, 'o' + [...w.orders.keys()][0].slice(1), Object.assign({}, w.vlucht, { wissels: over(150, 460) }));
  assert.equal(g.regels.find(x => x.soort === 'rit').naarAt, T(150 + 45), 'de landing schuift een uur, de rit ook');
  w.vlucht.wissels = over(90, 190);
  const krap = w.ctx.heelPlan(S, { vluchtId: 'v1', aantal: 2 }).over[0]; assert.equal(krap.opties.length, 0, 'een rit die de volgende vlucht mist is geen optie'); assert.ok(krap.reden);
});

test('dezelfde tik boekt een keer, ook als hij twintig keer tegelijk komt', async () => {
  const w = wereld(), uit = await Promise.all(Array.from({ length: 20 }, () => boek(w)));
  assert.ok(uit.some(x => x.ok)); assert.deepEqual(w.open(), { orders: 1, ritten: 4, saldo: 6000 });
  assert.equal((await boek(w)).herhaald, true);
  assert.equal((await boek(w, { aantal: 1, totaal: 1 })).status, 409, 'dezelfde sleutel, andere reis');
  const ander = wereld(); assert.equal((await boek(ander, { totaal: TOTAAL - 1 })).status, 409); assert.deepEqual(ander.open(), LEEG);
});

test('heel of niets: welk onderdeel ook weigert of omvalt, er blijft niets staan', async () => {
  const gevallen = [['vluchtleg', 1], ...[1, 2, 3, 4].map(n => ['taxileg', n]), ...[1, 2, 11, 20].map(n => ['kaartjeleg', n])];
  for (const [soort, nr] of gevallen) for (const val of [false, true]) {
    const w = wereld({ [soort]: { nr, val } }), r = await boek(w);
    assert.equal(r.status, 409, soort + nr + val); assert.match(r.error, /Alles is teruggedraaid/);
    assert.deepEqual(w.open(), LEEG, soort + ' ' + nr + ' ' + val);
    assert.equal((await w.ctx.heelMijn(S)).reizen.length, 0);
  }
  for (const nr of [1, 7]) { const w = wereld({ naBetalen: nr }); await boek(w); assert.deepEqual(w.open(), LEEG, 'betaald en toen omgevallen: geld terug'); }
});

test('loslaten dat niet lukt heet "herstel", en is later zonder dubbel werk af te ronden', async () => {
  for (const los of ['vluchtlos', 'taxilos', 'kaartjelos']) {
    const w = wereld({ kaartjeleg: { nr: 3 }, [los]: { nr: 1 } }), r = await boek(w);
    assert.equal(r.status, 503, los); assert.notDeepEqual(w.open(), LEEG);
    assert.equal((await w.ctx.heelMijn(S)).reizen[0].status, 'herstel');
    w.heel();
    assert.equal((await w.ctx.heelLoslaten({ key: 'ander' }, r.id)).status, 404);
    assert.equal((await w.ctx.heelLoslaten(S, r.id)).ok, true); assert.deepEqual(w.open(), LEEG, los);
    assert.equal((await w.ctx.heelLoslaten(S, r.id)).status, 409);
  }
});

test('de server viel halverwege uit: na twee minuten is alles los te laten', async () => {
  const w = wereld(); await boek(w);
  const r = w.db.data.mobHeleReizen[0]; r.status = 'bezig';
  r.onderdelen.find(d => d.id === 'voor-1-k5').stand = 'bezig'; r.onderdelen.find(d => d.id === 'na-0-t1').stand = 'bezig';
  assert.equal((await w.ctx.heelLoslaten(S, r.id)).status, 409, 'misschien loopt hij nog');
  w.vooruit(121000);
  assert.equal((await w.ctx.heelLoslaten(S, r.id)).ok, true); assert.deepEqual(w.open(), LEEG);
});

test('een dag later: de ritten gaan mee, met hun kosten, en een kaartje blijft staan', async () => {
  const w = wereld(); await boek(w);
  const order = [...w.orders.keys()][0], een = w.db.data.mobOpdrachten[0], oud = een.vertrek;
  een.status = 'geaccepteerd'; w.vooruit(600000);
  const later = t => new Date(Date.parse(t) + 86400000).toISOString();
  const v = { ...w.vlucht, vertrekAt: later(w.vlucht.vertrekAt), aankomstAt: later(w.vlucht.aankomstAt) };
  const g = w.ctx.heelGevolg(S.key, order, v);
  assert.equal(g.bijkomend, 750, 'de chauffeur was al toegewezen: de helft');
  assert.equal(g.regels.filter(x => x.uitkomst === 'gaat-mee').length, 4);
  assert.ok(g.regels.filter(x => x.soort === 'vervoerbewijs').every(x => x.uitkomst === 'zelf'));
  assert.equal(w.ctx.heelGevolg('ander', order, v).regels.length, 0);
  w.ctx.nieuweVlucht = v;
  assert.equal((await w.ctx.heelMijn(S)).reizen[0].pastNiet, true);
  const id = w.db.data.mobHeleReizen[0].id;
  assert.equal((await w.ctx.heelBijwerken(S, { id, akkoord: 0 })).status, 409, 'andere kosten dan het lid zag');
  assert.equal((await w.ctx.heelBijwerken(S, { id, akkoord: 750 })).verzet, 4);
  assert.equal(w.open().ritten, 4, 'vier nieuwe, vier oude los');
  assert.ok(w.db.data.mobOpdrachten.some(o => o.status === 'aangevraagd' && o.vertrek === later(oud)));
  assert.equal((await w.ctx.heelVolg(S, order, v)).verzet, 0, 'nog een keer doet niets');
  await w.ctx.heelVolg(S, order, null); assert.equal(w.open().ritten, 0, 'de vlucht vervalt: de ritten ook');
});

test('over HTTP: van plan tot verplaatsen, met taxi, bus, vlucht en taxi', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-heelreis-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-HEEL-1' } });
  const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
    body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (...a) => { const r = await post(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
  try {
    const man = (await post('/api/supplier/roster', { code: 'LUCHT' })).body.staff.find(m => m.role === 'manager');
    const ops = (await post('/api/supplier/login', { code: 'LUCHT', staffId: man.id, pin: '1234' })).body.token;
    const kantoor = (await goed('/api/office/login', { code: 'KANTOOR-HEEL-1' })).token;
    for (const id of ['partner_contracts', 'public_transport_ticketing']) await goed('/api/office/mob/module/zet', { id, aan: true }, kantoor);
    await goed('/api/office/mob/overeenkomst', { vervoerder: 'TRANSIT', van: '2020-01-01', tot: '2099-12-31', producten: ['enkel'], lijnen: ['L1'], getekendDoor: 'J. Directeur' }, kantoor);
    const u = Date.now().toString().slice(-8), mail = 'hr' + u + '@x.nl';
    const lid = (await post('/api/auth/register', { name: 'Reiziger', email: mail, phone: '06' + u, password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', pasApp: 'rtg' })).body.token;
    maakBetaaldRtgTestaccount(TMP, mail);
    const vluchten = [];
    for (const [nummer, d] of [['RT501', 5], ['RT502', 6]]) {
      const v = (await goed('/api/lucht/vlucht/maak', { nummer, soort: 'vertrek', bestemming: 'Porto', datum: dag(d), tijd: '15:00' }, ops)).vlucht;
      await goed('/api/lucht/verkoop/zet', { id: v.id, stoelen: 10, prijs: 12900, aankomst: { label: 'Luchthaven Porto', lat: 41.24, lng: -8.68, minuten: 125 } }, ops);
      vluchten.push(v);
    }
    assert.equal((await post('/api/lucht/verkoop/zet', { id: vluchten[0].id, stoelen: 10, prijs: 1, aankomst: { label: 'X', minuten: 100 } }, ops)).status, 400);
    const wens = { vluchtId: vluchten[0].id, aantal: 2, van: { lat: 38.915, lng: 1.456, label: 'Talamanca' }, naar: { lat: 41.15, lng: -8.61, label: 'Hotel in Porto' } };
    const plan = await goed('/api/mob/heelreis/plan', wens, lid);
    assert.doesNotMatch(JSON.stringify(plan), /"punten"|"lat"/);
    const bus = plan.voor.opties.find(o => o.id === 'ov-TRANSIT-L1'); assert.ok(bus && bus.onderweg === 0, 'de bus is vooraf te koop');
    const totaal = 2 * plan.vlucht.prijs + bus.prijs + plan.na.opties[0].prijs;
    const wil = Object.assign({}, wens, { voor: bus.id, na: plan.na.opties[0].id, totaal, idem: 'heel-1' });
    const dicht = await post('/api/mob/heelreis/boek', wil, lid);
    assert.ok(dicht.status >= 400, 'zonder paspoort en nummer geen reis: ' + dicht.status);
    assert.equal(dicht.status, 428);
    await goed('/api/onboarding/paspoort', { nummer: 'NX1234567', vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1990-05-05' }, lid);
    assert.equal((await post('/api/mob/heelreis/plan', wens)).status, 401);
    const ok = await goed('/api/mob/heelreis/boek', Object.assign({}, wil, { idem: 'heel-2' }), lid);
    assert.equal((await goed('/api/mob/heelreis/boek', Object.assign({}, wil, { idem: 'heel-2' }), lid)).id, ok.id);
    const reis = (await goed('/api/mob/heelreis/mijn', {}, lid)).reizen[0];
    assert.deepEqual(reis.onderdelen.map(d => d.soort).filter(x => x !== 'zelf'), ['vlucht', 'taxi', 'kaartje', 'kaartje']);
    // Deze twee herstelroutes houden dezelfde echte sessie- en eigendomsgrens.
    const gast = (await goed('/api/login', { tier: 'guest', pasApp: 'rtg' })).token;
    const tweedeMail = 'hrander' + u + '@x.nl';
    const ander = (await goed('/api/auth/register', { name: 'Andere reiziger', email: tweedeMail, phone: '07' + u,
      password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', pasApp: 'rtg' })).token;
    maakBetaaldRtgTestaccount(TMP, tweedeMail);
    for (const route of ['/api/mob/heelreis/loslaten', '/api/mob/heelreis/bijwerken']) {
      assert.equal((await post(route, { id: ok.id })).status, 401, 'geen sessie');
      assert.equal((await post(route, { id: ok.id }, gast)).status, 403, 'een gast kan geen ledenreis wijzigen');
      assert.equal((await post(route, { id: ok.id }, ander)).status, 404, 'een andere eigenaar ziet de reis niet');
    }
    const gezien = await goed('/api/mob/heelreis/bijwerken', { id: ok.id }, lid);
    assert.deepEqual(gezien.gevolgen, { regels: [], bijkomend: 0 });
    assert.equal((await post('/api/mob/heelreis/bijwerken', { id: ok.id, akkoord: 1 }, lid)).status, 409);
    assert.equal((await goed('/api/mob/heelreis/bijwerken', { id: ok.id, akkoord: 0 }, lid)).verzet, 0);
    assert.equal((await post('/api/mob/heelreis/loslaten', { id: ok.id }, lid)).status, 409, 'een geboekte reis is geen vastgelopen boeking');
    assert.deepEqual((await goed('/api/mob/heelreis/mijn', {}, lid)).reizen[0], reis, 'afwijzingen laten de bevestigde reis intact');
    // de zaken van het eiland: alleen wat er echt is
    const stad = { stad: 'Ibiza', van: dag(5), tot: dag(7), personen: 2 };
    const soort = (r, s) => (r.soorten.find(x => x.soort === s) || { items: [] }).items;
    const eerst = await goed('/api/mob/heelreis/aanbod', stad, lid);
    assert.deepEqual(soort(eerst, 'club'), [], 'de gezaaide voorbeeldavond is geen aanbod'); assert.deepEqual(eerst.stil, []);
    assert.deepEqual((await goed('/api/mob/heelreis/aanbod', Object.assign({}, stad, { stad: 'Porto' }), lid)).soorten, [], 'geen aanbod, geen regel');
    const kamers = soort(eerst, 'verblijf'); assert.ok(kamers.length >= 2 && kamers.every(k => k.titel !== 'Cliff suite'));
    const duur = kamers.find(k => k.id === 'r1' && k.code === 'HOSHI');
    await goed('/api/verblijf', { supplierCode: 'HOSHI', roomId: 'r1', aankomst: dag(5), vertrek: dag(7), personen: 2 }, lid);
    assert.ok(duur && duur.prijs === 156000);
    // de vlucht een dag later: een overzicht, een akkoord, en RTG vraagt de kamer aan
    const order = (await goed('/api/member/vluchten/orders', {}, lid)).orders.find(o => o.status === 'actief');
    const wissel = { id: order.id, soort: 'verplaats', vluchtId: vluchten[1].id };
    const v = (await goed('/api/member/vluchten/order/voorstel', wissel, lid)).voorstel;
    assert.deepEqual(v.gevolgen.stil, []);
    const kamer = v.gevolgen.regels.find(r => r.soort === 'verblijf'); assert.equal(kamer.vervang.keuze, 'HOSHI:r1', JSON.stringify(kamer));
    assert.equal(kamer.vervang.van, dag(6)); assert.ok(v.gevolgen.regels.some(r => r.soort === 'rit' && r.uitkomst === 'gaat-mee'));
    const na = await goed('/api/member/vluchten/order/wijzig', Object.assign({ versie: v.versie, verschil: v.verschil, bijkomend: v.gevolgen.bijkomend, vervang: [kamer.vervang], idem: 'w1' }, wissel), lid);
    assert.equal(na.vervoer.verzet, 1); assert.deepEqual(na.vervangen.mislukt, []); assert.equal(na.vervangen.gevraagd.length, 1);
    const mijn = async () => (await goed('/api/verblijf/mijn', {}, lid)).verblijven;
    assert.equal((await mijn()).filter(x => x.status === 'aangevraagd').length, 2, 'de oude blijft tot de nieuwe bevestigd is');
    // het hotel zegt nee: RTG vraagt zelf de volgende; zegt die ja, dan vervalt de oude
    const inlog = async code => { const m = (await post('/api/supplier/roster', { code })).body.staff.find(x => x.role === 'manager'); return (await goed('/api/supplier/login', { code, staffId: m.id, pin: '1234' })).token; };
    const nieuw = async () => (await mijn()).find(x => x.status === 'aangevraagd' && x.aankomst === dag(6));
    const een = await nieuw(); await goed('/api/supplier/verblijf/beslis', { id: een.id, actie: 'weiger' }, await inlog(een.supplierCode));
    const twee = await nieuw(); assert.ok(twee && twee.id !== een.id && twee.totaal <= 1560, 'een andere kamer, niet duurder');
    await goed('/api/supplier/verblijf/beslis', { id: twee.id, actie: 'bevestig' }, await inlog(twee.supplierCode));
    const slot = await mijn();
    assert.deepEqual(slot.filter(x => ['aangevraagd', 'bevestigd'].includes(x.status)).map(x => x.id), [twee.id]);
    } finally { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

/* De echte router boven de echte herstelkern, met alleen de buitenste sessie-
   en gegevenspoort in de hand. Zo zijn een afgebroken opslagantwoord en een
   ingetrokken toestemming te beproeven zonder productiegegevens te veranderen. */
function herstelroute(ctx, gegevensStop = () => false) {
  const routes = new Map();
  require('../server/routes/mobiliteit/heelreis')({
    app: { post: (pad, ...handlers) => routes.set(pad, handlers) },
    auth: (req, res, next) => req.session ? next() : res.status(401).json({ error: 'Geen sessie' }),
    mobiliteitReis: ctx, gegevensStop
  }, { stuur: (res, uit) => res.status(uit.status || 200).json(uit) });
  return (pad, session, body) => new Promise(resolve => {
    const req = { session, body }, res = { code: 200,
      status(code) { this.code = code; return this; },
      json(body) { resolve({ status: this.code, body }); } };
    const handlers = routes.get(pad); let i = 0;
    const next = () => handlers[i++](req, res, next); next();
  });
}

test('herstelroute laat na onzekere uitkomst alleen de eigenaar eenmaal loslaten', { timeout: 5000 }, async () => {
  const w = wereld({ kaartjeleg: { nr: 3 }, taxilos: { nr: 1 } });
  const mis = await boek(w), open = structuredClone(w.open());
  assert.equal(mis.status, 503);
  const post = herstelroute(w.ctx, () => { throw new Error('herstel vraagt geen nieuwe gegevens'); });
  assert.equal((await post('/api/mob/heelreis/loslaten', { key: 'ander', tier: 'rtg' }, { id: mis.id })).status, 404);
  assert.deepEqual(w.open(), open);
  const echt = w.ctx.heelLoslaten;
  w.ctx.heelLoslaten = async () => { throw new Error('private opslagdetails'); };
  const onzeker = await post('/api/mob/heelreis/loslaten', S, { id: mis.id });
  assert.equal(onzeker.status, 503);
  assert.doesNotMatch(JSON.stringify(onzeker), /private opslagdetails/);
  assert.match(onzeker.body.error, /Mijn reizen/);
  assert.deepEqual(w.open(), open);
  w.heel();
  w.ctx.heelLoslaten = async (...args) => { await echt(...args); throw new Error('antwoord verloren na herstel'); };
  assert.equal((await post('/api/mob/heelreis/loslaten', S, { id: mis.id })).status, 503);
  assert.deepEqual(w.open(), LEEG, 'het herstel is uitgevoerd ondanks het verloren antwoord');
  w.ctx.heelLoslaten = echt;
  assert.equal((await post('/api/mob/heelreis/loslaten', S, { id: mis.id })).status, 409);
  assert.deepEqual(w.open(), LEEG, 'geen dubbele terugbetaling bij herhalen');
});

test('bijwerkroute blijft leesbaar na intrekking maar voert geen nieuw akkoord uit', { timeout: 5000 }, async () => {
  const w = wereld(); await boek(w);
  const id = w.db.data.mobHeleReizen[0].id;
  const later = t => new Date(Date.parse(t) + 86400000).toISOString();
  w.ctx.nieuweVlucht = { ...w.vlucht, vertrekAt: later(w.vlucht.vertrekAt), aankomstAt: later(w.vlucht.aankomstAt) };
  const voor = JSON.stringify(w.db.data), poorten = [];
  let ingetrokken = true;
  const post = herstelroute(w.ctx, (req, res, soort) => {
    poorten.push(soort);
    if (!ingetrokken) return false;
    res.status(428).json({ error: 'Gegevens opnieuw bevestigen' }); return true;
  });
  const beeld = await post('/api/mob/heelreis/bijwerken', S, { id });
  assert.equal(beeld.status, 200);
  assert.equal(beeld.body.gevolgen.regels.filter(r => r.soort === 'rit').length, 4);
  assert.equal(beeld.body.gevolgen.regels.filter(r => r.soort === 'vervoerbewijs').length, 20);
  assert.deepEqual(poorten, []);
  assert.equal((await post('/api/mob/heelreis/bijwerken', S, { id, akkoord: 0 })).status, 428);
  assert.deepEqual(poorten, ['reservering']);
  assert.equal(JSON.stringify(w.db.data), voor);
  ingetrokken = false;
  assert.equal((await post('/api/mob/heelreis/bijwerken', S, { id, akkoord: 0 })).body.verzet, 4);
  assert.equal((await post('/api/mob/heelreis/bijwerken', S, { id, akkoord: 0 })).body.verzet, 0);
  assert.equal(w.open().ritten, 4);
});
