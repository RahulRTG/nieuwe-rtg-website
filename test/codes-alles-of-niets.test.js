/* EEN CODE IS PAS GEBRUIKT ALS DE REST ER OOK STAAT (server/db/metverzoek.js).

   Een afhaalcode gaat op bij het uitgeven, een ticket bij de deur, een cadeaukaart bij de bon. Op PostgreSQL lag dat eerder
   vast dan de rest van het verzoek. Ging die rest niet door, dan was de code op en stond er niets: de gast kwam er niet
   meer in, en het bedrag was van zijn kaart af.

   Elke code hieronder gaat door dezelfde proeven, met haar eigen module en de echte opslaglaag; alleen de
   databaseverbinding is nagespeeld (./lib/verzoekdeur.js). Wat er NA de code nog komt is hier een regel in `boek`. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opzet, save, state, duurt } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');

const db = state.db, nu = new Date(), iso = nu.toISOString(), T0 = nu.getTime(), UUR = 3600000;
const dag = n => new Date(T0 + n * 24 * UUR).toISOString().slice(0, 10);
const ORDER = { ref: 'O1', supplierCode: 'ZAAK', customerKey: 'lid:1', customerTier: 'rtg', status: 'klaar', paid: true, aanBalie: true,
  total: 12, items: [{ name: 'Lunch', qty: 1, price: 12 }], supplierName: 'De Zaak', customerCodename: 'Kobalt' };
const TICKET = { ref: 'T1', kind: 'ticket', supplierCode: 'ZAAK', customerKey: 'lid:1', customerTier: 'rtg', tijd: '14:00', paid: true,
  datum: require('../server/kern/tijdzone').datumIn(iso), status: 'bevestigd', personen: 1 };
const KAARTJE = { id: 'K1', key: 'lid:1', vervoerder: 'BUS', product: 'enkel', lijnId: 'L1', validaties: [],
  geldigVan: iso, geldigTot: new Date(T0 + 2 * UUR).toISOString() };
const RESERVERING = { id: 'R1', supplierCode: 'ZAAK', status: 'aangevraagd' };
const KORTING = { code: 'KERST10', procent: 10, geldigTot: dag(20), maxGebruik: 1, perLid: 1 };
const GEZIN = { id: 'g1', code: 'ABC234', profielen: {} };

/* `maak(stap)` bouwt de module, `geef(m, wie)` geeft de code, `gebruik(m, code, wie)` gebruikt haar, en `keer` zegt hoe vaak
   dat mag. Een code met een plafond is op als het bereikt is. */
const CODES = {
  'de afhaalcode van een bestelling': { maak: stap => require('../server/kern/afhaalcode')({ db, bewerkCollectie: stap, crypto }),
    geef: m => m.uitgeven({ order: ORDER, key: 'lid:1' }),
    gebruik: (m, code) => m.claim({ code, supplierCode: 'ZAAK', actor: 'kassa', orderVan: () => ORDER }) },
  'de ticketcode aan de deur': { maak: stap => require('../server/kern/tickettoegang')({ db, save, bewerkCollectie: stap, crypto, nu: () => iso }),
    geef: m => m.uitgeven({ boeking: TICKET, key: 'lid:1' }),
    gebruik: (m, code) => m.claim({ code, supplierCode: 'ZAAK', actor: { name: 'Deur' }, boekingVan: () => TICKET }) },
  'de incheckcode in het vervoer': { maak: stap => require('../server/kern/ov/incheckcode')({ crypto, bewerkCollectie: stap, CODE_TTL_MS: 5 * 60000 }),
    geef: m => m.uitgeven({ key: 'lid:1', zaak: 'TRANSIT' }),
    gebruik: (m, code) => m.claim({ code, zaak: 'TRANSIT', controleer: () => null }) },
  'de code van een vervoerbewijs': { maak: stap => require('../server/kern/mobiliteit/kaarttoegang')({ crypto, nu: () => iso, save, bewerkCollectie: stap,
    opslag: { bak: k => db.data[k] || (db.data[k] = []) }, KAART_PRODUCTEN: { enkel: { ritten: 1 } } }),
  geef: m => m.kaartToon({ kaartje: KAARTJE, key: 'lid:1', stand: { stand: 'geldig' } }),
  gebruik: (m, code) => m.kaartClaim({ code, vervoerder: 'BUS', controleer: () => null }) },
  'de cadeaukaart': { begin: { giftcards: [] }, maak: stap => require('../server/kern/cadeaukaart')({ db, bewerkCollectie: stap, crypto }),
    geef: m => m.uitgeef({ supplierCode: 'ZAAK', supplierName: 'De Zaak', bedrag: 25, kocht: 'Kobalt', customerKey: 'lid:1', issuer: 'rtg.lid' }),
    gebruik: (m, code) => m.verzilver({ supplierCode: 'ZAAK', code, bedrag: 25, actor: 'kassa', viaBon: 'B1' }) },
  'de personeelscode van een partner': { maak: stap => require('../server/kern/partnerpersoneelscode').maakPersoneelscodes({ db, crypto, bewerkCollectie: stap,
    zoekPartner: code => (code === 'ATLAS' ? { code, staff: { serviceRate: 5 } } : null) }),
  geef: m => m.geef({ partner: 'ATLAS', door: 'kantoor', maxGebruik: 1 }),
  gebruik: async (m, code) => (await m.claim(code)) || { status: 401 } },
  'de Arrival Pass': { maak: stap => require('../server/kern/arrivalpas')({ db, bewerkCollectie: stap, crypto }), keer: 200,
    geef: m => m.aanvraag({ requestToken: 'aanvraag-een-abcdefghijklmnopqrstuvwx', supplierCode: 'ZAAK', reserveringId: 'R1', datum: dag(1), tijd: '20:00' }),
    gebruik: (m, code) => m.puls(code, 'onderweg', () => RESERVERING), telt: b => Object.values(b('arrivalToegang'))[0].toegang.gebruik },
  'de uitnodiging voor het kantoor': { begin: { kantoorUitnodigingen: [] },
    maak: stap => require('../server/kern/kantoor/uitnodiging').maakUitnodiging({ db, save, crypto, bewerkCollectie: stap }),
    geef: m => m.maak({ voorKey: 'user-5', codenaam: 'Kobalt', door: 'eigenaar' }),
    gebruik: (m, code) => m.verzilver('user-5', code) },
  'de gezinscode': { maak: stap => require('../server/foundation/gezinscode').maak({ db, crypto, bewerkCollectie: stap, G: () => ({ ABC234: GEZIN }) }), keer: 200,
    geef: async m => ({ code: await m.geef(GEZIN, 'b') }), telt: b => b('foundationGezinscode').ABC234.gebruik,
    gebruik: async (m, code) => ((await m.claim(code, 'ABC234')) ? { ok: true } : { status: 403 }) },
  'de kortingscode van een zaak': { maak: stap => require('../server/kern/eten/kortingscode')({ db, bewerkCollectie: stap, crypto }),
    geef: () => ({ code: 'KERST10' }),
    gebruik: (m, code, wie) => m.claim({ zaak: 'ZAAK', korting: KORTING, lidKey: 'lid:' + wie, rekeningId: 'rek-' + wie }) },
  'de code van een Foundation-portaal': { maak: stap => require('../server/kern/codelevenscyclus')({ db, crypto, save, bewerkCollectie: stap, nu: () => new Date().toISOString(),
    rid: () => crypto.randomBytes(6).toString('hex'), staat: s => s, opslag: () => db.data.rtfos }), begin: { rtfos: {} },
  geef: m => m.transactie(tx => tx.uitgeven({ issuer: 'rtg.foundation', doel: 'proef', scope: 'proef:lezen', prefix: 'FP', max_gebruik: 1, onderwerp: { soort: 'proef', id: 'P1' } })),
  gebruik: (m, code) => m.transactie(tx => tx.controleer(code, { doel: 'proef', soort: 'proef', scope: 'proef:lezen' }, () => true)) }
};

async function balie(t, code) {
  const w = await opzet(t, { boek: [], ...(code.begin || {}) }, (app, stap) => {
    app.use(herkans.terugpunt);
    const m = code.maak(stap);
    app.post('/api/geef', async (req, res) => res.json(await code.geef(m)));
    app.post('/api/gebruik', async (req, res) => {
      const { code: c, wie = 1, dan } = req.body, uit = (await code.gebruik(m, c, wie)) || {};
      if ((uit.status || 200) !== 200) return res.status(uit.status).json(uit);
      db.data.boek.push(wie); save();
      if (dan === 'stuk') throw new Error('proef: de route gaat stuk');
      return dan ? res.status(409).json({ error: 'De rest ging niet door.' }) : res.json({ ok: true });
    });
  });
  const g = await w.post('/api/geef', {});
  assert.equal(g.status, 200, JSON.stringify(g.body)); assert.ok(g.body.code, JSON.stringify(g.body));
  return { ...w, gebruik: (wie, dan) => w.post('/api/gebruik', { code: g.body.code, wie, dan }) };
}

for (const [naam, code] of Object.entries(CODES)) {
  const keer = code.keer || 1, op = async (w, n) => {
    if (code.telt) assert.equal(code.telt(w.bewaard), n, 'de code telt wat er in het boek staat');
    else if (n >= keer) assert.notEqual((await w.gebruik(99)).status, 200, 'daarna is de code op');
  };
  test(naam + ': ging de rest niet door, dan is de code niet gebruikt', async t => {
    const w = await balie(t, code);
    assert.equal((await w.gebruik(1, 'nee')).status, 409);
    assert.equal((await w.gebruik(1, 'stuk')).status, 500);
    assert.deepEqual(w.bewaard('boek'), []);
    assert.equal((await w.gebruik(1)).status, 200, 'de code werkt nog');
    assert.deepEqual(w.bewaard('boek'), [1]);
    await op(w, 1);
  });
  test(naam + ': na een botsing begint de server zelf opnieuw, en telt het een keer', async t => {
    const w = await balie(t, code);
    let nog = 1; w.motor.code = 'PG_REQUEST_CONFLICT'; w.motor.faal = () => nog-- > 0;
    assert.equal((await w.gebruik(1)).status, 200);
    assert.deepEqual(w.bewaard('boek'), [1]);
    await op(w, 1);
  });
  if (keer === 1) test(naam + ': drie balies tegelijk, en er komt er een door', async t => {
    const w = await balie(t, code);
    w.motor.traag = 10;
    const uit = await Promise.all([1, 2, 3].map(n => w.gebruik(n)));
    assert.equal(uit.filter(r => r.status === 200).length, 1, JSON.stringify(uit));
    assert.equal(w.bewaard('boek').length, 1);
  });
}

/* EEN NIEUWE RIJ ZET NIEMAND IN DE WEG: wie eerst kijkt of er al een staat, en er dan een bij zet, noemt de plek die zij
   inneemt. Twee verzoeken die tegelijk dezelfde plek nemen, krijgen er samen precies een. */
const rijen = n => Array.from({ length: n }, (_, i) => i);
const PLEKKEN = {
  'een cadeaukaart met dezelfde herhaalsleutel': { begin: { giftcards: [] }, maak: CODES['de cadeaukaart'].maak,
    neem: m => m.uitgeef({ supplierCode: 'ZAAK', supplierName: 'De Zaak', bedrag: 25, kocht: 'Kobalt', customerKey: 'lid:1', issuer: 'rtg.lid', idem: 'zelfde-koop-1234' }),
    goed: r => !!r.code, stand: b => b('giftcards').length },
  'een horecabon met dezelfde herhaalsleutel': { begin: { horecaBonnen: {} }, maak: stap => require('../server/kern/horeca/bon')({ db, bewerkCollectie: stap, crypto }),
    neem: m => m.maak({ zaak: 'ZAAK', soort: 'cadeaubon', centen: 5000, door: 'kassa', idem: 'zelfde-bon-1234' }),
    goed: r => !!r.code, stand: b => Object.keys(b('horecaBonnen')).length },
  'dezelfde nieuwe polsband aan twee kassa\'s': { begin: { horecaBonnen: {} }, maak: stap => require('../server/kern/horeca/bon')({ db, bewerkCollectie: stap, crypto }),
    neem: (m, n) => m.band({ zaak: 'ZAAK', nummer: '17', centen: 1000, door: 'kassa ' + n, idem: 'tik-' + n }),
    goed: r => r.ok === true, elk: true, stand: b => Object.keys(b('horecaBonnen')).length, saldo: b => Object.values(b('horecaBonnen'))[0].saldo, som: 2000 },
  'de aanvraag van een Arrival Pass': { maak: CODES['de Arrival Pass'].maak, neem: CODES['de Arrival Pass'].geef,
    goed: r => !!r.nieuw, stand: b => Object.keys(b('arrivalToegang')).length },
  'een open uitnodiging voor dezelfde medewerker': { begin: { kantoorUitnodigingen: [] }, maak: CODES['de uitnodiging voor het kantoor'].maak,
    neem: CODES['de uitnodiging voor het kantoor'].geef, goed: r => !!r.code, elk: true,
    stand: b => b('kantoorUitnodigingen').filter(u => !u.toegang.ingetrokken_at).length },
  'een les met dezelfde herhaalsleutel': { maak: stap => require('../server/foundation/onderwijs/toegang')({ db, crypto, bewerkCollectie: stap }),
    neem: m => m.nieuweLes({ idem: 'zelfde-les-1234' }), goed: r => !!r.token, stand: b => Object.keys(b('foundationLesToegang')).length },
  'de laatste personeelscode van een partner': { maak: CODES['de personeelscode van een partner'].maak, neem: CODES['de personeelscode van een partner'].geef,
    begin: { partnerPersoneelscodes: Object.fromEntries(rijen(499).map(i => ['pm_' + i, { id: 'pm_' + i, partner: 'ATLAS', toegang: vol(i) }])) },
    goed: r => !!r.code, stand: b => Object.keys(b('partnerPersoneelscodes')).length - 499 },
  'de laatste doos van een zaak': { maak: stap => require('../server/kern/zaakdoos/sleutels').maakDoosSleutels({ db, save, crypto, bewerkCollectie: stap }),
    vooraf: async m => { for (const i of rijen(7)) await m.geef({ doos: 'kassa-' + i, zaak: 'ZAAK', door: 'kantoor' }); },
    neem: (m, n) => m.geef({ doos: 'nieuw-' + n, zaak: 'ZAAK', door: 'kantoor' }), goed: r => !!r.sleutel, stand: b => Object.keys(b('doosSleutels')).length - 7 }
};
// een geldige personeelscode, zoals de module hem zelf bewaart
function vol(i) {
  const bearer = require('../server/kern/bearercode')({ crypto, namespace: 'partnerkanaal.personeelscode', nu: () => iso });
  const P = require('../server/kern/partnerpersoneelscode');
  return bearer.maak({ prefix: 'PK', issuer: P.ISSUER, doel: P.DOEL, scope: P.SCOPE.slice(), onderwerp: { partner: 'ATLAS', medewerker: 'pm_' + i },
    geldigheid: { duurMs: 24 * UUR }, gebruik: { max: 1 }, afgeleid: 'geen' }).toegang;
}
for (const [naam, p] of Object.entries(PLEKKEN)) for (const kans of [true, false])
  test(naam + ': twee verzoeken tegelijk, en er staat er een' + (kans ? '' : ' (zonder tweede kans)'), async t => {
    const w = await opzet(t, { boek: [], ...(p.begin || {}) }, (app, stap) => {
      if (kans) app.use(herkans.terugpunt);
      const m = p.maak(stap);
      app.post('/api/vooraf', async (req, res) => { if (p.vooraf) await p.vooraf(m); res.json({}); });
      // de route doet daarna nog iets, zodat beide verzoeken al hebben gekeken voor een van de twee vastlegt
      app.post('/api/neem', async (req, res) => { const uit = await p.neem(m, req.body.n); await duurt(5); res.status(uit.status || 200).json(uit); });
    });
    assert.equal((await w.post('/api/vooraf', {})).status, 200);
    w.motor.traag = 10;
    const uit = await Promise.all([1, 2].map(n => w.post('/api/neem', { n })));
    assert.equal(p.stand(w.bewaard), 1, JSON.stringify(uit));
    // twee uitnodigingen na elkaar mogen: de tweede vervangt de eerste. De andere geven er een.
    if (kans || !p.elk) assert.equal(uit.filter(r => p.goed(r.body)).length, p.elk ? 2 : 1, JSON.stringify(uit));
    // wie na de botsing opnieuw begon, deed zijn eigen werk er nog bij: beide opwaarderingen staan op de ene band
    if (kans && p.som) assert.equal(p.saldo(w.bewaard), p.som, JSON.stringify(uit));
  });
