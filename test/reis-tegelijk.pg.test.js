/* TWEE DINGEN TEGELIJK, op een echte PostgreSQL en over HTTP.

   Twee verzoeken die elkaar kruisen, lezen allebei hoe het was. Ze leggen pas daarna iets
   vast, en dan ziet de een de ander niet. Wat hier bewezen wordt:
   1. GAAT DE OPSLAG EVEN DICHT terwijl een hele reis wordt geboekt, dan wacht de boeking
      dat uit. Eerst strandde zij halverwege, met al betaalde kaartjes.
   2. EEN WAGEN KRIJGT EEN RIT, ook als twee planners op hetzelfde moment tikken.
   3. EEN SCHERM DAT ZELF HERHAALT terwijl zijn eerste vraag nog loopt, vraagt geen tweede
      kamer of tafel aan.
   4. VALLEN HEEN- EN TERUGREIS TEGELIJK UIT, dan komt geen bericht dubbel.
   Mislukt alleen het antwoord: test/reis-antwoord.pg.test.js.
   Draai los: DATABASE_URL=postgres://... node --test test/reis-tegelijk.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const reisPg = require('./lib/reis-pg'), { dag } = reisPg;
const bron = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!bron, 'twee verzoeken tegelijk op PostgreSQL vereist een echte database');

const VAN = { lat: 38.915, lng: 1.456, label: 'Talamanca' }, NAAR = { lat: 41.15, lng: -8.61, label: 'Hotel in Porto' };
const PORTO = { label: 'Luchthaven Porto', lat: 41.24, lng: -8.68, minuten: 125 }, IBIZA = { label: 'Luchthaven Ibiza', lat: 38.87, lng: 1.37, minuten: 125 };

test('twee dingen tegelijk: de boeking gaat door, en niets komt dubbel', { skip, timeout: 300000 }, async t => {
  const w = await reisPg(bron), { post, goed, zaak, bak, vraag } = w;
  /* De eerste wacht op zijn schrijfactie en houdt zo de rij vast; dan komt de tweede binnen.
     Een paar rondjes naar de server en terug, en ook die heeft alles gelezen. */
  const samen = async (als, een, twee) => { let b; const a = await w.houdOp(als, een, async () => { b = twee(); for (let i = 0; i < 5; i++) await vraag('/api/ready'); }); return [a, await b]; };
  try {
    await w.start(); const { token } = await w.lid(), ops = await zaak('LUCHT'), kantoor = await w.kantoor();
    for (const id of ['partner_contracts', 'public_transport_ticketing']) await goed('/api/office/mob/module/zet', { id, aan: true }, kantoor);
    await goed('/api/office/mob/overeenkomst', { vervoerder: 'TRANSIT', van: '2020-01-01', tot: '2099-12-31', producten: ['enkel'], lijnen: ['L1'], getekendDoor: 'J. Directeur' }, kantoor);
    const vlucht = async (nummer, d, tijd, bestemming, aankomst) => { const id = (await goed('/api/lucht/vlucht/maak', { nummer, soort: 'vertrek', bestemming, datum: dag(d), tijd }, ops)).vlucht.id; await goed('/api/lucht/verkoop/zet', { id, stoelen: 10, prijs: 12900, aankomst }, ops); return id; };
    const bord = async id => (await goed('/api/member/vluchten/bord', {}, token)).vluchten.find(x => x.id === id).verkoop;
    const berichten = async titel => (await goed('/api/notifications', {}, token)).notifications.filter(n => n.title === titel).length;

    await t.test('de opslag gaat even dicht: de hele reis wacht dat uit en staat er, een keer betaald', async () => {
      for (const nr of [1, 2, 3]) {
        const vluchtId = await vlucht('TG' + nr, 4 + nr, '15:00', 'Porto', PORTO), p = await goed('/api/mob/heelreis/plan', { vluchtId, aantal: 4, van: VAN, naar: NAAR }, token), voor = p.voor.opties.find(o => o.id === 'ov-TRANSIT-L1'), na = p.na.opties[0];
        const lijf = { vluchtId, aantal: 4, van: VAN, naar: NAAR, voor: voor.id, na: na.id, totaal: 4 * p.vlucht.prijs + voor.prijs + na.prijs, kenmerk: p.vlucht.kenmerk, idem: 'dicht-' + nr };
        /* Eerst houdt de boeking de rij vast bij haar zoveelste stap. Dan mislukt een ander verzoek, en gaat de opslag dicht. */
        const stap = ["NEW.key='luchthaven'", "NEW.key='mobKaartAankopen'", "NEW.key='payBoekingen'"][nr - 1], eerst = (await bak('payBoekingen') || []).length;
        const anders = () => post('/api/mob/favoriet', { naam: 'Thuis ' + nr, plek: { lat: 38.9 + nr / 1000, lng: 1.4, label: 'Thuis ' + nr } }, token);
        const [r, mis] = await w.breek("NEW.key='mobFavorieten'", () => samen(stap, () => post('/api/mob/heelreis/boek', lijf, token), anders));
        assert.deepEqual([mis.status, mis.body.reden], [503, 'opslag-weg'], 'de opslag ging echt dicht'); assert.deepEqual([r.status, r.body.herhaald], [200, undefined], stap + ': ' + JSON.stringify(r.body));
        const reis = (await bak('mobHeleReizen')).find(x => x.id === r.body.id), kaartjes = reis.onderdelen.filter(d => d.soort === 'kaartje'); assert.equal(reis.status, 'geboekt'); assert.equal(kaartjes.length, 4);
        assert.deepEqual((await bak('payBoekingen')).slice(0, -eerst || undefined).filter(b => b.soort === 'ovkaart').length, 4, 'elk kaartje een keer betaald');
      }
    });

    await t.test('twee planners tikken tegelijk op Automatisch: een wagen krijgt een rit, en de ander hoort dat', async () => {
      const baas = await zaak('MKKX'), papieren = Object.fromEntries(['kenteken', 'verzekering', 'apk', 'taxivergunning', 'boordcomputer'].map(x => [x, '2099-01-01'])), hier = { lat: 38.909, lng: 1.433 };
      const wagen = (await goed('/api/supplier/mob/voertuig', { categorie: 'taxi', naam: 'De enige wagen', loc: hier, papieren }, baas)).asset.id;
      const rit = async () => (await goed('/api/mob/vraag', { ritsoort: 'gepland', categorie: 'taxi', vertrek: new Date(Date.now() + 86400000).toISOString(), van: Object.assign({ label: 'Vara de Rey' }, hier), naar: { zaak: 'KIKUNOI' }, reizigers: 1, stad: 'Ibiza' }, token)).opdracht.ref;
      const a = await rit(), b = await rit(), wijs = ref => post('/api/supplier/mob/toewijzen', { ref }, baas), wie = async () => { const alle = await bak('mobOpdrachten'); return [a, b].map(ref => alle.find(o => o.ref === ref).voertuig || null); };
      const [een, twee] = await samen("NEW.key='mobOpdrachten'", () => wijs(a), () => wijs(b)); assert.deepEqual([een.status, twee.status, twee.body.reden, await wie()], [200, 409, 'opslag-botsing', [wagen, null]]);
      const nog = await wijs(b); assert.equal(nog.status, 409); assert.match(nog.body.error, /Geen inzetbaar voertuig/); assert.deepEqual(await wie(), [wagen, null]);
    });

    /* Een kamer en een tafel gaan langs dezelfde weg, elk in hun eigen huis. */
    const kamer = async d => { const { id } = (await goed('/api/verblijf', { supplierCode: 'HOSHI', roomId: 'r1', aankomst: dag(d), vertrek: dag(d + 2), personen: 2 }, token)).verblijf; await goed('/api/supplier/verblijf/beslis', { id, actie: 'bevestig' }, await zaak('HOSHI')); return id; };
    const tafel = async d => { const { id } = (await goed('/api/reserveer', { supplierCode: 'KIKUNOI', datum: dag(d), tijd: '20:00', personen: 2 }, token)).reservering; await goed('/api/supplier/reservering/beslis', { id, action: 'bevestig' }, await zaak('KIKUNOI')); return id; };
    for (const [wat, boek, naam, d] of [['kamer', kamer, 'verblijven', 12], ['tafel', tafel, 'reserveringen', 30]]) await t.test('de verbinding valt weg en het scherm vraagt het nog eens, terwijl de eerste vraag nog loopt: een nieuwe ' + wat + ', en niet twee', async () => {
      const oud = await vlucht('KM' + d, d, '10:00', 'Ibiza', IBIZA), nieuw = await vlucht('KN' + d, d + 1, '10:00', 'Ibiza', IBIZA), v = await bord(oud), pad = '/api/member/vluchten/order/wijzig';
      const { id } = (await goed('/api/member/vluchten/order/maak', { id: oud, aantal: 1, prijs: v.prijs, kenmerk: v.kenmerk, idem: wat + '-1' }, token)).order, eerder = await boek(d);
      const p = (await goed('/api/member/vluchten/order/voorstel', { id, soort: 'verplaats', vluchtId: nieuw }, token)).voorstel, vervang = p.gevolgen.regels.filter(r => r.vervang && r.uitkomst === 'gaat-mee').map(r => r.vervang); assert.equal(vervang.length, 1, 'RTG vraagt een andere ' + wat + ' aan');
      const lijf = { id, soort: 'verplaats', vluchtId: nieuw, versie: p.versie, verschil: p.verschil, kenmerk: p.kenmerk, bijkomend: p.gevolgen.bijkomend, vervang, idem: wat + '-2' }, stop = new AbortController(), wijzig = () => post(pad, lijf, token);
      const [een, twee] = await samen("NEW.key='luchthaven'", () => vraag(pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(lijf), signal: stop.signal }).then(r => r.status, () => 'weg'), () => { stop.abort(); return wijzig(); });
      assert.deepEqual([een, twee.status, twee.body.reden], ['weg', 409, 'opslag-botsing'], JSON.stringify(twee.body)); const nog = await wijzig(); assert.deepEqual([nog.status, nog.body.herhaald], [200, true], JSON.stringify(nog.body));
      assert.deepEqual((await bak(naam)).filter(x => x.vervangt === eerder).map(x => [x.status, x.aankomst || x.datum]), [['aangevraagd', dag(d + 1)]]);
    });

    await t.test('de heen- en de terugreis vallen tegelijk uit: een bericht per richting', async () => {
      const WEG = 'Uw reis gaat niet door zoals geboekt', heen = await vlucht('HT1', 20, '08:00', 'Porto', PORTO), terug = (await goed('/api/lucht/vlucht/maak', { nummer: 'HT2', soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(20), tijd: '19:00' }, ops)).vlucht.id;
      await goed('/api/lucht/verkoop/zet', { id: terug, stoelen: 10, prijs: 9900, vertrek: Object.assign({ plaats: 'Porto' }, PORTO) }, ops);
      const z = await goed('/api/member/vluchten/zoek', { van: 'RTG Airport', naar: 'Porto', datum: dag(20), terugDatum: dag(20), aantal: 1 }, token), h = z.heen.routes.find(x => x.id === heen), r = z.terug.routes.find(x => x.id === terug);
      await goed('/api/member/vluchten/order/maak', { id: heen, terug, aantal: 1, prijs: 22800, kenmerk: h.kenmerk, terugKenmerk: r.kenmerk, idem: 'heen-terug' }, token); assert.equal(await berichten(WEG), 0);
      const weg = id => post('/api/lucht/vlucht/status', { id, status: 'geannuleerd' }, ops), uit = await samen("NEW.key='luchthaven'", () => weg(heen), () => weg(terug));
      assert.deepEqual([uit.map(x => [x.status, x.body.gemeld]), await berichten(WEG)], [[[200, true], [200, true]], 2]);
    });
  } finally { await w.sluit(); }
});
