/* TEGELIJK, EN TOCH KLOPT HET: de tweede kans (server/db/herkans.js) op een echte PostgreSQL, met twee servers die een
   database delen. Elke server heeft zijn eigen geheugen, dus wat de een net vastlegde weet de ander nog niet.

   Verzoeken kruisen elkaar hier echt: het eerste houdt zijn rij in de database vast (`samen`), de andere hebben dan al
   gelezen hoe het was, en botsen als het eerste klaar is. Vroeger las de klant dan "laad opnieuw en probeer nogmaals". Nu
   kijkt de server zelf opnieuw. Geteld wordt wat er in de DATABASE staat: elke bestelling, betaling en bon een keer, de
   laatste tafel voor een gezelschap, en een rekening die klopt, ook als twee mensen er tegelijk aan werken.

   De regels zelf staan in test/tweede-kans*.test.js, test/hoogstens.test.js, test/samenhang.test.js,
   test/horeca-tegelijk.test.js en test/kassabon-betaalcode.test.js.
   Draai los: DATABASE_URL=postgres://... node --test test/tweede-kans.pg.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopNet, wachtOpWaarde } = require('./helper');
const { plaatsen } = require('../server/kern/reservering/capaciteit');
const { verifieerLedger } = require('../server/kern/bewijsvlak/ledger-verifier');
const bron = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!bron, 'DATABASE_URL ontbreekt; twee servers op een database vragen PostgreSQL');

const ZAAK = 'KIKUNOI', LEDEN = 4;
const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

/* Een wegwerpdatabase met twee servers erop, vier betaalde leden met geld op hun rekening, en een restaurant. */
async function huis(t) {
  const iso = await require('./lib/living-world-pg-database')(bron), map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-tweedekans-'));
  const { Pool } = require('../server/pgwire'), pool = new Pool({ connectionString: iso.url, max: 3 });
  const sleutels = { RTG_VAULT_KEY: crypto.randomBytes(32).toString('hex'), RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex') };
  const start = i => startServer({ env: { DATABASE_URL: iso.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', RTG_ENC_KEY: '', SMTP_URL: '',
    RTG_SIMULATIEBANK: '1', PG_POOL_MAX: '4', RTG_DATA_DIR: path.join(map, 's' + i), ...sleutels } });
  let servers = [];
  t.after(async () => {
    for (const s of servers) await stopNet(s.child);
    await pool.end(); await iso.close(); fs.rmSync(map, { recursive: true, force: true });
  });
  /* Elke vraag gaat naar server `wie` modulo twee, zoals een verdeler dat doet. */
  const post = async (wie, pad, body, token) => {
    const r = await fetch(servers[wie % servers.length].base + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const goed = async (...a) => { const r = await post(...a); assert.equal(r.status, 200, a[1] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
  const bak = async naam => { const { rows } = await pool.query('SELECT val FROM kv WHERE key=$1 AND NOT weg', [naam]); return rows.length ? JSON.parse(rows[0].val) : null; };

  servers = [await start(0)];
  const mail = i => 'tegelijk' + i + '@voorbeeld.test', WACHTWOORD = 'ProefGeheim123!';
  for (let i = 0; i < LEDEN; i++) await goed(0, '/api/auth/register', { name: 'Proef Lid ' + i, email: mail(i), phone: '061234567' + i, password: WACHTWOORD, geboortedatum: '1990-05-05', geslacht: 'v' });
  await stopNet(servers[0].child);
  await pool.query("UPDATE users SET tier='lifestyle' WHERE tier='guest'");   // toegelaten en betaald, alleen in deze database
  servers = await Promise.all([start(0), start(1)]);
  const leden = [];
  for (let i = 0; i < LEDEN; i++) {
    const { token } = await goed(i, '/api/auth/login', { login: mail(i), password: WACHTWOORD });
    await goed(i, '/api/mijn/abonnement/automatisch/stand', {}, token);
    // de nagebootste bank weigert soms, afhankelijk van de sleutel
    for (let k = 0; ; k++) { const r = await post(i, '/api/pay/oplaad', { centen: 40000, idem: 'op-' + i + '-' + k }, token); if (r.status === 200) break; assert.ok(k < 8, JSON.stringify(r.body)); }
    leden.push(token);
  }
  const baas = (await goed(0, '/api/supplier/roster', { code: ZAAK })).staff.find(x => x.role === 'manager');
  const kassa = [];
  for (const i of [0, 1]) kassa.push((await goed(i, '/api/supplier/login', { code: ZAAK, staffId: baas.id, pin: '1234' })).token);

  /* `een` wacht op zijn schrijfactie in collectie `sleutel` en houdt zo de rij vast. Dan komen de anderen binnen; een paar
     rondjes naar elke server en terug, en die hebben alles gelezen. */
  const WACHT = "SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND classid=4711 AND NOT granted AND database=(SELECT oid FROM pg_database WHERE datname=current_database())";
  let keer = 0;
  async function samen(sleutel, een, anderen) {
    const naam = 'proef_wacht_' + (++keer), slot = await pool.connect();
    await slot.query('SELECT pg_advisory_lock(4711, 1)');
    await pool.query(`CREATE FUNCTION ${naam}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.key='${sleutel}' THEN PERFORM pg_advisory_xact_lock(4711, 1); END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER ${naam} BEFORE INSERT OR UPDATE ON kv FOR EACH ROW EXECUTE FUNCTION ${naam}()`);
    let uit;
    try {
      const eerste = een();
      await wachtOpWaarde(async () => (await pool.query(WACHT)).rows[0].n > 0, { ms: 30000, wat: 'het eerste verzoek dat op zijn schrijfactie wacht' });
      const rest = anderen.map(doe => doe());
      for (let i = 0; i < 12; i++) await fetch(servers[i % 2].base + '/api/ready');
      await slot.query('SELECT pg_advisory_unlock(4711, 1)');
      uit = await Promise.all([eerste, ...rest]);
    } finally {
      await slot.query('SELECT pg_advisory_unlock_all()'); slot.release();
      await pool.query(`DROP TRIGGER ${naam} ON kv`); await pool.query(`DROP FUNCTION ${naam}()`);
    }
    return uit;
  }
  return { post, goed, bak, leden, kassa, samen };
}
const statussen = uit => uit.map(r => r.status);
const zeg = uit => JSON.stringify(uit.map(r => [r.status, r.body.error || 'goed']));

test('tegelijk op twee servers: alles gaat door, een keer, en vol is vol', { timeout: 240000 }, async t => {
  const w = await huis(t), { post, goed, bak, leden, kassa, samen } = w;
  const zaak = (await bak('suppliers')).find(s => s.code === ZAAK);
  const gerecht = zaak.menu.find(m => !m.alcohol && m.station !== 'bar' && !(m.allergens || m.allergenen || []).length) || zaak.menu[0];
  const refs = [];

  await t.test('vier leden bestellen tegelijk: vier bestellingen', async () => {
    const bestel = i => () => post(i, '/api/order', { supplierCode: ZAAK, items: [{ id: gerecht.id, qty: 1 }], allergieAkkoord: true, idem: 'bestel-' + i }, leden[i]);
    const uit = await samen('orders', bestel(0), [1, 2, 3].map(bestel));
    assert.deepEqual(statussen(uit), [200, 200, 200, 200], zeg(uit));
    refs.push(...uit.map(r => (r.body.order || r.body).ref));
    const orders = await bak('orders');
    assert.deepEqual(refs.map(ref => orders.filter(o => o.ref === ref).length), [1, 1, 1, 1]);
  });

  await t.test('en betalen tegelijk: elk een keer, en van elke betaling staat het bewijs er', async () => {
    const saldo = async i => (await goed(i, '/api/pay/overzicht', {}, leden[i])).saldo, voor = await Promise.all(leden.map((_, i) => saldo(i)));
    const betaal = i => () => post(i, '/api/order/pay', { ref: refs[i], idem: 'betaal-' + i }, leden[i]);
    const uit = await samen('orders', betaal(0), [1, 2, 3].map(betaal));
    assert.deepEqual(statussen(uit), [200, 200, 200, 200], zeg(uit));
    const orders = await bak('orders');
    assert.deepEqual(refs.map(ref => orders.filter(o => o.ref === ref && o.paid).length), [1, 1, 1, 1]);
    const na = await Promise.all(leden.map((_, i) => saldo(i)));
    assert.deepEqual(na.map((s, i) => voor[i] - s), refs.map(ref => Math.round(orders.find(o => o.ref === ref).total * 100)), 'ieder precies zijn eigen rekening');
    const bewijs = await bak('trustEvidence');
    assert.equal(verifieerLedger(bewijs.ledger).ok, true, 'de keten sluit');
    const klaar = Object.values(await bak('betaalWaarheid')).filter(r => r.status === 'BEVESTIGD');
    const geboekt = Object.values(bewijs.v3.evidence).filter(e => e.factType === 'payment.ledger.posted');
    assert.deepEqual([klaar.length >= 4, klaar.filter(r => !r.afgehandeldAt).length, geboekt.length], [true, 0, klaar.length]);
  });

  /* Zoveel gasten dat er na het ene gezelschap geen plek is voor het andere; wat daarvoor te veel is, zit er al. */
  const stoelen = plaatsen(zaak), groep = Math.min(20, Math.floor(stoelen / 2) + 1);
  const vul = async (datum, tijd) => { for (let i = 0, over = stoelen - groep - (groep - 1); over > 0; i++, over -= 20)
    await goed(0, '/api/reserveer', { supplierCode: ZAAK, datum, tijd, personen: Math.min(20, over) }, leden[2 + (i % 2)]); };
  const wil = (server, lid, datum) => () => post(server, '/api/reserveer', { supplierCode: ZAAK, datum, tijd: '20:00', personen: groep }, leden[lid]);
  const staan = async datum => (await bak('reserveringen')).filter(r => r.supplierCode === ZAAK && r.datum === datum && r.personen === groep).length;
  for (const [n, [waar, servers]] of [['op een server', [0, 0]], ['op twee servers', [0, 1]]].entries())
    await t.test('twee leden willen de laatste tafel, ' + waar + ': een krijgt haar, en de ander hoort dat het vol is', async () => {
      const datum = dag(20 + n);
      await vul(datum, '20:00');
      const uit = await samen('reserveringen', wil(servers[0], 0, datum), [wil(servers[1], 1, datum)]);
      assert.deepEqual(statussen(uit), [200, 409], zeg(uit));
      assert.equal(uit[1].body.error, 'Dit tijdstip is inmiddels vol. Kies een andere tijd.');
      assert.equal(await staan(datum), 1);
    });

  await t.test('een dubbele tik op reserveren, een op elke server: een reservering', async () => {
    const datum = dag(25), tik = server => () => post(server, '/api/reserveer', { supplierCode: ZAAK, datum, tijd: '19:00', personen: 2 }, leden[0]);
    const uit = await samen('reserveringen', tik(0), [tik(1)]);
    assert.deepEqual([statussen(uit), uit[1].body.error], [[200, 409], 'U heeft hier al een reservering voor dit moment.'], zeg(uit));
    assert.equal((await bak('reserveringen')).filter(r => r.datum === datum).length, 1);
  });

  await t.test('een betaalcode aan de kassa kruist een contante verkoop: allebei een bon, en de klant betaalt een keer', async () => {
    const { code } = await goed(1, '/api/pay/kascode', { maxCenten: 5000 }, leden[1]), overzicht = () => goed(1, '/api/pay/overzicht', {}, leden[1]), voor = (await overzicht()).saldo;
    const verkoop = (server, extra) => () => post(server, '/api/supplier/pos/sale', { total: 12, items: [{ name: 'Ramen', qty: 1, price: 12 }], ...extra }, kassa[server]);
    const uit = await samen('posSales', verkoop(0, { method: 'contant', idem: 'contant-1' }), [verkoop(1, { method: 'rtgpay', payCode: code, idem: 'code-1' })]);
    assert.deepEqual(statussen(uit), [200, 200], zeg(uit));
    const bonnen = (await bak('posSales'))[ZAAK].filter(b => b.total === 12), claims = Object.values(await bak('payKasToegang')).filter(r => r.claim);
    assert.deepEqual(bonnen.map(b => b.method).sort(), ['contant', 'rtgpay']);
    assert.equal(voor - (await overzicht()).saldo, 1200);
    assert.deepEqual(claims.map(r => [r.stand, r.claim.bon === uit[1].body.sale.id, 'stuk' in r.claim]), [['betaald', true, false]]);
    const facturen = await wachtOpWaarde(async () => { const f = (await bak('facturen') || []).filter(x => x.ref === uit[1].body.sale.id); return f.length ? f : null; }, { ms: 10000, wat: 'de factuur van deze verkoop' });
    assert.equal(facturen.length, 1);
  });

  /* Een rekening van vijftig euro aan een tafel, en wat er in de database op betaald staat. */
  const tafel = async naam => {
    const { rekening } = await goed(0, '/api/supplier/horeca/rekening/open', { tafel: naam, naam }, kassa[0]);
    await goed(0, '/api/supplier/horeca/rekening/regel', { rekeningId: rekening.id, naam: 'Diner', centen: 5000, aantal: 1 }, kassa[0]);
    return { id: rekening.id, stand: async () => { const r = (await bak('horeca'))[ZAAK].rekeningen[rekening.id]; return [r.status, r.betalingen.map(b => b.centen).sort()]; } };
  };

  await t.test('twee tegoedbonnen tegelijk op een rekening: wat van een bon af gaat, staat op de rekening', async () => {
    const bonnen = [], rekening = await tafel('Twee bonnen');
    for (const i of [0, 1]) bonnen.push((await goed(i, '/api/supplier/horeca/bon/maak', { soort: 'tegoed', centen: 3000 }, kassa[i])).bon);
    const betaal = i => () => post(i, '/api/supplier/horeca/betaal', { rekeningId: rekening.id, wijze: 'tegoed', bonCode: bonnen[i].code, centen: 1000, idem: 'tegoed-' + i }, kassa[i]);
    const uit = await samen('horeca', betaal(0), [betaal(1)]);
    assert.deepEqual(statussen(uit), [200, 200], zeg(uit));
    assert.deepEqual(uit.map(r => r.body.bonSaldo), [2000, 2000]);
    assert.deepEqual(await rekening.stand(), ['open', [1000, 1000]]);
  });

  await t.test('twee die tegelijk afrekenen, betalen samen nooit meer dan er openstaat', async () => {
    for (const [naam, bedragen, gelukt] of [['past samen', [3000, 2000], [200, 200]], ['samen te veel', [3000, 3000], [200, 400]], ['allebei alles', [5000, 5000], [200, 409]]]) {
      const rekening = await tafel(naam);
      const betaal = i => () => post(i, '/api/supplier/horeca/betaal', { rekeningId: rekening.id, wijze: 'pin', centen: bedragen[i], idem: naam + i }, kassa[i]);
      const uit = await samen('horeca', betaal(0), [betaal(1)]), geteld = bedragen.filter((_, i) => gelukt[i] === 200);
      assert.deepEqual(statussen(uit), gelukt, naam + ' ' + zeg(uit));
      assert.deepEqual(await rekening.stand(), [geteld.reduce((n, c) => n + c) === 5000 ? 'betaald' : 'open', geteld.sort()], naam);
    }
  });

  await t.test('twee kelners aan dezelfde rekening, tafel of kamer: het blijft kloppen, en wie te laat is hoort waarom', async () => {
    const horeca = async () => (await bak('horeca'))[ZAAK], knop = (i, pad, body) => () => post(i, '/api/supplier/horeca/' + pad, body, kassa[i]);
    const a = await tafel('Toetje'), toetje = { rekeningId: a.id, naam: 'Toetje', centen: 700, aantal: 1 };
    let uit = await samen('horeca', knop(0, 'betaal', { rekeningId: a.id, wijze: 'pin', centen: 5000, idem: 'toetje' }), [knop(1, 'rekening/regel', toetje)]);
    assert.deepEqual([statussen(uit), uit[1].body.error, await a.stand()], [[200, 409], 'Deze rekening is al betaald.', ['betaald', [5000]]]);
    assert.equal((await horeca()).rekeningen[a.id].regels.length, 1, 'het toetje staat niet op een dichte rekening');

    const b = await tafel('Links'), c = await tafel('Rechts'), voeg = (i, x, y) => knop(i, 'rekening/voeg-samen', { rekeningId: x.id, metId: y.id });
    uit = await samen('horeca', voeg(0, b, c), [voeg(1, c, b)]);
    assert.deepEqual([statussen(uit), (await b.stand())[0], (await c.stand())[0]], [[200, 409], 'open', 'samengevoegd'], zeg(uit));
    assert.equal((await horeca()).rekeningen[b.id].regels.reduce((n, r) => n + r.centen, 0), 10000);

    const open = i => knop(i, 'rekening/open', { tafel: 'Nieuw' }), kamer = { kamer: '101', nachtprijsCenten: 9000 };
    uit = await samen('horeca', open(0), [open(1)]);
    assert.deepEqual([statussen(uit), Object.values((await horeca()).rekeningen).filter(r => r.tafel === 'Nieuw').length], [[200, 409], 1], zeg(uit));

    uit = await samen('horeca', knop(0, 'folio/open', kamer), [knop(1, 'folio/open', kamer)]);
    assert.deepEqual(statussen(uit), [200, 409], zeg(uit));
    uit = await samen('horeca', knop(0, 'folio/nacht', {}), [knop(1, 'folio/nacht', {})]);
    const folios = Object.values((await horeca()).folios);
    assert.deepEqual([statussen(uit), folios.map(f => [f.kamer, f.nachten.length, f.regels.map(r => r.centen)])], [[200, 200], [['101', 1, [9000]]]], zeg(uit));
  });

  /* Besluit van de eigenaar (30 december 2026): de tweede krijgt "laad opnieuw" en overschrijft niets ongemerkt. */
  await t.test('twee mensen wijzigen tegelijk dezelfde prijs op de kaart: de eerste blijft staan, de tweede laadt opnieuw', async () => {
    const kaart = async () => (await bak('suppliers')).find(s => s.code === ZAAK).menu, was = await kaart(), [een, twee] = was;
    const metPrijs = (id, prijs) => was.map(m => (m.id === id ? { ...m, price: prijs, publiekePrijs: prijs } : m));
    const bewaar = (server, menu) => () => post(server, '/api/supplier/menu', { menu }, kassa[server]);
    for (const [naam, server, menu] of [['op een andere server', 1, metPrijs(een.id, 77)], ['op dezelfde server', 0, metPrijs(een.id, 77)],
      ['met een ander gerecht, maar met de oude prijs van het eerste er nog in', 1, metPrijs(twee.id, 55)]]) {
      const uit = await samen('suppliers', bewaar(0, metPrijs(een.id, 66)), [bewaar(server, menu)]);
      assert.deepEqual(statussen(uit), [200, 409], naam + ' ' + zeg(uit));
      assert.match(uit[1].body.error, /laad opnieuw/i, naam);
      const nu = await kaart();
      assert.deepEqual([nu.find(m => m.id === een.id).publiekePrijs, nu.find(m => m.id === twee.id).publiekePrijs], [66, twee.publiekePrijs != null ? twee.publiekePrijs : twee.price], naam);
      await goed(0, '/api/supplier/menu', { menu: was }, kassa[0]);
      await wachtOpWaarde(async () => (await goed(1, '/api/supplier/state', {}, kassa[1])).state.menu.find(m => m.id === een.id).price !== 66, { wat: 'de andere server die de oude kaart weer kent' });
    }
  });

  /* Varianten hebben geen id. Ook dan telt de voorraad elke verkoop, en is niemand "te laat". */
  await t.test('twee kassa\'s verkopen tegelijk dezelfde maat: twee bonnen, en de voorraad zakt twee', async () => {
    const winkel = (await bak('suppliers')).find(s => (s.artikelen || []).some(a => (a.varianten || []).some(v => v.voorraad >= 2))), kassas = [];
    const variant = winkel.artikelen.flatMap(a => a.varianten || []).find(v => v.voorraad >= 2);
    const chef = (await goed(0, '/api/supplier/roster', { code: winkel.code })).staff.find(x => x.role === 'manager');
    for (const i of [0, 1]) kassas.push((await goed(i, '/api/supplier/login', { code: winkel.code, staffId: chef.id, pin: '1234' })).token);
    const verkoop = i => () => post(i, '/api/supplier/retail/verkoop', { regels: [{ vsku: variant.vsku, aantal: 1 }], method: 'contant', idem: 'maat-' + i }, kassas[i]);
    const uit = await samen('suppliers', verkoop(0), [verkoop(1)]);
    assert.deepEqual(statussen(uit), [200, 200], zeg(uit));
    const nu = (await bak('suppliers')).find(s => s.code === winkel.code).artikelen.flatMap(a => a.varianten || []).find(v => v.vsku === variant.vsku);
    assert.equal(nu.voorraad, variant.voorraad - 2);
  });

  await t.test('vier vrienden scannen tegelijk de code op hun tafel: een rekening, en elk een eigen nummer', async () => {
    const { token } = await goed(0, '/api/supplier/horeca/gast/qr', { tafel: 'Scan' }, kassa[0]);
    const scan = i => () => post(i, '/api/gast/aanschuiven', { token }, leden[i]), uit = await samen('horeca', scan(0), [scan(1), scan(2), scan(3)]);
    assert.deepEqual(statussen(uit), [200, 200, 200, 200], zeg(uit));
    const rekeningen = Object.values((await bak('horeca'))[ZAAK].rekeningen).filter(r => r.tafel === 'Scan');
    assert.deepEqual(rekeningen.map(r => r.deelnemers.map(d => d.nr).sort()), [[1, 2, 3, 4]]);
  });
});
