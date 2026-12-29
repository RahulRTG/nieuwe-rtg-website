/* HET WERK LIGT AL VAST, EN DAN GAAT HET ANTWOORD MIS. Op een echte PostgreSQL, over HTTP.

   Een boeking, een betaling of een vertraging legt de server meteen vast. De rest gaat
   pas met het antwoord de opslag in. Mislukt dat antwoord, dan leest iemand "mislukt"
   terwijl er al van alles is gebeurd. Wat hier bewezen wordt:
   1. HET SCHERM VRAAGT HET ZELF NOG EENS (de echte public/apps/vluchten-net.js), en daarna
      is alles precies een keer gebeurd. Elk pad dat daar wordt herhaald, komt hier langs.
   2. VALT DE SERVER OM, dan maakt de volgende tik af wat er nog lag. VALT ALLEEN DE
      VERBINDING WEG, dan maakt de server het zelf af.
   3. EEN BERICHT BIJ IETS DAT AL VASTLIGT, KOMT AAN: ook als de bak van het lid vol is en
      hij hem net leest, en ook als wie het veroorzaakte zelf een weigering krijgt.
   Draai los: DATABASE_URL=postgres://... node --test test/reis-antwoord.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const reisPg = require('./lib/reis-pg'), { dag, ANTWOORD } = reisPg, { wachtOpWaarde } = require('./helper');
const bron = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!bron, 'een mislukt antwoord op PostgreSQL vereist een echte database');

const SCHERM = fs.readFileSync(path.join(__dirname, '../public/apps/vluchten-net.js'), 'utf8');
const HERHAALT = ['MET_SLEUTEL', 'KIJKT_ZELF'].flatMap(naam => [...SCHERM.match(new RegExp('const ' + naam + ' = \\[([^\\]]*)\\]'))[1].matchAll(/'([^']+)'/g)].map(m => m[1]));
const VAN = { lat: 38.915, lng: 1.456, label: 'Talamanca' }, NAAR = { lat: 41.15, lng: -8.61, label: 'Hotel in Porto' }, PORTO = { label: 'Luchthaven Porto', lat: 41.24, lng: -8.68, minuten: 125 };
const som = lijst => lijst.reduce((a, b) => a + b, 0);

test('ligt de wijziging vast en mislukt het antwoord, dan telt alles een keer en komt elk bericht aan', { skip, timeout: 300000 }, async t => {
  const w = await reisPg(bron), { post, goed, zaak, bak } = w, f = {};
  try {
    await w.start();
    /* Veertig ongelezen berichten: de bak van dit lid is vanaf het begin vol. */
    const vol = Array.from({ length: 40 }, (_, i) => ({ id: 'oud' + i, read: false, at: new Date(Date.now() - (i + 1) * 60000).toISOString(), title: 'Oud bericht ' + i, body: 'x' }));
    const { token, key, codenaam } = await w.lid(k => w.zetBak('notifications', b => { b[k] = vol; }));
    const ops = await zaak('LUCHT'), kantoor = await w.kantoor();
    for (const id of ['partner_contracts', 'public_transport_ticketing']) await goed('/api/office/mob/module/zet', { id, aan: true }, kantoor);
    await goed('/api/office/mob/overeenkomst', { vervoerder: 'TRANSIT', van: '2020-01-01', tot: '2099-12-31', producten: ['enkel'], lijnen: ['L1'], getekendDoor: 'J. Directeur' }, kantoor);
    const vlucht = async (nummer, d, tijd, prijs = 12900, bestemming = 'Porto', aankomst = PORTO) => { const id = (await goed('/api/lucht/vlucht/maak', { nummer, soort: 'vertrek', bestemming, datum: dag(d), tijd }, ops)).vlucht.id; await goed('/api/lucht/verkoop/zet', { id, stoelen: 10, prijs, aankomst }, ops); return id; };
    f.a = await vlucht('RA1', 5, '15:00'); f.b = await vlucht('RA2', 6, '15:00'); f.heen = await vlucht('RA3', 9, '08:00');
    f.terug = (await goed('/api/lucht/vlucht/maak', { nummer: 'RA4', soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(9), tijd: '19:00' }, ops)).vlucht.id;
    await goed('/api/lucht/verkoop/zet', { id: f.terug, stoelen: 10, prijs: 9900, vertrek: Object.assign({ plaats: 'Porto' }, PORTO) }, ops);

    /* De vragen van het scherm, met de echte helper; wat de server elke keer zei staat in `zei`. */
    let zei = []; const gedaan = new Set();
    const doos = { TypeError, fetch: (pad, o) => w.vraag(pad, o).then(r => { zei.push(r.status); return r; }, e => { zei.push('weg'); throw e; }) }; doos.window = doos; vm.runInNewContext(SCHERM, doos);
    const api = doos.RTGVluchtNet({ token, wacht: w.klaar }), scherm = async (pad, lijf) => { zei = []; gedaan.add(pad); return JSON.parse(JSON.stringify(await api(pad, lijf))); };
    /* Het eerste antwoord gaat mis nadat het werk is gedaan; het scherm vraagt het nog eens. */
    const mis = async (pad, lijf) => { const r = await w.breek(ANTWOORD, () => scherm(pad, lijf)); assert.deepEqual([zei, r.ok], [[503, 200], true], pad); return r; };

    const order = async id => (await bak('luchthaven')).orders.find(o => o.id === id), ritten = async () => (await bak('mobOpdrachten') || []).filter(o => o.heelReis && o.status !== 'geannuleerd');
    const geld = async () => { const b = await bak('payBoekingen') || []; return ['ovkaart', 'ovteruggave'].map(soort => som(b.filter(x => x.soort === soort).map(x => x.centen))); };
    const berichten = async titel => (await goed('/api/notifications', {}, token)).notifications.filter(n => n.title === titel).length;
    const akkoord = async (wens, idem) => { const v = (await goed('/api/member/vluchten/order/voorstel', wens, token)).voorstel; return Object.assign({ versie: v.versie, verschil: v.verschil, kenmerk: v.kenmerk, bijkomend: v.gevolgen.bijkomend, vervang: [], idem }, wens); };
    const plan = async (vluchtId, ov, naar = NAAR) => { const p = await goed('/api/mob/heelreis/plan', { vluchtId, aantal: 2, van: VAN, naar }, token), taxi = o => o.etappes.every(e => e.wijze === 'taxi');
      const voor = p.voor.opties.find(o => (ov ? o.id === 'ov-TRANSIT-L1' : taxi(o))), na = p.na.opties.find(taxi); assert.ok(voor && na, 'het vervoer is te boeken');
      return { voor, na, lijf: { vluchtId, aantal: 2, van: VAN, naar, voor: voor.id, na: na.id, totaal: 2 * p.vlucht.prijs + voor.prijs + na.prijs, kenmerk: p.vlucht.kenmerk } }; };

    const reis = async () => (await bak('mobHeleReizen') || []).filter(x => x.status === 'geboekt');
    await t.test('een hele reis: geboekt, verplaatst, bijgewerkt en geannuleerd, elke keer met een mislukt antwoord', async () => {
      const p = await plan(f.a, true), r = await mis('/api/mob/heelreis/boek', Object.assign({ idem: 'reis-1' }, p.lijf)); assert.equal(r.herhaald, true); assert.deepEqual((await reis()).map(x => x.id), [r.id], 'een reis');
      assert.deepEqual([await geld(), (await ritten()).length, (await bak('mobKaartjes')).length], [[p.voor.prijs, 0], 1, 2], 'een keer betaald, een rit en twee kaartjes');
      /* De rit blijft even lang voor de vlucht. In uren is dat niet altijd een dag later: de klok kan er net tussen verzet worden. */
      const aanloop = async () => (await reis())[0].vertrekAt - Date.parse((await ritten())[0].vertrekWens), oid = (await reis())[0].onderdelen.find(d => d.soort === 'vlucht').ref, [rit] = await ritten(), was = await aanloop();

      const na = await mis('/api/member/vluchten/order/wijzig', await akkoord({ id: oid, soort: 'verplaats', vluchtId: f.b }, 'wissel-1')); assert.deepEqual([na.herhaald, na.vervoer], [true, { verzet: 1, mislukt: [] }], 'de rit gaat bij de herhaling mee');
      let o = await order(oid); assert.deepEqual([o.heen, o.versie, o.historie.filter(h => /^Verplaatst naar/.test(h.wat)).length], [f.b, 2, 1]);
      const tweede = await ritten(); assert.equal(tweede.length, 1, 'een rit en niet twee'); assert.deepEqual([await aanloop(), ...[rit, tweede[0]].map(x => x.vertrekWens.slice(0, 10))], [was, dag(5), dag(6)]);

      await goed('/api/lucht/vlucht/vertraag', { id: f.b, minuten: 60, reden: 'mist' }, ops);
      const kijk = await scherm('/api/mob/heelreis/bijwerken', { id: r.id }); assert.deepEqual(zei, [200]);
      assert.deepEqual(await mis('/api/mob/heelreis/bijwerken', { id: r.id, akkoord: kijk.gevolgen.bijkomend }), { ok: true, verzet: 1, mislukt: [] });
      const derde = await ritten(); assert.equal(derde.length, 1); assert.equal(Date.parse(derde[0].vertrekWens) - Date.parse(tweede[0].vertrekWens), 3600000);

      assert.deepEqual((await mis('/api/member/vluchten/order/wijzig', await akkoord({ id: oid, soort: 'annuleer' }, 'weg-1'))).vervoer, { verzet: 1, mislukt: [] }); o = await order(oid);
      assert.deepEqual([o.status, o.versie, o.historie.filter(h => h.wat === 'Order geannuleerd').length, (await ritten()).length, (await reis()).length], ['geannuleerd', 3, 1, 0, 0]);
    });

    await t.test('een reis die bleef hangen: losgelaten met een mislukt antwoord, en het geld komt een keer terug', async () => {
      const eerst = await geld(), p = await plan(f.a, true);
      await w.valOm(`CASE WHEN NEW.key='mobHeleReizen' THEN (NEW.val::jsonb)->0->>'status' = 'geboekt' ELSE false END`, () => post('/api/mob/heelreis/boek', Object.assign({ idem: 'reis-2' }, p.lijf), token)); await w.start();
      assert.deepEqual(await geld(), [eerst[0] + p.voor.prijs, eerst[1]], 'betaald, en de reis is niet rond'); const [open] = (await goed('/api/mob/heelreis/mijn', {}, token)).reizen;
      assert.deepEqual(await mis('/api/mob/heelreis/loslaten', { id: open.id }), { ok: true, id: open.id, herhaald: true });
      assert.deepEqual([await geld(), (await ritten()).length, (await reis()).length], [[eerst[0] + p.voor.prijs, eerst[1] + p.voor.prijs], 0, 0]);
    });

    await t.test('een losse order en een aanvraag, ook als de server opnieuw start tussen twee pogingen', async () => {
      const z = await goed('/api/member/vluchten/zoek', { van: 'RTG Airport', naar: 'Porto', datum: dag(9), terugDatum: dag(9), aantal: 1 }, token), h = z.heen.routes.find(x => x.id === f.heen), tr = z.terug.routes.find(x => x.id === f.terug);
      const koop = { id: h.id, terug: tr.id, aantal: 1, prijs: 22800, kenmerk: h.kenmerk, terugKenmerk: tr.kenmerk, idem: 'order-1' };
      f.order = (await w.houdOp(ANTWOORD, () => scherm('/api/member/vluchten/order/maak', koop), w.val)).order.id; assert.deepEqual(zei, ['weg', 200]);
      const l = await bak('luchthaven'); assert.deepEqual([l.orders.filter(o => o.status === 'actief').map(o => o.id), l.boekingen.filter(b => b.orderId === f.order).length], [[f.order], 2], 'een order, een plaats per vlucht');
      await mis('/api/member/vluchten/charter', { soort: 'helikopter', bestemming: 'Formentera', tijd: '15:00', idem: 'heli-1' }); assert.equal((await bak('luchthaven')).charters.length, 1, 'een aanvraag');
    });
    assert.deepEqual([...gedaan].sort(), [...HERHAALT].sort(), 'alles wat het scherm zelf herhaalt, is hier langsgekomen');

    await t.test('de verbinding valt weg terwijl een hele reis wordt geboekt: de server maakt hem af, en de volgende tik vindt hem', async () => {
      const eerst = await geld(), kaartjes = (await bak('mobKaartjes')).length, p = await plan(f.a, true), lijf = Object.assign({ idem: 'reis-4' }, p.lijf), stop = new AbortController();
      const tik = () => w.vraag('/api/mob/heelreis/boek', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(lijf), signal: stop.signal }).then(r => r.status, () => 'weg');
      /* Halverwege, bij de eerste betaling, haakt het scherm af; daarna pas gaat de server verder. */
      assert.equal(await w.houdOp("NEW.key='payBoekingen'", tik, async () => { stop.abort(); for (let i = 0; i < 5; i++) await w.vraag('/api/ready'); }), 'weg');
      const [r] = await wachtOpWaarde(async () => { const alle = await reis(); return alle.length && alle; }, { ms: 15000, wat: 'de reis die de server alleen afmaakt' }), nog = await goed('/api/mob/heelreis/boek', lijf, token);
      assert.deepEqual([nog.herhaald, nog.id, (await reis()).length, await geld(), (await ritten()).length, (await bak('mobKaartjes')).length], [true, r.id, 1, [eerst[0] + p.voor.prijs, eerst[1]], 1, kaartjes + 2]);
      await goed('/api/member/vluchten/order/wijzig', await akkoord({ id: r.onderdelen.find(d => d.soort === 'vlucht').ref, soort: 'annuleer' }, 'weg-4'), token); assert.equal((await ritten()).length, 0);
    });

    await t.test('een hele reis naar een land met een visum, en het antwoord mislukt: de taak staat er, een keer', async () => {
      const MUMBAI = { label: 'Luchthaven Mumbai', lat: 19.09, lng: 72.87, minuten: 600 }, id = await vlucht('RA5', 60, '10:00', 50000, 'Mumbai, India', MUMBAI), taken = async () => Object.values(await bak('agendas') || {}).flat().filter(x => /^reis:/.test(x.bron || '')).map(x => x.titel);
      assert.deepEqual(await taken(), []); await mis('/api/mob/heelreis/boek', Object.assign({ idem: 'reis-5' }, (await plan(id, false, { lat: 19.1, lng: 72.9, label: 'Hotel in Mumbai' })).lijf)); assert.deepEqual((await taken()).map(x => /visum/i.test(x)), [true], JSON.stringify(await taken()));
      const [r] = await reis(); await goed('/api/member/vluchten/order/wijzig', await akkoord({ id: r.onderdelen.find(d => d.soort === 'vlucht').ref, soort: 'annuleer' }, 'weg-5'), token);
    });

    await t.test('de server valt om terwijl hij het lid over de vertraging bericht: dezelfde tik telt niet dubbel, en het bericht komt', async () => {
      const LAAT = 'U landt te laat voor uw terugreis', tik = async () => post('/api/lucht/vlucht/vertraag', { id: f.heen, minuten: 600, reden: 'mist', idem: 'tik-1' }, await zaak('LUCHT')), staat = async () => (await bak('luchthaven')).vluchten.find(x => x.id === f.heen).vertraging.minuten;
      await w.valOm("NEW.key='notifications'", tik); await w.start(); assert.deepEqual([await staat(), await berichten(LAAT)], [600, 0], 'vertraagd, en het lid weet van niets');
      const nog = await tik(); assert.deepEqual([nog.status, nog.body.herhaald, nog.body.gemeld, await staat(), await berichten(LAAT)], [200, true, true, 600, 1]);
      await tik(); assert.deepEqual([await staat(), await berichten(LAAT)], [600, 1], 'en daarna verandert er niets meer');
    });

    await t.test('de bak van het lid is vol en hij leest hem net: de vlucht gaat niet door, en dat hoort hij', async () => {
      const WEG = 'Uw reis gaat niet door zoals geboekt', baas = await zaak('LUCHT'); assert.equal((await bak('notifications'))[key].length, 40, 'de bak is vol');
      /* Het bericht is weg, en de luchthaven noteert net dat het lid het weet. Dan legt een andere server vast dat hij zijn bak las. */
      const r = await w.houdOp("NEW.key='luchthaven' AND EXISTS (SELECT 1 FROM jsonb_array_elements((NEW.val::jsonb)->'orders') o WHERE o->'gemeld'->>'heen' LIKE '%:weg')",
        () => post('/api/lucht/vlucht/status', { id: f.heen, status: 'geannuleerd' }, baas), () => w.zetBak('notifications', b => { for (const n of b[key]) n.read = true; }));
      assert.deepEqual([r.status, r.body.gemeld, await berichten(WEG)], [200, true, 1], JSON.stringify(r.body).slice(0, 200)); assert.equal((await bak('luchthaven')).vluchten.find(x => x.id === f.heen).status, 'geannuleerd');
    });

    await t.test('geannuleerd, en dan valt de server om: de ritten staan er nog, het lid ziet dat en zegt ze af', async () => {
      const p = await plan(f.a, false), { id } = await goed('/api/mob/heelreis/boek', Object.assign({ idem: 'reis-3' }, p.lijf), token), mijn = async () => (await goed('/api/mob/heelreis/mijn', {}, token)).reizen.find(x => x.id === id), { orderId } = await mijn(); assert.equal((await ritten()).length, 2);
      const ja = await akkoord({ id: orderId, soort: 'annuleer' }, 'weg-2'); await w.valOm("NEW.key='mobOpdrachten'", () => post('/api/member/vluchten/order/wijzig', ja, token));
      await w.start(); assert.deepEqual([(await order(orderId)).status, (await ritten()).length, (await mijn()).status], ['geannuleerd', 2, 'vervoer-open']);
      const kijk = await scherm('/api/mob/heelreis/bijwerken', { id }); assert.equal((await scherm('/api/mob/heelreis/bijwerken', { id, akkoord: kijk.gevolgen.bijkomend })).verzet, 2);
      assert.deepEqual([(await ritten()).length, await mijn()], [0, undefined], 'geen rit meer, en de reis is weg');
    });

    await t.test('de verzekeraar: een weigering bericht het lid ook, en een antwoord dat al vastlag mag hij nog eens sturen', async () => {
      const baas = await zaak('LUCHT'), polis = await zaak('SEGUR'), bord = (await goed('/api/member/vluchten/bord', {}, token)).vluchten.find(x => x.id === f.a).verkoop;
      const { id } = (await goed('/api/member/vluchten/order/maak', { id: f.a, aantal: 1, prijs: bord.prijs, kenmerk: bord.kenmerk, idem: 'order-2' }, token)).order;
      const pol = (await goed('/api/supplier/reispolis/uitnodigen', { codenaam, van: dag(0), tot: dag(30) }, polis)).polis; await goed('/api/member/reispolis/koppel', { id: pol.id, ja: true }, token);
      const vraag = async () => { const k = await goed('/api/member/reispolis/vraag', { orderId: id }, token); return (await goed('/api/member/reispolis/vraag', { orderId: id, akkoord: true, versie: k.versie, controle: k.controle }, token)).vraag.id; };
      const antwoord = vid => post('/api/supplier/reispolis/antwoord', { id: vid, dekt: { vlucht: true }, max: 5000, toelichting: 'De vlucht is gedekt.' }, polis), eerste = await vraag(), stand = async () => (await goed('/api/member/reispolis', {}, token)).vragen[0].stand;
      const kreeg = async wat => (await goed('/api/notifications', {}, token)).notifications.filter(x => x.body.startsWith(wat)).length;
      await goed('/api/lucht/verkoop/zet', { id: f.b, stoelen: 10, prijs: 24000, aankomst: PORTO }, baas);
      const r = await antwoord(eerste); assert.equal(r.status, 409); assert.match(r.body.error, /Het lid krijgt bericht/); assert.deepEqual([await kreeg('Kon niet antwoorden'), await stand()], [1, 'vervallen'], 'wat er beloofd is, is ook gebeurd');
      const tweede = await vraag(); await w.breek(ANTWOORD, async () => assert.equal((await antwoord(tweede)).status, 503)); await w.klaar(); const nog = await antwoord(tweede);
      assert.deepEqual([nog.status, nog.body, await kreeg('Heeft geantwoord'), await stand()], [200, { ok: true, herhaald: true }, 1, 'antwoord'], 'een antwoord en een bericht');
    });
  } finally { await w.sluit(); }
});
