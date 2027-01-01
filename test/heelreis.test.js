/* DE HELE REIS IN EEN KEER (kern/mobiliteit/heelreis*.js): vlucht, ritten en
   kaartjes van losse vervoerders als een geheel. Wat hier bewezen wordt:
   - heel of niets: welk onderdeel ook weigert of omvalt, er blijft niets staan
     en een al betaald kaartje wordt terugbetaald;
   - een uitval halverwege is op te ruimen zonder iets dubbel te doen;
   - valt de server om na welke stap of betaling ook, dan staat daarna alles er
     of is al het geld terug, en opruimen koopt niets opnieuw;
   - een leeg, half of tegenstrijdig antwoord is geen bewijs: niet dat iets er
     ligt, niet dat er niets ligt en niet dat het geld terug is;
   - elk onderdeel dat het lid ziet, wijst naar de boeking bij zijn eigenaar;
   - dezelfde tik boekt een keer, ook tegelijk, en maakt af wat er met een weggevallen
     antwoord verloren ging;
   - weet de kaartverkoop niet of een kaartje betaald is, dan vraagt de reis dezelfde
     aankoop nog eens, en houdt na drie keer op;
   - een andere vlucht neemt de ritten mee, na akkoord en met hun kosten, en
     terug naar de eerste vlucht geeft nieuwe ritten en geen geannuleerde;
   - gaat er iemand niet mee, dan gaat de wagen weg die over is, en meer niet;
   - wat RTG niet kan verzetten heet bij zijn naam: onderweg, begonnen, voorbij
     of een andere luchthaven;
   - het lid ziet elke reis, met per onderdeel de stand en de prijs van nu; kostte het
     geld om een rit te verzetten of te annuleren, dan blijft dat bedrag erbij staan;
   - kan de vlucht zelf niet meer los, dan gaat de rest los en staat erbij waarom;
   - annuleerde het lid zijn vlucht en staan zijn ritten er nog, dan blijft de reis in
     beeld tot hij die ook laat gaan;
   - over HTTP: van plan tot verplaatsen, met echte kaartverkoop;
   - over HTTP: loslaten en bijwerken weigeren zonder sessie, een gast en een
     ander lid, en laten een geboekte reis heel; schuift de airline de vlucht,
     dan ziet het lid eerst wat er meegaat en schuift de rit pas na het akkoord;
   - over HTTP: een overstap op een andere luchthaven, met de rit ertussen erbij.
   WAT HIER NIET BEWEZEN IS: het loslaten zelf (een boeking die bleef hangen)
   loopt hier alleen op de kern, met een namaakvlucht, -rit en -kaartje. Met een
   echte server die omvalt, op PostgreSQL: test/reis-opslag.pg.test.js.
   Draai los: node --test test/heelreis.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');
const meldingstub = require('./lib/meldingstub');
const { overstapRijen } = require('../server/kern/reisoverzicht-vlucht');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const S = { key: 'lid1', tier: 'rtg' };

/* Een wereld met een namaakvlucht, -rit en -kaartverkoop die elk kunnen weigeren of
   omvallen, zodat elke breuk op elke plek te zetten is. Hoe een kaartaankoop heet en
   dichtgaat is hier de echte code (kern/mobiliteit/kaartherstel.js).

   `breuk.pg` rekent zoals PostgreSQL binnen een verzoek: de order, het geld en een
   eigen vastlegging (een reis, een kaartje) liggen meteen vast, een gewone wijziging
   (een rit) pas met `antwoord()`. `breuk.sterf` laat de server omvallen direct na de
   zoveelste vastlegging ('stap') of betaling ('geld'); `herstart()` geeft wat er dan
   nog is. `herladen()` geeft een verse server op dezelfde gegevens, zonder breuk. */
function wereld(breuk = {}, bewaard = null) {
  const db = { data: bewaard?.data || { mobHeleReizen: [], mobOpdrachten: [], mobKaartjes: [], mobKaartAankopen: {} } }, berichten = [];
  const orders = new Map(bewaard?.orders), betalingen = new Map(bewaard?.betalingen), terugboekingen = new Map(bewaard?.terugboekingen), boekingen = bewaard?.boekingen || [];
  const kaarten = { get: id => db.data.mobKaartjes.find(k => k.id === id), has: id => !!kaarten.get(id), set: (id, k) => { kaarten.delete(id); db.data.mobKaartjes.push(k); },
    delete: id => { db.data.mobKaartjes = db.data.mobKaartjes.filter(k => k.id !== id); }, values: () => db.data.mobKaartjes.values(), get size() { return db.data.mobKaartjes.length; } };
  const tel = { stap: 0, geld: 0, koop: 0, bewaar: 0, duurzaam: [] };
  let vast = structuredClone(db.data), dood = false;
  const leef = () => { if (dood) throw new Error('uitval'); };
  const telt = soort => { tel[soort]++; if (breuk.sterf && breuk.sterf[0] === soort && --breuk.sterf[1] === 0) { dood = true; leef(); } };
  let teller = bewaard?.teller || 0, klokt = bewaard?.klokt || Date.now(), beurt = {};
  const breek = (soort, fase) => { const nr = beurt[soort + fase] = (beurt[soort + fase] || 0) + 1, b = breuk[soort + fase];
    if (b && b.nr === nr) { if (b.val) throw new Error('uitval'); return { status: 409, error: 'nee' }; } return null; };
  const plek = (label, x) => ({ lat: 38 + x, lng: 1, label });
  const vlucht = { id: 'v1', nummer: 'RT1', bestemming: 'Porto', prijs: 10000, bron: 'vluchtverkoop:v1', kenmerk: 'zoals nu', vertrekAt: new Date(klokt + 5 * 86400000).toISOString(),
    aankomstAt: new Date(klokt + 5 * 86400000 + 7200000).toISOString(), aankomst: plek('Porto', 3) };
  const lucht = { plek: () => ({ zaak: 'LUCHT' }), reisVlucht: () => vlucht,
    async orderMaak(s, c, d) {
      leef(); const al = [...orders.values()].find(o => o.idem === d.idem); if (al) return { ok: true, order: al };
      if (d.zoek) return { status: 404, error: 'Deze order is er niet.' };
      const b = breek('vlucht', 'leg'); if (b) return b;
      const o = { id: 'o' + (++teller), idem: d.idem, status: 'actief', totaal: d.prijs * d.aantal, vlucht: { id: 'v1', nummer: 'RT1', bestemming: 'Porto', datum: vlucht.vertrekAt.slice(0, 10), tijd: vlucht.vertrekAt.slice(11, 16) }, reizigers: Array.from({ length: d.aantal }, (_, i) => ({ nr: i + 1 })) }; orders.set(o.id, o); return { ok: true, order: o };
    },
    async orderVoorstel(s, id) { leef(); if (breuk.dicht) return { status: 409, error: breuk.dicht }; return orders.get(id).status === 'actief' ? { ok: true, voorstel: { versie: 1, verschil: 0, kenmerk: 'voorstel:' + id, gevolgen: { bijkomend: 0 } } } : { status: 409, error: 'Deze order is geannuleerd.' }; },
    async orderWijzig(s, id, w) { const b = breek('vlucht', 'los'); if (b) return b; if (w.kenmerk !== 'voorstel:' + id) return { status: 409, error: 'een ander voorstel' }; orders.get(id).status = 'geannuleerd'; return { ok: true }; },
    async mijnOrders() { return { orders: [...orders.values()] }; }, vluchtTijden: id => (ctx.vluchten || {})[id] || ctx.nieuweVlucht || vlucht };
  const ov = i => ({ wijze: 'ov', kaartTeKoop: true, prijs: 300, bron: 'ovlijn:V' + i + '/L' + i, minuten: 20, lijnId: 'L' + i, lijnNaam: 'Lijn ' + i, vervoerder: 'V' + i, van: Object.assign(plek('a', 1), { id: 'a' }), naar: Object.assign(plek('b', 2), { id: 'b' }) });
  /* Pay bewaart de boeking voor het antwoord weggaat, ook als dat antwoord wegvalt. */
  const VELDEN = ['van', 'naar', 'centen', 'soort', 'ref'], rij = (b, id) => ({ id, at: breuk.boekingAt ?? ctx.nu(), ...Object.fromEntries(VELDEN.map(v => [v, b[v]])) });
  const pay = {
    async boekBekend(b) { leef(); const f = breek('kaartje', 'zoek'); if (f) return f; const r = betalingen.get(b.economischeSleutel);
      return r ? { ok: true, boeking: structuredClone(r) } : { status: 404, code: 'PAY_BOEKING_ONBEKEND', onbekend: true, error: 'niet betaald' }; },
    async boekAsync(b) { leef(); const f = breek('kaartje', 'los'); if (f) return f;
      const oud = terugboekingen.get(b.economischeSleutel); if (oud && !VELDEN.every(v => oud[v] === b[v])) return { status: 409, error: 'De economische sleutel hoort bij een andere beweging.' };
      const r = oud || rij(b, 'pay-' + (terugboekingen.size + 1)); if (!oud) { terugboekingen.set(b.economischeSleutel, r); boekingen.push(-b.centen); } telt('geld');
      const uit = { ok: true, boeking: structuredClone(r), herhaald: !!oud }; return breuk.ontvangst ? breuk.ontvangst(uit) : uit; } };
  const ctx = { klok: () => klokt, nu: () => new Date(klokt).toISOString(), id: p => p + (++teller), schoon: (v, n) => String(v == null ? '' : v).slice(0, n), crypto: require('node:crypto'),
    save() { tel.bewaar++; }, notify: meldingstub((key, m) => berichten.push(m.body)), codenaamVan: () => 'Zwaluw', hierAlsNaam: p => p, lucht: () => lucht, magVerkopen: () => ({ mag: true }), pay,
    opslag: { bak: n => db.data[n], lees: n => db.data[n] }, kaartStand: k => ({ stand: k.terugbetaald && k.terugbetaald.volledig ? 'terugbetaald' : 'geldig' }), kaartMet: id => kaarten.get(id) || null,
    async bewerkCollectie(vorm, werk, opties) { await null; leef(); const d = {}, namen = Object.keys(vorm); if (opties?.duurzaam) tel.duurzaam.push(namen.join('+')); for (const k of namen) d[k] = structuredClone((breuk.pg ? vast : db.data)[k]);
      const uit = werk(d); for (const k of namen) { db.data[k] = d[k]; vast[k] = structuredClone(d[k]); } telt('stap'); return uit; },
    reisPlan: (s, b) => ({ ok: true, van: plek('Thuis', 0), naar: plek('Veld', 1), afgevallen: [], opties: breuk.voet ? [{ id: 'voet', naam: 'Te voet en met de bus', totaal: { minuten: 30 },
      etappes: [{ wijze: 'lopen', minuten: 10, van: plek('Thuis', 0), naar: plek('a', 1) }, Object.assign(ov(1), { kaartTeKoop: false, kaartReden: 'geen afspraak' })] }] : [{ id: 'mix', naam: 'Mix', totaal: { minuten: 60 },
      etappes: [{ wijze: 'taxi', prijs: 1500, bron: 'tarief:standaard', minuten: 20, van: plek('Thuis', 0), naar: plek('Halte', 1) }, ov(b.van.zaak || b.naar.zaak ? 1 : 2), ov(3)] }] }),
    opdrachtMaak(a, b) { leef(); const f = breek('taxi', 'leg'); if (f) return f; const o = { ref: 'r' + (++teller), status: 'aangevraagd', prijs: 1500, gemaakt: ctx.nu(), van: b.van, naar: b.naar, vertrek: b.vertrek, reizigers: b.reizigers,
      vertrekWens: b.vertrek, ritAfspraak: { annuleerCenten: 750, noshowCenten: 0, termijnMin: 30 * 1440 } }; db.data.mobOpdrachten.push(o); return { ok: true, opdracht: o }; },
    ritKostenOpen: () => breuk.ritOpen || null,
    opdrachtMet: ref => db.data.mobOpdrachten.find(o => o.ref === ref) || null,
    opdrachtAnnuleer(ref) { const f = breek('taxi', 'los'); if (f) return f; const o = ctx.opdrachtMet(ref), kosten = o.status === 'geaccepteerd' && klokt - Date.parse(o.gemaakt) > 300000 ? o.prijs / 2 : 0;
      Object.assign(o, { status: 'geannuleerd', annuleerKosten: kosten }); return { ok: true, kosten }; },
    /* Zoals de echte (kaartkoop.js): eerst de aankoop vast, dan het geld, dan het kaartje
       vast. Is hij intussen gestaakt, dan komt er geen kaartje meer. */
    async kaartKoop(s, b, intern) { leef(); tel.koop++; assert.equal(intern.stil, true, 'de reis meldt zichzelf; geen bericht per kaartje'); const koop = ctx.aankoopVan('Zwaluw', b.idem), id = koop.id, dicht = d => !!(d.mobKaartAankopen[id] || {}).gestaakt, VORM = { mobKaartAankopen: 'kaart', mobKaartjes: 'lijst' };
      if (kaarten.has(id)) return { ok: true, kaartje: kaarten.get(id) };
      const f = breek('kaartje', 'leg'); if (f) return f;
      if (!await ctx.bewerkCollectie(VORM, d => !dicht(d) && (d.mobKaartAankopen[id] = { versie: 1 }))) return { status: 409, error: 'Deze aankoop ging niet door.' };
      if (!betalingen.has(koop.sleutel)) { betalingen.set(koop.sleutel, rij(ctx.kaartBeweging('Zwaluw', b.vervoerder, 300, koop), 'koop-' + (betalingen.size + 1))); boekingen.push(300); telt('geld'); }
      if (breuk.onzeker && breuk.onzeker.nr === betalingen.size && breuk.onzeker.keer-- > 0) return { status: 503, error: 'De aankoop is nog niet bevestigd.' };
      if (breuk.naBetalen === betalingen.size) throw new Error('uitval na betalen'); if (breuk.tijdensBetalen) await breuk.tijdensBetalen(id);
      const k = { id, prijs: 300, vervoerder: b.vervoerder, codenaam: 'Zwaluw' };
      return await ctx.bewerkCollectie(VORM, d => !dicht(d) && (delete d.mobKaartAankopen[id], d.mobKaartjes.push(k))) ? { ok: true, kaartje: k } : { status: 503, error: 'De aankoop is nog niet bevestigd.' }; } };
  for (const m of ['kaartherstel', 'heelreis-plan', 'heelreis-stappen', 'heelreis', 'heelreis-volg', 'heelreis-beeld']) Object.assign(ctx, require('../server/kern/mobiliteit/' + m)(ctx));
  const open = () => ({ orders: [...orders.values()].filter(o => o.status === 'actief').length, ritten: db.data.mobOpdrachten.filter(o => o.status !== 'geannuleerd').length, saldo: boekingen.reduce((a, b) => a + b, 0) });
  const herladen = () => wereld({}, JSON.parse(JSON.stringify({ data: db.data, orders: [...orders], betalingen: [...betalingen], terugboekingen: [...terugboekingen], boekingen, teller, klokt })));
  return { ctx, db, open, orders, kaarten, betalingen, terugboekingen, berichten, tel, herladen, vooruit: ms => { klokt += ms; }, vlucht, heel: () => { for (const k of Object.keys(breuk)) delete breuk[k]; },
    dicht: waarom => { breuk.dicht = waarom; }, antwoord: () => { vast = structuredClone(db.data); }, herstart: sterf => { dood = false; breuk.sterf = sterf; db.data = structuredClone(vast); } };
}
// 5 reizigers: 2 taxi's per kant, en 5 kaartjes per lijn
const BODY = { vluchtId: 'v1', aantal: 5, van: {}, naar: {}, voor: 'mix', na: 'mix', kenmerk: 'zoals nu', idem: 'tik' };
const TOTAAL = 5 * 10000 + 2 * (2 * 1500 + 2 * 5 * 300);
const boek = (w, extra) => w.ctx.heelBoek(S, Object.assign({}, BODY, { totaal: TOTAAL }, extra));

test('staat er nog een bedrag van een vorige rit open, dan begint een hele reis met taxi niet', async () => {
  const w = wereld({ ritOpen: { status: 409, code: 'RITKOSTEN_OPEN', error: 'open' } }), uit = await boek(w);
  assert.deepEqual([uit.status, uit.code, w.open()], [409, 'RITKOSTEN_OPEN', LEEG]); assert.equal(w.db.data.mobHeleReizen.length, 0);
});
const LEEG = { orders: 0, ritten: 0, saldo: 0 };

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
  // elk bedrag wijst naar wat er echt ligt: de order, de rit en het kaartje zelf
  const hr = w.db.data.mobHeleReizen[0], grond = hr.onderdelen.filter(d => d.soort !== 'vlucht');
  assert.equal(hr.bron, 'som:onderdelen'); assert.equal(hr.onderdelen[0].bron, 'vluchtorder:' + [...w.orders.keys()][0]);
  assert.deepEqual(grond.filter(d => d.soort === 'taxi').map(d => d.bron), w.db.data.mobOpdrachten.map(o => 'rit:' + o.ref));
  assert.ok(grond.length === 24 && grond.filter(d => d.soort === 'kaartje').every(d => w.kaarten.has(d.ref) && d.bron === 'kaartje:' + d.ref));
  assert.equal(hr.totaal, hr.aantal * hr.onderdelen[0].perStuk + grond.reduce((n, d) => n + d.prijs, 0), 'het totaal is na te rekenen uit de eigen onderdelen');
  const SOORT = { vlucht: 'vluchtorder', taxi: 'vervoersopdracht', kaartje: 'vervoerbewijs' };
  assert.deepEqual(m.onderdelen.map(d => d.bron), hr.onderdelen.map(d => ({ soort: SOORT[d.soort], id: d.ref, beschikbaar: true })), 'het lid ziet dezelfde boeking als er bewaard is');
});

test('boeken geldt voor de vlucht zoals het lid hem zag, en legt hem met dat kenmerk vast', async () => {
  const w = wereld(), gezien = [], echt = w.ctx.lucht().orderMaak;
  w.ctx.lucht().orderMaak = (s, c, d) => { gezien.push(d.kenmerk); return echt(s, c, d); };
  for (const kenmerk of ['zoals eerst', undefined, null]) { const r = await boek(w, { kenmerk }); assert.equal(r.status, 409); assert.match(r.error, /tijden of voorwaarden.*niets geboekt/); }
  assert.deepEqual([w.open(), w.db.data.mobHeleReizen, gezien], [LEEG, [], []], 'niets geboekt, niets bewaard en niets gevraagd');
  assert.equal((await boek(w)).ok, true); assert.deepEqual(gezien, ['zoals nu']);
  w.vlucht.kenmerk = 'zoals straks'; const nog = await boek(w); assert.deepEqual([nog.ok, nog.herhaald, w.open().orders], [true, true, 1], 'schuift hij daarna, dan is dezelfde tik nog steeds dezelfde reis');
});

test('een overstap op een andere luchthaven: de rit ertussen hoort erbij, moet op tijd zijn en schuift mee', async () => {
  const w = wereld(), T = m => new Date(Date.parse(w.vlucht.vertrekAt) + m * 60000).toISOString(), p = (label, x) => ({ lat: 45 + x, lng: 2, label });
  const over = (land, weg) => [{ plaats: 'Parijs', landt: T(land), vertrekt: T(weg), van: p('CDG', 0), naar: p('Orly', 1) }];
  w.vlucht.wissels = over(90, 400); w.vlucht.aankomstAt = T(520);
  const plan = w.ctx.heelPlan(S, { vluchtId: 'v1', aantal: 2 }); assert.equal(plan.ok, true, plan.error);
  assert.deepEqual([plan.over[0].id, plan.over[0].plaats, plan.over[0].opties.length], ['over-0', 'Parijs', 1]);
  const r = await w.ctx.heelBoek(S, { vluchtId: 'v1', aantal: 2, kenmerk: 'zoals nu', 'over-0': 'mix', totaal: 20000 + plan.over[0].opties[0].prijs, idem: 'over' }); assert.equal(r.ok, true, r.error);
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

test('betaald, en de kaartverkoop weet het even niet: dezelfde aankoop nog eens, en een keer betaald', async () => {
  for (const nr of [1, 7, 20]) for (const keer of [1, 2]) {
    const w = wereld({ pg: true, onzeker: { nr, keer } }), r = await boek(w); assert.equal(r.ok, true, r.error); w.herstart();
    assert.deepEqual([w.open(), w.kaarten.size, w.tel.koop, w.tel.geld], [{ orders: 1, ritten: 4, saldo: 6000 }, 20, 20 + keer, 20], nr + ': ' + keer);
  }
  /* blijft het zo, dan houdt het na drie keer op en gaat alles los */
  const w = wereld({ pg: true, onzeker: { nr: 3, keer: 99 } }), r = await boek(w); assert.equal(r.status, 409); assert.match(r.error, /Alles is teruggedraaid/);
  assert.deepEqual([w.tel.koop, w.betalingen.size, w.open()], [2 + 3, 3, LEEG]);
});

test('staat de reis vast en lukt alleen het bericht niet, dan is hij gewoon geboekt', async () => {
  const w = wereld(); w.ctx.notify.vast = async () => { throw new Error('de opslag is weg'); };
  const r = await boek(w); assert.deepEqual([r.ok, r.status, w.berichten], [true, undefined, []]); assert.deepEqual(w.open(), { orders: 1, ritten: 4, saldo: 6000 }); assert.equal(w.db.data.mobHeleReizen[0].status, 'geboekt');
});

test('viel het antwoord weg, dan kijkt dezelfde tik nog eens bij de vlucht (daar hangt de visumtaak aan) en boekt hij niets', async () => {
  const w = wereld(), gezien = [], lucht = w.ctx.lucht(), echt = lucht.orderMaak; let stuk = false;
  lucht.orderMaak = (s, c, d) => { gezien.push([!!d.zoek, d.idem]); if (stuk) throw new Error('uitval'); return echt(s, c, d); };
  const { id } = await boek(w), [eerst] = gezien; assert.equal(eerst[0], false);
  for (stuk of [false, true]) { assert.deepEqual(await boek(w), { ok: true, herhaald: true, id }, 'ook als dat kijken niet lukt'); assert.deepEqual(gezien.pop(), [true, eerst[1]]); }
  assert.deepEqual([gezien.length, w.open()], [1, { orders: 1, ritten: 4, saldo: 6000 }]);
  /* een andere reis op dezelfde sleutel is een nee, en dan kijken we nergens */
  assert.equal((await boek(w, { aantal: 1, totaal: 1 })).status, 409); assert.equal(gezien.length, 1);
});

test('loslaten dat niet lukt heet "herstel", en is later zonder dubbel werk af te ronden', async () => {
  for (const los of ['vluchtlos', 'taxilos', 'kaartjelos']) {
    const w = wereld({ kaartjeleg: { nr: 3 }, [los]: { nr: 1 } }), r = await boek(w);
    assert.equal(r.status, 503, los); assert.notDeepEqual(w.open(), LEEG);
    assert.equal((await w.ctx.heelMijn(S)).reizen[0].status, 'herstel');
    w.heel();
    assert.equal((await w.ctx.heelLoslaten({ key: 'ander' }, r.id)).status, 404);
    assert.equal((await w.ctx.heelLoslaten(S, r.id)).ok, true); assert.deepEqual(w.open(), LEEG, los);
    assert.deepEqual(await w.ctx.heelLoslaten(S, r.id), { ok: true, id: r.id, herhaald: true }, 'viel alleen het antwoord weg, dan is het nog steeds goed'); assert.deepEqual(w.open(), LEEG, los);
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

const ALLES = { orders: 1, ritten: 4, saldo: 6000 };
test('de server valt om na elke stap en na elke betaling: alles staat er, of het geld is terug', async () => {
  const goed = wereld({ pg: true }); assert.equal((await boek(goed)).ok, true); goed.herstart(); assert.deepEqual(goed.open(), ALLES, 'geboekt is geboekt, ook als het antwoord verloren gaat');
  assert.equal(goed.tel.geld, 20); assert.ok(goed.tel.stap > 50);
  for (const soort of ['stap', 'geld']) for (let nr = 1; nr <= goed.tel[soort]; nr++) {
    const w = wereld({ pg: true, sterf: [soort, nr] }), plek = soort + ' ' + nr; await assert.rejects(boek(w), /uitval/, plek); w.herstart();
    const r = w.db.data.mobHeleReizen[0], koop = w.tel.koop;
    if (soort === 'stap' && nr === 1) { assert.deepEqual([r, w.open()], [undefined, LEEG], 'er was nog niets begonnen'); continue; }
    if (soort === 'stap' && nr === goed.tel.stap) {
      assert.deepEqual([r.status, w.open(), (await boek(w)).herhaald], ['geboekt', ALLES, true]); assert.ok(r.onderdelen.every(d => d.soort === 'taxi' ? w.ctx.opdrachtMet(d.ref) : d.soort !== 'kaartje' || w.kaarten.has(d.ref)), 'elke rit en elk kaartje is er echt'); continue;
    }
    assert.equal(r.status, 'bezig', plek); assert.equal((await boek(w)).status, 409, 'een half geboekte reis heet niet geboekt');
    w.vooruit(121000); assert.deepEqual([await w.ctx.heelLoslaten(S, r.id), w.open(), w.tel.koop], [{ ok: true, id: r.id }, LEEG, koop], plek + ': het geld is terug en er is niets opnieuw gekocht');
    assert.equal((await w.ctx.heelLoslaten(S, r.id)).herhaald, true, 'en dat is klaar');
    w.herstart(); assert.deepEqual(w.open(), LEEG, plek); assert.ok([...w.kaarten.values()].every(k => k.terugbetaald && k.terugbetaald.volledig), plek + ': een kaartje waarvan het geld terug is, geldt niet meer');
  }
});
test('valt de server ook om tijdens het opruimen, dan maakt een volgende keer het af, zonder dubbel geld terug', async () => {
  const begin = async sterf => { const w = wereld({ pg: true, sterf: ['geld', 3] }); await assert.rejects(boek(w)); w.herstart(sterf); w.vooruit(121000); return [w, w.db.data.mobHeleReizen[0].id]; };
  const [meet, mid] = await begin(), voor = Object.assign({}, meet.tel); assert.equal((await meet.ctx.heelLoslaten(S, mid)).ok, true);
  for (const soort of ['stap', 'geld']) for (let nr = 1; nr <= meet.tel[soort] - voor[soort]; nr++) {
    const [w, id] = await begin([soort, nr]), plek = soort + ' ' + nr; await assert.rejects(w.ctx.heelLoslaten(S, id), /uitval/, plek); w.herstart();
    const klaar = w.db.data.mobHeleReizen[0].status === 'mislukt'; if (!klaar) assert.equal((await w.ctx.heelLoslaten(S, id)).ok, true, plek); assert.deepEqual(w.open(), LEEG, plek);
  }
});
test('weten we niet of er betaald is, dan blijft het openstaan en heet het geen "teruggedraaid"', async () => {
  const w = wereld({ pg: true, sterf: ['geld', 3], kaartjezoek: { nr: 1 } }); await assert.rejects(boek(w)); w.herstart(); w.vooruit(121000); const id = w.db.data.mobHeleReizen[0].id;
  const een = await w.ctx.heelLoslaten(S, id); assert.equal(een.status, 503); assert.match(een.error, /Nog niet alles is teruggedraaid/); assert.deepEqual([w.open().saldo, w.db.data.mobHeleReizen[0].status], [300, 'herstel'], 'het ene kaartje waarvan we het niet weten');
  assert.equal((await w.ctx.heelMijn(S)).reizen[0].status, 'herstel', 'het lid ziet dat er nog iets openstaat'); assert.equal((await w.ctx.heelLoslaten(S, id)).ok, true); assert.deepEqual(w.open(), LEEG);
});
test('de ritten verzetten: de nieuwe rit, de oude en de reis liggen samen vast, of geen van drieen', async () => {
  const w = wereld({ pg: true }); await boek(w); w.antwoord(); const order = [...w.orders.keys()][0], v = Object.assign({}, w.vlucht, { vertrekAt: new Date(Date.parse(w.vlucht.vertrekAt) + 86400000).toISOString(), aankomstAt: new Date(Date.parse(w.vlucht.aankomstAt) + 86400000).toISOString() });
  const beeld = () => [w.db.data.mobHeleReizen[0].onderdelen.filter(d => d.soort === 'taxi').map(d => [d.ref, d.vertrekAt]), w.db.data.mobOpdrachten.map(o => [o.ref, o.status])], eerst = beeld(), stap = w.tel.stap;
  assert.equal((await w.ctx.heelVolg(S, order, v)).verzet, 4); assert.equal(w.tel.stap, stap, 'geen eigen vastlegging'); w.herstart(); assert.deepEqual(beeld(), eerst, 'zonder antwoord is er niets veranderd');
  assert.equal((await w.ctx.heelVolg(S, order, v)).verzet, 4); w.antwoord(); w.herstart(); const na = beeld(); assert.equal(na[1].filter(x => x[1] === 'geannuleerd').length, 4);
  for (const [ref] of na[0]) assert.equal(w.ctx.opdrachtMet(ref).status, 'aangevraagd', 'elke rit in de reis is een rit die er is');
});
test('ontbreekt er bij het vastleggen een rit of een kaartje, dan heet de reis niet geboekt en gaat alles los', async () => {
  for (const naam of ['kaartMet', 'opdrachtMet']) {
    const w = wereld({ pg: true }), weg = Object.assign({}, w.ctx, { [naam]: () => null }); Object.assign(weg, require('../server/kern/mobiliteit/heelreis')(weg));
    const uit = await weg.heelBoek(S, Object.assign({}, BODY, { totaal: TOTAAL })); assert.deepEqual([uit.status, uit.error], [409, 'De reis kon niet worden vastgelegd. Alles is teruggedraaid; er is niets geboekt.'], naam);
    w.herstart(); assert.deepEqual([w.db.data.mobHeleReizen[0].status, w.open(), w.berichten], ['mislukt', LEEG, []], naam);
  }
});
test('laat het lid de reis los terwijl hij nog wordt geboekt, dan stopt het boeken en is alles terug', async () => {
  for (const nr of [1, 7, 20]) {
    let los = null; const w = wereld({ pg: true, tijdensBetalen: async () => { if (w.betalingen.size !== nr || los) return; w.vooruit(121000); los = await w.ctx.heelLoslaten(S, w.db.data.mobHeleReizen[0].id); } });
    const uit = await boek(w); assert.equal(los.ok, true, 'losgelaten bij kaartje ' + nr); assert.ok([409, 503].includes(uit.status), nr + ': ' + uit.status); assert.equal(uit.ok, undefined);
    w.herstart(); w.vooruit(121000); if (w.db.data.mobHeleReizen[0].status !== 'mislukt') assert.equal((await w.ctx.heelLoslaten(S, w.db.data.mobHeleReizen[0].id)).ok, true);
    assert.deepEqual([w.open(), w.betalingen.size, w.db.data.mobHeleReizen[0].status], [LEEG, nr, 'mislukt'], 'na het loslaten is er niets meer gekocht, en het geld is terug'); assert.ok([...w.kaarten.values()].every(k => k.terugbetaald && k.terugbetaald.volledig)); assert.deepEqual(w.berichten, [], 'en het lid leest nergens dat zijn reis vaststaat');
  }
  /* precies tussen twee onderdelen in: dan koopt RTG het volgende niet meer; en na het laatste heet hij niet geboekt */
  for (const [nr, zin] of [[5, 'Deze boeking is intussen losgelaten.'], [20, 'De reis kon niet worden vastgelegd.']]) {
  const w = wereld({ pg: true }), stap = w.ctx.heelStap, tussen = Object.assign({}, w.ctx, { heelStap: Object.assign({}, stap, { async legVast(...a) { const uit = await stap.legVast(...a);
    if (a[2].soort === 'kaartje' && w.tel.koop === nr) { w.vooruit(121000); assert.equal((await w.ctx.heelLoslaten(S, w.db.data.mobHeleReizen[0].id)).ok, true); } return uit; } }) }); Object.assign(tussen, require('../server/kern/mobiliteit/heelreis')(tussen));
  const uit = await tussen.heelBoek(S, Object.assign({}, BODY, { totaal: TOTAAL })); assert.deepEqual([uit.status, uit.error, w.tel.koop, w.open(), w.berichten], [409, zin + ' Alles is teruggedraaid; er is niets geboekt.', nr, LEEG, []]);
  }
});
test('ging de boeking niet door, dan geldt een terugbetaald kaartje ook na een herstart niet meer', async () => {
  const w = wereld({ pg: true, kaartjeleg: { nr: 3 } }); assert.equal((await boek(w)).status, 409);
  w.herstart(); assert.deepEqual([...w.kaarten.values()].map(k => (k.terugbetaald || {}).volledig), [true, true], 'het antwoord was een fout, en toch ligt dit vast'); assert.deepEqual(w.open(), LEEG);
  assert.deepEqual(w.tel.duurzaam, ['mobKaartAankopen+mobKaartjes', 'mobKaartjes', 'mobKaartjes', 'mobKaartjes', 'mobKaartjes'], 'de gestaakte aankoop en van beide teruggaven eerst het bedrag en dan het merk vragen de opslag om bewijs dat het er staat');
});

test('een dag later: de ritten gaan mee, met hun kosten, en een kaartje blijft staan', async () => {
  const w = wereld(); await boek(w);
  const order = [...w.orders.keys()][0], een = w.db.data.mobOpdrachten[0], oud = een.vertrek;
  een.status = 'geaccepteerd'; w.vooruit(600000);
  const later = t => new Date(Date.parse(t) + 86400000).toISOString();
  const v = { ...w.vlucht, vertrekAt: later(w.vlucht.vertrekAt), aankomstAt: later(w.vlucht.aankomstAt) };
  const g = w.ctx.heelGevolg(S.key, order, v);
  assert.equal(g.bijkomend, 750, 'de chauffeur was al toegewezen: het afgesproken bedrag (ritafspraak.js, 30 december 2026)');
  assert.equal(g.regels.filter(x => x.uitkomst === 'gaat-mee').length, 4);
  assert.ok(g.regels.filter(x => x.soort === 'vervoerbewijs').every(x => x.uitkomst === 'zelf'));
  assert.equal(w.ctx.heelGevolg('ander', order, v).regels.length, 0);
  w.ctx.nieuweVlucht = v;
  assert.equal((await w.ctx.heelMijn(S)).reizen[0].pastNiet, true);
  const id = w.db.data.mobHeleReizen[0].id;
  const anders = await w.ctx.heelBijwerken(S, { id, akkoord: 0 }); assert.deepEqual([anders.status, /kosten zijn intussen veranderd/.test(anders.error)], [409, true], 'andere kosten dan het lid zag');
  assert.equal((await w.ctx.heelBijwerken(S, { id, akkoord: 750 })).verzet, 4);
  const KLAAR = { status: 409, error: 'Er valt niets meer bij te werken. Kijk bij Mijn reizen hoe uw vervoer nu staat.' }; assert.deepEqual(await w.ctx.heelBijwerken(S, { id, akkoord: 750 }), KLAAR, 'nog eens dezelfde tik: het is al gebeurd');
  assert.equal(w.open().ritten, 4, 'vier nieuwe, vier oude los');
  assert.ok(w.db.data.mobOpdrachten.some(o => o.status === 'aangevraagd' && o.vertrek === later(oud)));
  assert.equal((await w.ctx.heelVolg(S, order, v)).verzet, 0, 'nog een keer doet niets');
  await w.ctx.heelVolg(S, order, null); assert.equal(w.open().ritten, 0, 'de vlucht vervalt: de ritten ook');
  for (const akkoord of [undefined, 750]) assert.deepEqual(await w.ctx.heelBijwerken(S, { id, akkoord }), KLAAR, 'ook als de hele reis intussen weg is');
});

test('kan de vlucht niet meer los, dan gaat de rest los en leest het lid waarom; en nog eens geeft hetzelfde', async () => {
  const waarom = 'Voor deze vlucht is al ingecheckt. Vraag het aan de balie.', zin = 'De rest is losgelaten, uw vlucht niet. ' + waarom;
  const w = wereld({ taxileg: { nr: 3 }, dicht: waarom }), r = await boek(w); assert.equal(r.status, 409); assert.ok(r.error.endsWith(zin), r.error); assert.doesNotMatch(r.error, /Alles is teruggedraaid/);
  assert.deepEqual(w.open(), { orders: 1, ritten: 0, saldo: 0 }, 'de vlucht staat er nog, de rest is weg'); assert.deepEqual((await w.ctx.heelMijn(S)).reizen, [], 'er valt niets meer af te ronden');
  assert.deepEqual(await w.ctx.heelLoslaten(S, r.id), { ok: true, id: r.id, blijft: zin, herhaald: true });
  /* de server viel om, het lid checkte in en rondt daarna pas af */
  const q = wereld(); await boek(q); const hang = q.db.data.mobHeleReizen[0]; hang.status = 'bezig'; q.vooruit(121000); q.dicht(waarom);
  assert.deepEqual(await q.ctx.heelLoslaten(S, hang.id), { ok: true, id: hang.id, blijft: zin }); assert.deepEqual(q.open(), { orders: 1, ritten: 0, saldo: 0 }); assert.equal(q.db.data.mobHeleReizen[0].status, 'mislukt');
  /* is de order er helemaal niet meer, dan valt er niets los te laten */
  const g = wereld(); await boek(g); const leeg = g.db.data.mobHeleReizen[0]; leeg.status = 'bezig'; g.vooruit(121000); g.ctx.lucht().orderVoorstel = async () => ({ status: 404, error: 'Order niet gevonden.' });
  assert.deepEqual(await g.ctx.heelLoslaten(S, leeg.id), { ok: true, id: leeg.id }); assert.equal(g.db.data.mobHeleReizen[0].status, 'mislukt');
  /* weten we niet of de vlucht los is, dan is het geen reden maar een storing */
  const s = wereld(); await boek(s); s.db.data.mobHeleReizen[0].status = 'bezig'; s.vooruit(121000); s.ctx.lucht().orderVoorstel = async () => ({ status: 503, error: 'even niet' });
  const nee = await s.ctx.heelLoslaten(S, s.db.data.mobHeleReizen[0].id); assert.equal(nee.status, 503); assert.equal(Object.hasOwn(nee, 'blijft'), false); assert.equal(s.db.data.mobHeleReizen[0].status, 'herstel');
});

/* ---- de vlucht of het gezelschap verandert ---- */
const DAG = 86400000, ritten = w => w.db.data.mobOpdrachten, rijden = w => ritten(w).filter(o => o.status !== 'geannuleerd');
const schuif = (v, ms, meer) => Object.assign({}, v, { vertrekAt: new Date(Date.parse(v.vertrekAt) + ms).toISOString(), aankomstAt: new Date(Date.parse(v.aankomstAt) + ms).toISOString() }, meer);
async function geboekt(breuk) { const w = wereld(breuk), r = await boek(w); assert.equal(r.ok, true, r.error); return Object.assign(w, { order: [...w.orders.keys()][0] }); }
const taxis = g => g.regels.filter(x => x.soort === 'rit'), delen = async w => (await w.ctx.heelMijn(S)).reizen[0].onderdelen;

test('heen en weer: terug naar de eerste vlucht geeft ritten die echt rijden, en niet de geannuleerde', async () => {
  const w = await geboekt(), v2 = schuif(w.vlucht, DAG, { id: 'v2' }), eerst = rijden(w).map(o => o.vertrek).sort(); w.ctx.vluchten = { v2 };
  assert.deepEqual(await w.ctx.heelVolg(S, w.order, v2), { verzet: 4, mislukt: [] });
  assert.deepEqual(await w.ctx.heelVolg(S, w.order, w.vlucht), { verzet: 4, mislukt: [] });
  assert.deepEqual([rijden(w).map(o => o.vertrek).sort(), ritten(w).length], [eerst, 12], 'vier ritten op de eerste tijd, en acht losgelaten');
  for (const d of w.db.data.mobHeleReizen[0].onderdelen.filter(x => x.soort === 'taxi')) { assert.equal(w.ctx.opdrachtMet(d.ref).status, 'aangevraagd'); assert.equal(d.bron, 'rit:' + d.ref); }
  assert.equal((await w.ctx.heelVolg(S, w.order, w.vlucht)).verzet, 0, 'nog een keer doet niets');
});
test('een rit verzetten kostte geld: dat bedrag blijft bij de reis staan, elke keer opnieuw en zonder dubbel', async () => {
  const w = await geboekt(), v2 = schuif(w.vlucht, DAG, { id: 'v2' }), v3 = schuif(w.vlucht, 2 * DAG, { id: 'v3' }), reis = async () => (await w.ctx.heelMijn(S)).reizen[0]; w.ctx.vluchten = { v2, v3 };
  const kosten = r => r.onderdelen.filter(d => d.titel === 'Geannuleerde rit').map(d => d.prijs), eerst = await reis(), oud = ritten(w)[0]; assert.deepEqual(kosten(eerst), []);
  oud.status = 'geaccepteerd'; w.vooruit(600000); assert.equal(w.ctx.heelGevolg(S.key, w.order, v2).bijkomend, 750); w.orders.get(w.order).vlucht.id = 'v2'; assert.equal((await w.ctx.heelVolg(S, w.order, v2)).verzet, 4);
  const na = await reis(), rij = na.onderdelen.find(d => d.titel === 'Geannuleerde rit'); assert.deepEqual(kosten(na), [750], 'alleen de rit die geld kostte'); assert.equal(na.onderdelen.length, eerst.onderdelen.length + 1);
  assert.deepEqual([rij.soort, rij.stand, rij.vast, rij.past, rij.bijwerken, rij.betaald, rij.bron], ['taxi', 'geannuleerd, dit kostte het', true, true, false, 0, { soort: 'vervoersopdracht', id: oud.ref, beschikbaar: true }]); assert.equal(na.pastNiet, false);
  /* nog een keer verzetten: de tweede komt erbij, de eerste blijft */
  const nieuw = w.ctx.opdrachtMet(w.db.data.mobHeleReizen[0].onderdelen.find(d => d.soort === 'taxi').ref); nieuw.status = 'geaccepteerd'; w.vooruit(600000); w.orders.get(w.order).vlucht.id = 'v3'; await w.ctx.heelVolg(S, w.order, v3); assert.deepEqual(kosten(await reis()), [750, 750]);
  await w.ctx.heelVolg(S, w.order, v3); assert.deepEqual(kosten(await reis()), [750, 750], 'nog een keer doet niets');
  /* en gaat er een wagen weg omdat er iemand niet meegaat, dan staat wat dat kostte er ook */
  const p = await geboekt(), alle = ritten(p); for (const o of alle) o.status = 'geaccepteerd'; p.vooruit(600000); p.orders.get(p.order).reizigers.pop(); assert.equal(p.ctx.heelGevolg(S.key, p.order, p.vlucht, 4).bijkomend, 1500); await p.ctx.heelVolg(S, p.order, p.vlucht, 4);
  assert.deepEqual([kosten((await p.ctx.heelMijn(S)).reizen[0]), rijden(p).length], [[750, 750], 2]);
  const g = await geboekt(); g.orders.get(g.order).reizigers.pop(); await g.ctx.heelVolg(S, g.order, g.vlucht, 4); assert.deepEqual([kosten((await g.ctx.heelMijn(S)).reizen[0]), rijden(g).length], [[], 2], 'kostte het niets, dan staat er ook niets');
});
test('de vlucht is geannuleerd en de ritten staan er nog: de reis blijft in beeld tot ook die los zijn', async () => {
  const w = await geboekt(), reis = async () => (await w.ctx.heelMijn(S)).reizen[0]; ritten(w)[0].status = 'geaccepteerd'; w.vooruit(600000); w.orders.get(w.order).status = 'geannuleerd';
  const open = await reis(); assert.deepEqual([open.status, open.pastNiet, open.rond], ['vervoer-open', true, false]); assert.match(open.uitleg, /^U annuleerde deze vlucht, maar uw vervoer staat er nog\./); assert.equal(open.onderdelen.filter(d => d.bijwerken).length, 4);
  const eerst = await w.ctx.heelBijwerken(S, { id: open.id }); assert.equal(eerst.gevolgen.bijkomend, 750); assert.equal(rijden(w).length, 4, 'kijken verandert niets'); assert.equal((await w.ctx.heelBijwerken(S, { id: open.id, akkoord: 0 })).status, 409);
  assert.deepEqual(await w.ctx.heelBijwerken(S, { id: open.id, akkoord: 750 }), { ok: true, verzet: 4, mislukt: [] }); assert.deepEqual([rijden(w).length, w.db.data.mobHeleReizen[0].status, (await w.ctx.heelMijn(S)).reizen], [0, 'geannuleerd', []]);
});
test('er gaat iemand niet mee: per kant een wagen minder, en de kaartjes die over zijn worden genoemd', async () => {
  const w = await geboekt(), g = w.ctx.heelGevolg(S.key, w.order, w.vlucht, 4), kaart = g.regels.filter(x => x.soort === 'vervoerbewijs');
  assert.deepEqual([taxis(g).map(x => [x.uitkomst, x.naarAt]), kaart.map(x => x.uitkomst)], [[['gaat-mee', null], ['gaat-mee', null]], Array(4).fill('zelf')]);
  assert.equal(taxis(g)[0].uitleg, 'Er reizen minder mensen mee. RTG annuleert deze rit.'); assert.equal(kaart[0].uitleg, 'Er reizen minder mensen mee. Dit kaartje heeft u niet meer nodig. Vraag de vervoerder of u geld terugkrijgt voor uw kaartje.');
  assert.equal(w.ctx.heelGevolg(S.key, w.order, w.vlucht, 5).regels.length, 0, 'met vijf is er niets te veel');
  assert.deepEqual(await w.ctx.heelVolg(S, w.order, w.vlucht, 4), { verzet: 2, mislukt: [] }); assert.deepEqual(rijden(w).map(o => o.reizigers), [4, 4], 'de wagen voor een gaat weg, die voor vier blijft');
  assert.equal(w.ctx.heelGevolg(S.key, w.order, w.vlucht, 4).regels.length, 0); assert.equal((await w.ctx.heelVolg(S, w.order, w.vlucht, 4)).verzet, 0);
  const na = w.ctx.heelGevolg(S.key, w.order, null, 4); assert.deepEqual([taxis(na).length, na.regels.length], [2, 18], 'annuleren: twee ritten en de zestien kaartjes die er nog zijn');
});
test('zegde het lid zelf al een wagen af, dan laat RTG de laatste goede rit staan', async () => {
  const w = await geboekt(); ritten(w)[1].status = 'geannuleerd';
  assert.equal(taxis(w.ctx.heelGevolg(S.key, w.order, w.vlucht, 4)).length, 1, 'alleen aan de andere kant is er een over');
  assert.equal((await w.ctx.heelVolg(S, w.order, w.vlucht, 4)).verzet, 1); assert.deepEqual(rijden(w).map(o => [o.van.label, o.reizigers]), [['Thuis', 4], ['Thuis', 4]]);
  const nieuw = await w.ctx.heelVolg(S, w.order, schuif(w.vlucht, DAG, { id: 'v2' }), 4); assert.deepEqual([nieuw.verzet, rijden(w).length], [2, 2], 'een andere vlucht haalt de afgezegde wagen niet terug');
});
test('wat RTG niet verzet heet bij zijn naam, en zijn kosten staan nooit bij wat het lid goedkeurt', async () => {
  const w = await geboekt(), v2 = schuif(w.vlucht, DAG, { id: 'v2' }), was = ritten(w).map(o => o.vertrek); w.vooruit(600000);
  ['onderweg', 'rijdt', 'incident', 'vervangend-voertuig'].forEach((s, i) => { ritten(w)[i].status = s; });
  const g = w.ctx.heelGevolg(S.key, w.order, v2), t = taxis(g);
  assert.deepEqual(t.map(x => x.uitkomst), ['zelf', 'zelf', 'zelf', 'gaat-mee']); assert.deepEqual([t[0].kosten, g.bijkomend], [750, 0]);
  [/al onderweg naar u\. Past deze rit niet meer, annuleer hem dan zelf/, /al begonnen/, /kan deze rit nu niet verzetten/, /vraagt de rit opnieuw aan/].forEach((re, i) => assert.match(t[i].uitleg, re));
  const uit = await w.ctx.heelVolg(S, w.order, v2); assert.deepEqual([uit.verzet, uit.mislukt], [1, t.slice(0, 3).map(x => 'Taxi: ' + x.uitleg)]);
  assert.deepEqual(ritten(w).slice(0, 3).map(o => [o.status, o.vertrek]), [['onderweg', was[0]], ['rijdt', was[1]], ['incident', was[2]]]);
});
test('geen rit in het verleden, geen rit naar een ander veld, en geen gok zonder aankomsttijd', async () => {
  const zelf = async (v, re, kant) => { const w = await geboekt(), voor = ritten(w).map(o => o.vertrek), t = taxis(w.ctx.heelGevolg(S.key, w.order, v(w.vlucht))).slice(...kant);
    for (const x of t) { assert.equal(x.uitkomst, 'zelf'); assert.match(x.uitleg, re); assert.match(x.uitleg, /staat nog op de oude tijd\. Annuleer hem/); }
    await w.ctx.heelVolg(S, w.order, v(w.vlucht)); assert.deepEqual(ritten(w).slice(0, 4).slice(...kant).map(o => [o.status, o.vertrek]), voor.slice(...kant).map(x => ['aangevraagd', x]), 'RTG vraagt niets aan en laat staan wat er stond'); };
  await zelf(v => schuif(v, -5 * DAG + 2 * 3600000, { id: 'v2' }), /haalt u de vlucht niet meer op tijd\. Regel ander vervoer/, [0, 2]);
  await zelf(v => schuif(v, DAG, { id: 'v2', aankomstAt: null }), /kennen we de aankomsttijd niet/, [2, 4]);
  await zelf(v => schuif(v, DAG, { id: 'v2', aankomst: { lat: 41.9, lng: 1, label: 'Braga' } }), /U landt nu op Braga en niet op Porto/, [2, 4]);
  const w = await geboekt(), g = w.ctx.heelGevolg(S.key, w.order, schuif(w.vlucht, DAG, { id: 'v2', aankomst: { lat: 41.001, lng: 1.001, label: 'Porto Airport' } }));
  assert.deepEqual(taxis(g).map(x => x.uitkomst), Array(4).fill('gaat-mee'), 'hetzelfde veld onder een andere naam is hetzelfde veld');
});
test('lopen en zelf inchecken gaan vanzelf mee, zonder melding die blijft staan', async () => {
  const w = wereld({ voet: true }), plan = w.ctx.heelPlan(S, BODY), r = await w.ctx.heelBoek(S, Object.assign({}, BODY, { voor: 'voet', na: 'voet', totaal: 50000 })); assert.equal(r.ok, true, r.error); assert.equal(plan.voor.opties[0].onderweg, 1500);
  const order = [...w.orders.keys()][0], voor = await delen(w), later = schuif(w.vlucht, 45 * 60000); w.ctx.nieuweVlucht = later;
  const na = await delen(w); assert.deepEqual(na.filter(d => d.kant).map(d => [d.past, d.bijwerken, Date.parse(d.vertrekAt)]), voor.filter(d => d.kant).map(d => [true, false, Date.parse(d.vertrekAt) + 45 * 60000]));
  assert.equal((await w.ctx.heelMijn(S)).reizen[0].pastNiet, false, 'er is niets om op akkoord te wachten');
  const g = w.ctx.heelGevolg(S.key, order, schuif(w.vlucht, DAG, { id: 'v2' })); assert.deepEqual(g.regels.map(x => [x.uitkomst, x.uitleg]), Array(2).fill(['zelf', 'Hier checkt u zelf in; reis op de nieuwe tijd.']));
  assert.equal(w.ctx.heelGevolg(S.key, order, null).regels.length, 0, 'vervalt de reis, dan is er ook geen nieuwe tijd'); assert.deepEqual(w.berichten, ['Uw hele reis naar Porto staat in RTG.'], 'zonder rit wacht er niets op een chauffeur');
  const eerst = w.tel.bewaar; assert.deepEqual(await w.ctx.heelVolg(S, order, schuif(w.vlucht, DAG, { id: 'v2' })), { verzet: 0, mislukt: [] }); assert.ok(w.tel.bewaar > eerst, 'ook zonder een enkele rit wordt de nieuwe tijd bewaard');
  assert.deepEqual(w.db.data.mobHeleReizen[0].onderdelen.filter(d => d.kant).map(d => Date.parse(d.vertrekAt)), voor.filter(d => d.kant).map(d => Date.parse(d.vertrekAt) + DAG));
});
test('het lid ziet de stand en de prijs van nu: afgezegd, voorbij, afgerekend, pech en geld terug', async () => {
  const w = await geboekt(), [a, b, c, d] = ritten(w), k = [...w.kaarten.values()]; assert.deepEqual(w.berichten, ['Uw hele reis naar Porto staat in RTG. Uw ritten wachten nog op een chauffeur.']);
  Object.assign(a, { status: 'geannuleerd', annuleerKosten: 750 }); b.status = 'no-show'; c.status = 'afgerekend'; d.status = 'vervangend-voertuig';
  k[0].terugbetaald = { centen: 300, volledig: true }; k[1].terugbetaald = { centen: 100 }; w.ctx.nieuweVlucht = schuif(w.vlucht, DAG);
  const alle = await delen(w), t = alle.filter(x => x.soort === 'taxi'), kaart = alle.filter(x => x.soort === 'kaartje');
  assert.deepEqual(t.map(x => [x.stand, x.signaal, x.prijs, x.betaald, x.past, x.bijwerken]), [['geannuleerd', 'let-op', 750, 0, true, false], ['de chauffeur trof niemand aan', 'let-op', 1500, 0, true, false],
    ['gereden', 'vast', 1500, 1500, true, false], ['er wordt een andere wagen gezocht', 'wacht', 1500, 0, false, true]], 'alleen de rit die RTG nog kan verzetten vraagt om een akkoord');
  assert.deepEqual(kaart.slice(0, 3).map(x => [x.stand, x.signaal, x.prijs, x.betaald]), [['kaartje terugbetaald', 'let-op', 0, 0], ['kaartje geldig', 'vast', 200, 200], ['kaartje geldig', 'vast', 300, 300]]);
});
test('elke reis staat er, hoeveel het er ook zijn, en een gast ziet er geen', async () => {
  const w = wereld(); for (let i = 0; i < 12; i++) assert.equal((await boek(w, { idem: 'reis' + i })).ok, true);
  const r = (await w.ctx.heelMijn(S)).reizen; assert.deepEqual([r.length, r.every(x => x.onderdelen.length === 25)], [12, true]); assert.equal((await w.ctx.heelMijn({ key: 'ander' })).reizen.length, 0);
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
    const wil = Object.assign({}, wens, { voor: bus.id, na: plan.na.opties[0].id, totaal, kenmerk: plan.vlucht.kenmerk, idem: 'heel-1' });
    const dicht = await post('/api/mob/heelreis/boek', wil, lid);
    assert.ok(dicht.status >= 400, 'zonder paspoort en nummer geen reis: ' + dicht.status);
    assert.equal(dicht.status, 428);
    await goed('/api/onboarding/paspoort', { nummer: 'NX1234567', vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1990-05-05' }, lid);
    assert.equal((await post('/api/mob/heelreis/plan', wens)).status, 401);
    const ok = await goed('/api/mob/heelreis/boek', Object.assign({}, wil, { idem: 'heel-2' }), lid);
    assert.equal((await goed('/api/mob/heelreis/boek', Object.assign({}, wil, { idem: 'heel-2' }), lid)).id, ok.id);
    const reis = (await goed('/api/mob/heelreis/mijn', {}, lid)).reizen[0];
    assert.deepEqual(reis.onderdelen.map(d => d.soort).filter(x => x !== 'zelf'), ['vlucht', 'taxi', 'kaartje', 'kaartje']);
    // loslaten en bijwerken: niet zonder sessie, niet voor een gast, niet op de reis van een ander; en een geboekte reis blijft heel
    const mail2 = 'ha' + u + '@x.nl', tel2 = '06' + String(Number(u) + 1).padStart(8, '0').slice(-8);
    const ander = (await post('/api/auth/register', { name: 'Ander', email: mail2, phone: tel2, password: 'geheim123', geboortedatum: '1991-06-06', geslacht: 'm', pasApp: 'rtg' })).body.token;
    const beide = async (token, status, tekst, wie) => { for (const pad of ['loslaten', 'bijwerken']) {
      const r = await post('/api/mob/heelreis/' + pad, { id: ok.id }, token); assert.equal(r.status, status, pad + ' ' + wie); assert.match(r.body.error, tekst, pad + ' ' + wie); } };
    await beide(null, 401, /Niet ingelogd/, 'zonder sessie'); await beide(ander, 403, /voor leden/, 'als gast');
    maakBetaaldRtgTestaccount(TMP, mail2); await beide(ander, 404, /niet gevonden/, 'op de reis van een ander');
    const los = await post('/api/mob/heelreis/loslaten', { id: ok.id }, lid); assert.equal(los.status, 409, 'een geboekte reis'); assert.match(los.body.error, /valt niets los te laten/);
    assert.deepEqual((await goed('/api/mob/heelreis/bijwerken', { id: ok.id }, lid)).gevolgen, { regels: [], bijkomend: 0 }, 'de vlucht staat waar hij stond: er valt niets bij te werken');
    assert.equal((await post('/api/mob/heelreis/bijwerken', { id: ok.id, akkoord: 1 }, lid)).status, 409); assert.equal((await goed('/api/mob/heelreis/bijwerken', { id: ok.id, akkoord: 0 }, lid)).verzet, 0);
    const gast = (await goed('/api/login', { tier: 'guest', pasApp: 'rtg' })).token; await beide(gast, 403, /voor leden/, 'als gast zonder account');
    const ritten = async () => (await goed('/api/mob/mijn', {}, lid)).ritten.filter(r => r.status !== 'geannuleerd').map(r => r.vertrekWens);
    const taxi = async () => { const d = (await goed('/api/mob/heelreis/mijn', {}, lid)).reizen[0].onderdelen.find(x => x.soort === 'taxi'); return [d.past, d.vertrekAt]; };
    assert.deepEqual((await goed('/api/mob/heelreis/mijn', {}, lid)).reizen[0], reis, 'na al die weigeringen staat de reis er nog precies zo');
    assert.deepEqual(await ritten(), [(await taxi())[1]], 'en de rit ook');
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
    const na = await goed('/api/member/vluchten/order/wijzig', Object.assign({ versie: v.versie, verschil: v.verschil, bijkomend: v.gevolgen.bijkomend, kenmerk: v.kenmerk, vervang: [kamer.vervang], idem: 'w1' }, wissel), lid);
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
    // de airline schuift de vlucht drie kwartier op: eerst zien wat er meegaat, en pas na het akkoord schuift de rit
    const [, was] = await taxi(), straks = new Date(Date.parse(was) + 45 * 60000).toISOString();
    assert.deepEqual([await taxi(), await ritten()], [[true, was], [was]], 'na het verplaatsen past de rit bij de vlucht');
    await goed('/api/lucht/vlucht/vertraag', { id: vluchten[1].id, minuten: 45, reden: 'late aankomst van het toestel' }, ops);
    assert.deepEqual(await taxi(), [false, was], 'de vlucht schoof, de rit nog niet');
    const g = (await goed('/api/mob/heelreis/bijwerken', { id: ok.id }, lid)).gevolgen;
    assert.deepEqual(g.regels.map(x => [x.soort, x.uitkomst, x.naarAt || null]), [['rit', 'gaat-mee', straks], ['vervoerbewijs', 'zelf', null], ['vervoerbewijs', 'zelf', null]]);
    assert.deepEqual([await taxi(), await ritten()], [[false, was], [was]], 'kijken verzet niets');
    const anders = await post('/api/mob/heelreis/bijwerken', { id: ok.id, akkoord: g.bijkomend + 1 }, lid);
    assert.equal(anders.status, 409, 'andere kosten dan het lid zag'); assert.match(anders.body.error, /niets gewijzigd/); assert.deepEqual(await ritten(), [was]);
    assert.deepEqual(await goed('/api/mob/heelreis/bijwerken', { id: ok.id, akkoord: g.bijkomend }, lid), { ok: true, verzet: 1, mislukt: [] });
    assert.deepEqual([await taxi(), await ritten()], [[true, straks], [straks]], 'een nieuwe rit op de nieuwe tijd, de oude is los');
    assert.equal((await goed('/api/mob/heelreis/bijwerken', { id: ok.id, akkoord: 0 }, lid)).verzet, 0, 'nog een keer doet niets dubbel'); assert.deepEqual(await ritten(), [straks]);
    } finally { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

test('over HTTP: landen op Charles de Gaulle, verder vanaf Orly, en de rit ertussen in dezelfde boeking', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-heelwissel-')), srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (...a) => { const r = await post(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
  const inlog = async code => { const m = (await goed('/api/supplier/roster', { code })).staff.find(x => x.role === 'manager'); return (await goed('/api/supplier/login', { code, staffId: m.id, pin: '1234' })).token; };
  try {
    const ops = await inlog('LUCHT'), hotel = await inlog('HOSHI'), u = Date.now().toString().slice(-8), mail = 'hw' + u + '@x.nl';
    const lid = (await goed('/api/auth/register', { name: 'Reiziger', email: mail, phone: '06' + u, password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', pasApp: 'rtg' })).token; maakBetaaldRtgTestaccount(TMP, mail);
    const E = { stoelen: 10, airline: 'Een' }, a = (await goed('/api/lucht/vlucht/maak', { nummer: 'HW1', bestemming: 'Parijs', datum: dag(6), tijd: '08:00' }, ops)).vlucht.id;
    const verkoop = Object.assign({ id: a, prijs: 9000, aankomst: { label: 'Charles de Gaulle', lat: 49.009, lng: 2.548, minuten: 90 } }, E);
    const been = Object.assign({ nummer: 'HW2', bestemming: 'Lissabon', datum: dag(6), tijd: '16:00', prijs: 11000, vertrek: { label: 'Orly', plaats: 'Parijs', lat: 48.726, lng: 2.359 }, aankomst: { label: 'Portela', lat: 38.774, lng: -9.134, minuten: 150 } }, E);
    /* een andere zaak dan de luchthaven verkoopt hier niets, en ziet geen orders */
    for (const [pad, b] of [['verkoop/zet', verkoop], ['elders/maak', been], ['orders', {}]]) { const r = await post('/api/lucht/' + pad, b, hotel); assert.equal(r.status, 403, pad); assert.match(r.body.error, /luchthavenpersoneel/); }
    await goed('/api/lucht/verkoop/zet', verkoop, ops); const b = (await goed('/api/lucht/elders/maak', been, ops)).vluchtId, id = a + '+' + b;
    /* zonder paspoort: zoeken mag, vastleggen niet */
    const gevonden = (await goed('/api/member/vluchten/zoek', { naar: 'Lissabon', datum: dag(6) }, lid)).heen.routes[0]; assert.equal(gevonden.id, id);
    const koop = { id, aantal: 1, prijs: 20000, kenmerk: gevonden.kenmerk, idem: 'p1' }, dicht = await post('/api/member/vluchten/order/maak', koop, lid); assert.equal(dicht.status, 428, JSON.stringify(dicht.body).slice(0, 200)); assert.deepEqual((await goed('/api/member/vluchten/orders', {}, lid)).orders, []);
    await goed('/api/onboarding/paspoort', { nummer: 'NX1234567', vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1990-05-05' }, lid);
    const plan = await goed('/api/mob/heelreis/plan', { vluchtId: id, aantal: 2 }, lid), rit = plan.over[0];
    assert.deepEqual([rit.id, rit.plaats, rit.van, rit.naar], ['over-0', 'Parijs', 'Charles de Gaulle', 'Orly']); assert.ok(rit.opties.length); assert.doesNotMatch(JSON.stringify(plan), /"punten"|"lat"/);
    const o = rit.opties[0], land = plan.vlucht.wissels[0].landt; assert.equal(Date.parse(o.vertrekAt) - Date.parse(land), 45 * 60000); assert.ok(Date.parse(o.aankomstAt) + 3600000 <= Date.parse(plan.vlucht.wissels[0].vertrekt), 'een uur voor het volgende vertrek er');
    const wil = { vluchtId: id, aantal: 2, 'over-0': o.id, totaal: 40000 + o.prijs, kenmerk: plan.vlucht.kenmerk, idem: 'wissel' };
    assert.equal((await post('/api/mob/heelreis/boek', Object.assign({}, wil, { totaal: 40000 }), lid)).status, 409, 'zonder de rit klopt het totaal niet'); await goed('/api/mob/heelreis/boek', wil, lid);
    const reis = async () => (await goed('/api/member/reisoverzicht', {}, lid)).reizen; const r = (await reis())[0];
    assert.equal((await reis()).length, 1, 'een nummer'); assert.deepEqual(r.diensten.map(d => d.soort), ['vlucht', 'taxi'], 'geen losse regel dat het vervoer nog geregeld moet worden'); assert.equal(r.bedrag, wil.totaal);
    /* de eerste vlucht schuift een half uur: de overstap kan nog, en de rit gaat na het akkoord mee */
    await goed('/api/lucht/vlucht/vertraag', { id: a, minuten: 30, reden: 'mist' }, ops);
    const heel = (await goed('/api/mob/heelreis/mijn', {}, lid)).reizen[0]; assert.equal(heel.pastNiet, true); assert.equal(heel.onderdelen.find(d => d.soort === 'taxi').vertrekAt, o.vertrekAt, 'nog niets verzet');
    const g = (await goed('/api/mob/heelreis/bijwerken', { id: heel.id }, lid)).gevolgen; assert.deepEqual(g.regels.map(x => [x.soort, x.uitkomst, Date.parse(x.naarAt) - Date.parse(o.vertrekAt)]), [['rit', 'gaat-mee', 30 * 60000]]);
    assert.equal((await goed('/api/mob/heelreis/bijwerken', { id: heel.id, akkoord: g.bijkomend }, lid)).verzet, 1); assert.equal((await goed('/api/mob/heelreis/mijn', {}, lid)).reizen[0].pastNiet, false);
  } finally { await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

const later = (t, min = 1440) => new Date(Date.parse(t) + min * 60000).toISOString();
const schoof = (w, min) => Object.assign({}, w.vlucht, { vertrekAt: later(w.vlucht.vertrekAt, min), aankomstAt: later(w.vlucht.aankomstAt, min) });

test('het plan: wat RTG niet mag verkopen telt niet mee, en wat niet kan of niet gekozen is wordt niet geboekt', async () => {
  const w = wereld(), { heelPlan } = require('../server/kern/mobiliteit/heelreis-plan')(Object.assign({}, w.ctx, { magVerkopen: () => ({ mag: false, reden: 'geen overeenkomst' }) }));
  const o = heelPlan(S, BODY).voor.opties[0]; assert.deepEqual([o.prijs, o.onderweg, o.etappes[1].vooraf, o.etappes[1].reden], [3000, 3000, false, 'geen overeenkomst'], 'die kaartjes koopt het lid zelf, onderweg');
  const minder = await boek(w, { voor: 'weg', totaal: TOTAAL - 6000 }); assert.match(minder.error || '', /vervoer is er niet meer/); assert.deepEqual(w.open(), LEEG, 'gekozen vervoer valt niet stil weg');
  const reisVlucht = w.ctx.lucht().reisVlucht; w.ctx.lucht().reisVlucht = () => ({ status: 409, error: 'Geen plaats meer.' }); assert.equal(w.ctx.heelPlan(S, BODY).error, 'Geen plaats meer.'); w.ctx.lucht().reisVlucht = reisVlucht;
  const p = (label, x) => ({ lat: 45 + x, lng: 2, label }); w.vlucht.wissels = [{ plaats: 'Parijs', landt: later(w.vlucht.vertrekAt, 90), vertrekt: later(w.vlucht.vertrekAt, 400), van: p('CDG', 0), naar: p('Orly', 1) }];
  const zelf = { vluchtId: 'v1', aantal: 5, 'over-0': 'zelf', idem: 'z' }; assert.match((await w.ctx.heelBoek(S, Object.assign({ totaal: 50000 }, zelf))).error, /Kies vervoer erbij/, 'alleen een vlucht is geen hele reis');
  assert.equal((await boek(w, { 'over-0': 'zelf' })).ok, true, 'wie dit stuk zelf regelt, boekt de rest'); assert.equal(w.open().ritten, 4);
  w.vlucht.aankomst = null; assert.match(w.ctx.heelPlan(S, BODY).error, /aankomsttijd en -plek niet/); w.vooruit(5 * 86400000 - 3600000); assert.match(w.ctx.heelPlan(S, BODY).error, /niet meer op tijd/, 'een uur voor vertrek');
});

test('wat loslaten kost, en een rit die al rijdt blijft van de chauffeur', async () => {
  const w = wereld(); await boek(w); const order = [...w.orders.keys()][0], een = w.db.data.mobOpdrachten[0], v = schoof(w, 1440); een.status = 'geaccepteerd';
  w.vooruit(240000); assert.equal(w.ctx.heelGevolg(S.key, order, v).bijkomend, 0, 'binnen vijf minuten kost het niets'); w.vooruit(120000);
  const g = w.ctx.heelGevolg(S.key, order, v); assert.deepEqual([g.bijkomend, g.regels.filter(x => x.soort === 'rit').map(x => x.kosten)], [750, [750, 0, 0, 0]], 'het bedrag staat bij de rit waar het bij hoort');
  een.status = 'onderweg'; const h = w.ctx.heelGevolg(S.key, order, v); assert.equal(h.bijkomend, 0); assert.match(h.regels[0].uitleg, /al onderweg naar u/); assert.equal(h.regels[0].uitkomst, 'zelf');
  const uit = await w.ctx.heelVolg(S, order, v); assert.deepEqual([uit.verzet, uit.mislukt], [3, ['Taxi: De chauffeur is al onderweg naar u. Past deze rit niet meer, annuleer hem dan zelf.']]); assert.equal(een.status, 'onderweg');
});

test('een rit die niet te verzetten is laat de oude staan, en een oude die blijft hangen wordt gemeld', async () => {
  const w = wereld({ taxileg: { nr: 5 } }); await boek(w); const order = [...w.orders.keys()][0], een = w.db.data.mobOpdrachten[0];
  const uit = await w.ctx.heelVolg(S, order, schoof(w, 1440)); assert.deepEqual([uit.verzet, uit.mislukt, een.status, w.open().ritten], [3, ['Taxi: nee'], 'aangevraagd', 4], 'het lid staat nooit zonder rit');
  const h = wereld({ taxilos: { nr: 1 } }); await boek(h); const r = await h.ctx.heelVolg(S, [...h.orders.keys()][0], schoof(h, 1440)); assert.deepEqual([r.verzet, r.mislukt], [3, ['De oude rit staat nog open: ' + h.db.data.mobOpdrachten[0].ref]]);
});

test('een overstap die twee keer schuift en dan vervalt: de rit klopt steeds, en verdwijnt daarna uit beeld', async () => {
  const w = wereld(), T = m => later(w.vlucht.vertrekAt, m), p = (label, x) => ({ lat: 45 + x, lng: 2, label }), over = land => [{ plaats: 'Parijs', landt: T(land), vertrekt: T(land + 400), van: p('CDG', 0), naar: p('Orly', 1) }];
  w.vlucht.wissels = over(90); const plan = w.ctx.heelPlan(S, { vluchtId: 'v1', aantal: 1 }); assert.equal((await w.ctx.heelBoek(S, { vluchtId: 'v1', aantal: 1, 'over-0': 'mix', totaal: 10000 + plan.over[0].opties[0].prijs, kenmerk: 'zoals nu', idem: 'o' })).ok, true);
  const order = [...w.orders.keys()][0], bij = land => Object.assign({}, w.vlucht, { wissels: over(land) }), rit = () => w.db.data.mobOpdrachten.filter(x => x.status === 'aangevraagd').map(x => x.vertrek);
  for (const land of [150, 210]) { await w.ctx.heelVolg(S, order, bij(land)); assert.deepEqual(rit(), [T(land + 45)], 'drie kwartier na de landing'); }
  const weg = Object.assign({}, w.vlucht, { wissels: [] }), g = w.ctx.heelGevolg(S.key, order, weg).regels; assert.match(g.find(x => x.soort === 'vervoerbewijs').uitleg, /Dit kaartje heeft u niet meer nodig/); assert.equal(g.filter(x => x.soort === 'rit').length, 1);
  await w.ctx.heelVolg(S, order, weg); assert.deepEqual([rit(), w.ctx.heelGevolg(S.key, order, weg).regels.filter(x => x.soort === 'rit')], [[], []], 'los is los'); w.ctx.nieuweVlucht = weg;
  assert.ok(!(await w.ctx.heelMijn(S)).reizen[0].onderdelen.some(d => d.soort === 'taxi'), 'een vervallen rit staat er niet meer');
  /* terug naar een vlucht met die overstap: de rit is weg, maar de kaartjes heeft het lid nog. Dat staat er dan bij. */
  const vb = { heen: { delen: [{ id: 'v1' }, { id: 'v2', vertrek: { datum: T(610).slice(0, 10) }, overstap: { plaats: 'Parijs', nacht: false, wissel: { van: 'CDG', naar: 'Orly' } } }] } }, regel = async () => { const h = (await w.ctx.heelMijn(S)).reizen[0]; return [h.kaartjesNog.length, ...overstapRijen(vb, h, []).map(x => x.stand)]; };
  assert.deepEqual(await regel(), [0, 'niet via RTG geregeld'], 'zonder die overstap zijn het gewoon kaartjes van vroeger'); w.ctx.nieuweVlucht = bij(210); await w.ctx.heelVolg(S, order, bij(210)); assert.deepEqual(await regel(), [2, 'hoort niet meer bij uw reis'], 'twee lijnen, twee kaartjes'); assert.deepEqual(rit(), [], 'RTG vraagt niet uit zichzelf een nieuwe rit aan');
  for (const k of w.kaarten.values()) k.terugbetaald = { volledig: true, centen: k.prijs }; assert.deepEqual(await regel(), [0, 'niet via RTG geregeld'], 'geld terug: dan heeft hij ze niet meer');
});

test('mijn reizen: alleen de eigen, een geannuleerde rit heet geannuleerd, en na annuleren is de reis weg', async () => {
  const w = wereld(); await boek(w); const order = [...w.orders.keys()][0], reis = w.db.data.mobHeleReizen[0]; assert.deepEqual((await w.ctx.heelMijn({ key: 'ander' })).reizen, [], 'de reis van een ander');
  w.db.data.mobOpdrachten[0].status = 'geannuleerd'; const d = (await w.ctx.heelMijn(S)).reizen[0].onderdelen.find(x => x.soort === 'taxi'); assert.deepEqual([d.stand, d.vast], ['geannuleerd', false]);
  w.ctx.nieuweVlucht = Object.assign({}, w.vlucht, { aankomstAt: null }); assert.equal((await w.ctx.heelMijn(S)).reizen[0].pastNiet, false, 'zonder bekende landing weten we niet of de rit past'); delete w.ctx.nieuweVlucht;
  w.orders.get(order).status = 'vlucht-vervallen'; assert.match((await w.ctx.heelBijwerken(S, { id: reis.id })).error || '', /Kies eerst bij uw order een andere vlucht/); w.orders.get(order).status = 'actief';
  w.db.data.mobHeleReizen[0].status = 'herstel'; assert.deepEqual(w.ctx.heelGevolg(S.key, order, schoof(w, 1440)).regels, [], 'een half geboekte reis schuift niet mee'); w.db.data.mobHeleReizen[0].status = 'geboekt';
  await w.ctx.heelVolg(S, order, null); assert.deepEqual((await w.ctx.heelMijn(S)).reizen, []);
});

test('Reisrefundbron: bevestigde terugboeking blijft aan kaartje en oorspronkelijke ontvangst gebonden na herladen', async () => {
  for (const boekingAt of [undefined, Date.parse('2026-12-27T09:00:00.000Z'), 0]) {
    const w = wereld({ boekingAt }); await boek(w);
    const r = w.db.data.mobHeleReizen[0], d = r.onderdelen.find(x => x.soort === 'kaartje'), k = w.kaarten.get(d.ref);
    assert.equal((await w.ctx.heelStap.laatLos(S, r, d)).ok, true);
    const bewijs = [...w.terugboekingen.values()][0];
    assert.deepEqual(bewijs, { id: 'pay-1', at: boekingAt ?? w.ctx.nu(), van: 'partner:' + k.vervoerder,
      naar: 'lid:' + k.codenaam, centen: k.prijs, soort: 'ovteruggave', ref: 'heelreis/' + k.id });
    assert.deepEqual(w.kaarten.get(k.id).terugbetaald, { at: bewijs.at, centen: bewijs.centen, laatste: bewijs.centen,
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
    /* alleen het bedrag dat terug moet ligt al vast; betaald heet het nog niet */
    const voor = Object.assign(structuredClone(k), { heelTerug: k.prijs });
    const uit = await w.ctx.heelStap.laatLos(S, r, d);
    assert.equal(uit.status, 503); assert.ok(uit.error); assert.deepEqual(w.kaarten.get(k.id), voor);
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
  assert.equal((await q.ctx.heelLoslaten(S, uit.id)).herhaald, true); assert.deepEqual(q.open(), LEEG);
});

test('Reisrefundbron: veranderde kaartgrond krijgt geen bevestiging en oude volledige teruggave geen achterafbewijs', async () => {
  const breuk = {}, w = wereld(breuk); await boek(w);
  const r = w.db.data.mobHeleReizen[0], d = r.onderdelen.find(x => x.soort === 'kaartje'), k = w.kaarten.get(d.ref);
  const prijs = k.prijs;
  breuk.ontvangst = uit => { w.kaarten.get(d.ref).prijs++; return uit; };
  assert.equal((await w.ctx.heelStap.laatLos(S, r, d)).status, 503);
  assert.equal(w.kaarten.get(k.id).terugbetaald, undefined);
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

test('Reisherstelbron: ontbrekend geboekt kaartje blijft open tot dezelfde bron terug is', async () => {
  const soort = 'kaartje', w = wereld({ kaartjeleg: { nr: 3 }, kaartjelos: { nr: 1 } });
  const eerste = await boek(w);
  assert.equal(eerste.status, 503);
  const r = w.db.data.mobHeleReizen[0], d = r.onderdelen.find(x => x.soort === soort && x.stand === 'vast');
  assert.ok(d?.ref);
  const bron = structuredClone(w.kaarten.get(d.ref));
  w.kaarten.delete(d.ref);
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
  q.kaarten.set(d.ref, bron);
  assert.equal((await q.ctx.heelLoslaten(S, r.id)).ok, true);
  assert.equal(q.db.data.mobHeleReizen[0].status, 'mislukt');
  assert.equal(q.db.data.mobHeleReizen[0].onderdelen.find(x => x.id === d.id).stand, 'los');
  assert.deepEqual(q.open(), LEEG);
  assert.equal(q.terugboekingen.size, 2, 'de twee gekochte kaartjes worden ieder eenmaal terugbetaald');
  const klaar = structuredClone([...q.terugboekingen.values()]);
  assert.equal((await q.ctx.heelLoslaten(S, r.id)).herhaald, true);
  assert.deepEqual([...q.terugboekingen.values()], klaar);
  assert.deepEqual(q.open(), LEEG);
});

/* Een rit is anders dan een kaartje. Op PostgreSQL ligt hij pas vast samen met `geboekt`;
   ging de boeking niet door, dan was het antwoord een fout en is de rit nooit bewaard.
   Er is ook niets voor betaald. Zou hij als ontbrekende bron blijven openstaan, dan kan
   het lid deze reis nooit meer afronden. */
test('Reisherstelbron: een rit die nooit vastlag houdt het afronden niet tegen, en komt er ook niet door', async () => {
  const w = wereld({ pg: true, kaartjeleg: { nr: 3 }, taxilos: { nr: 1 } }), eerste = await boek(w); assert.equal(eerste.status, 503);
  w.herstart(); w.heel(); const r = w.db.data.mobHeleReizen[0], d = r.onderdelen.find(x => x.soort === 'taxi' && x.stand === 'vast');
  assert.ok(d?.ref); assert.deepEqual([w.db.data.mobOpdrachten, w.ctx.opdrachtMet(d.ref)], [[], null], 'met het foute antwoord is geen enkele rit bewaard');
  const voor = structuredClone(w.db.data);
  assert.equal((await w.ctx.heelLoslaten({ key: 'ander' }, r.id)).status, 404);
  assert.deepEqual(w.db.data, voor, 'een andere reiziger krijgt geen hersteltoegang');
  const q = w.herladen(); assert.equal((await q.ctx.heelMijn(S)).reizen[0].status, 'herstel');
  assert.deepEqual(await q.ctx.heelLoslaten(S, r.id), { ok: true, id: r.id });
  const na = q.db.data.mobHeleReizen[0]; assert.deepEqual([na.status, na.onderdelen.find(x => x.id === d.id).stand], ['mislukt', 'los']);
  assert.deepEqual([q.open(), q.db.data.mobOpdrachten, q.terugboekingen.size], [LEEG, [], 2], 'geen vervangende rit, en elk gekocht kaartje eenmaal terugbetaald');
  assert.equal((await q.ctx.heelLoslaten(S, r.id)).herhaald, true); assert.deepEqual(q.open(), LEEG);
});

/* De domeineigenaar schrijft eerst. Alleen diens antwoord gaat hier verloren. */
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
/* `stappen`: bij welke vraag aan de kaarteigenaar het antwoord verloren gaat. */
function verlies(w, antwoord, stappen) {
  for (const stap of stappen) { const echt = w.ctx.heelStap[stap];
    w.ctx.heelStap[stap] = async (...args) => { const uit = await echt(...args); return args[2].soort === 'kaartje' ? antwoord(uit) : uit; }; }
}
for (const [naam, antwoord] of onzekereReisantwoorden) test('Reisboekingsuitkomst: ' + naam + ' na het vastleggen wordt nagevraagd, en dan is het geld meteen terug', async () => {
  const w = wereld(); verlies(w, antwoord, ['legVast']);
  const uit = await boek(w); assert.equal(uit.status, 409); assert.match(uit.error, /Alles is teruggedraaid/);
  assert.deepEqual([w.db.data.mobHeleReizen[0].status, w.kaarten.size, w.terugboekingen.size, w.open()], ['mislukt', 1, 1, LEEG]); assert.equal([...w.kaarten.values()][0].terugbetaald.volledig, true);
});
for (const [naam, antwoord] of onzekereReisantwoorden) test('Reisboekingsuitkomst: ' + naam + ' laat betaald onderdeel herstelbaar', async () => {
  const w = wereld(); verlies(w, antwoord, ['legVast', 'zoek']);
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
  assert.equal((await q.ctx.heelLoslaten(S, r.id)).herhaald, true);
  assert.equal(q.terugboekingen.size, 1);
});

test('Reisboekingsuitkomst: weigering na een verloren ontvangst bewijst geen afwezigheid', async () => {
  const w = wereld(); verlies(w, () => { throw new Error('antwoord kwijt na betalen'); }, ['legVast']);
  verlies(w, () => ({ status: 409, error: 'verkoop is inmiddels gesloten' }), ['zoek']);
  const uit = await boek(w);
  assert.equal(uit.status, 503);
  assert.equal(w.db.data.mobHeleReizen[0].onderdelen.find(x => x.soort === 'kaartje').stand, 'bezig');
  assert.equal((await w.ctx.heelLoslaten(S, uit.id)).status, 503);
  assert.deepEqual(w.open(), { orders: 0, ritten: 0, saldo: 300 });
  const q = w.herladen();
  assert.equal((await q.ctx.heelLoslaten(S, uit.id)).ok, true);
  assert.equal(q.kaarten.size, 1); assert.equal(q.terugboekingen.size, 1); assert.deepEqual(q.open(), LEEG);
});

test('Reisboekingsuitkomst: "niets gevonden" telt alleen als het er zonder voorbehoud staat', async () => {
  for (const half of [{ niets: 'misschien' }, { niets: 1 }, { ok: true }]) {
    const w = wereld(); verlies(w, () => { throw new Error('antwoord kwijt na betalen'); }, ['legVast']); verlies(w, () => half, ['zoek']);
    const uit = await boek(w); assert.deepEqual([uit.status, w.db.data.mobHeleReizen[0].status, w.open().saldo], [503, 'herstel', 300], JSON.stringify(half));
  }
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
  r.status = 'herstel'; d.stand = 'bezig';
  w.db.data.mobOpdrachten = w.db.data.mobOpdrachten.filter(o => o.ref !== d.ref);
  if (!bekend) delete d.ref;
  const uit = await w.ctx.heelLoslaten(S, r.id);
  const na = w.db.data.mobHeleReizen[0], deel = na.onderdelen.find(x => x.id === d.id);
  assert.equal(uit.ok, true); assert.equal(na.status, 'mislukt'); assert.equal(deel.stand, 'los');
  assert.equal(w.db.data.mobOpdrachten.length, 3, 'opzoeken maakt geen vervangende taxi');
  assert.equal(w.terugboekingen.size, 20); assert.deepEqual(w.open(), LEEG);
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
  assert.deepEqual(await post('/api/mob/heelreis/loslaten', S, { id: mis.id }), { status: 200, body: { ok: true, id: mis.id, herhaald: true } });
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
