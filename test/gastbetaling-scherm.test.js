/* DE BETAALKNOP VAN DE GAST, ZOALS HET SCHERM HEM INDRUKT (public/apps/bestellen.html, plaatsBestelling en
   startOnlineBetaling). Elke tik is twee vragen achter elkaar: eerst .../bestel, en alleen bij een goed antwoord
   .../betaling/start. test/gastbetaling-hervat.test.js bewijst de tweede vraag los; hier gaat het erom dat de gast
   er met zijn knop ook KOMT. Daarom een echte server met al haar poorten, en een herstart tussen twee tikken.

   De bank is een klein adres op 127.0.0.1 dat Mollie naspeelt. Zij onthoudt met welke sleutel er een betaling is
   gevraagd en geeft op dezelfde sleutel dezelfde betaling terug, zoals een bank dat doet.

   Draai los: node --test test/gastbetaling-scherm.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { startServer, stopNet, stopHard } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gastknop-'));
const bank = { vragen: [], opSleutel: new Map(), stand: new Map(), gedrag: 'open' };
let srv, bankdeur, ZAAK, ITEM, nr = 0;

/* gedrag: 'open' geeft een betaalpagina, 'stil' verbreekt de lijn zonder antwoord, 'traag' maakt de betaling
   wel maar antwoordt nooit (de server valt om terwijl zij belt). */
function bankAntwoordt(req, res) {
  let tekst = '';
  req.on('data', d => { tekst += d; });
  req.on('end', () => {
    const uit = p => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(p)); };
    if (req.method === 'GET') {
      const id = req.url.split('/').pop(), p = [...bank.opSleutel.values()].find(x => x.id === id);
      return uit(Object.assign({}, p, { status: bank.stand.get(id) || 'open' }));
    }
    const sleutel = req.headers['idempotency-key'];
    bank.vragen.push(sleutel);
    if (bank.gedrag === 'stil') return req.socket.destroy();
    if (!bank.opSleutel.has(sleutel)) {
      const id = 'tr_proef' + (bank.opSleutel.size + 1), vraag = JSON.parse(tekst);
      bank.opSleutel.set(sleutel, { id, status: 'open', amount: vraag.amount, metadata: vraag.metadata,
        _links: { checkout: { href: 'https://bank.voorbeeld/' + id } } });
    }
    if (bank.gedrag !== 'traag') uit(bank.opSleutel.get(sleutel));
  });
}

async function post(pad, body, token) {
  try {
    const r = await fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(body || {}),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
    return { status: r.status, body: await r.json().catch(() => ({})), poort: r.headers.get('x-rtg-herhaald') };
  } catch (e) { return { status: 0, body: {} }; } // de server viel om terwijl wij wachtten
}
const start = async () => { srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, NODE_ENV: 'test',
  MOLLIE_API_KEY: 'test_naspeelbank', MOLLIE_BASE_URL: 'http://127.0.0.1:' + bankdeur.address().port } }); };
const herstart = async () => { await stopNet(srv.child); await start(); };

async function lid() {
  const u = String(Date.now()).slice(-7) + String(++nr).padStart(2, '0');
  const reg = await post('/api/auth/register', { name: 'Knop ' + nr, email: 'knop' + u + '@voorbeeld.nl', phone: '06' + u.slice(-8),
    password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', pasApp: 'rtg' });
  assert.equal(reg.status, 200, JSON.stringify(reg.body).slice(0, 200));
  const g = await post('/api/gegevens/start', { soort: 'bezorging' }, reg.body.token);
  if (g.body.id) await post('/api/gegevens/zeg', { id: g.body.id, tekst: 'Damstraat 1, 1011AB Amsterdam' }, reg.body.token);
  return reg.body.token;
}
/* Een gast met een open bestelscherm. `tik()` is de knop: dezelfde twee vragen met dezelfde twee sleutels. */
async function scherm(kanaal, meer) {
  const gast = await lid(), idem = 'bestel-scherm-' + nr;
  const mand = { zaak: 'KIKUNOI', items: [{ itemId: ITEM.id, aantal: 2 }], idem, betalingWijze: 'online',
    ...(kanaal === 'bezorging' ? { adres: 'Damstraat 1', postcode: '1011AB' } : {}), ...meer };
  const s = { gast, idem, mand,
    bestel: extra => post(kanaal === 'bezorging' ? '/api/gast/bezorg/bestel' : '/api/gast/afhaal/bestel', { ...mand, ...extra }, gast),
    betaal: rekeningId => post('/api/gast/bezorg/betaling/start', { zaak: 'KIKUNOI', rekeningId, idem: 'betaling:' + idem, aanbieder: 'mollie' }, gast),
    async tik() {
      const bestel = await s.bestel();
      return { bestel, betaal: bestel.status === 200 ? await s.betaal(bestel.body.rekening.rekeningId) : null };
    },
    mijn: async () => (await post('/api/gast/bezorg/mijn', {}, gast)).body.bestellingen };
  return s;
}
function pagina({ bestel, betaal }) {
  if (!betaal) assert.fail('het scherm kwam niet bij de betaling: ' + bestel.status + ' ' + JSON.stringify(bestel.body).slice(0, 200));
  assert.equal(betaal.status, 200, JSON.stringify(betaal.body).slice(0, 200));
  return betaal.body.actie.url;
}
const gemaaktSinds = n => bank.opSleutel.size - n;
const korting = async () => (await post('/api/supplier/eten/instellingen', { actie: 'bewaar-korting', code: 'KNOP', procent: 10, maxGebruik: 1, perLid: 1 }, ZAAK))
  .body.kortingscodes.find(x => x.code === 'KNOP').gebruik;
const zone = open => post('/api/supplier/horeca/bezorg/zone', { open, zones: [
  { id: 'z1', naam: 'Centrum', postcodes: ['1011'], kosten: 3.5, minimum: 15, gratisVanaf: 40, minuten: 30 }] }, ZAAK);

test.before(async () => {
  bankdeur = http.createServer(bankAntwoordt);
  await new Promise(klaar => bankdeur.listen(0, '127.0.0.1', klaar));
  await start();
  const mgr = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).body.staff.find(x => x.role === 'manager');
  ZAAK = (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: mgr.id, pin: '1234' })).body.token;
  assert.equal((await zone(true)).status, 200);
  ITEM = (await post('/api/gast/bezorg/kaart', { zaak: 'KIKUNOI' }, await lid())).body.kaart
    .filter(x => !x.alcohol && !x.uitverkocht).sort((a, b) => b.centen - a.centen)[0];
  assert.ok(ITEM, 'de zaak heeft een gerecht');
});
test.after(async () => {
  await stopNet(srv && srv.child);
  bankdeur.closeAllConnections(); await new Promise(klaar => bankdeur.close(klaar));
  fs.rmSync(TMP, { recursive: true, force: true });
});

test('de bank gaf geen antwoord en de server herstartte: dezelfde knop opent alsnog die ene betaling', async () => {
  assert.equal(await korting(), 0);
  const halen = await scherm('afhaal', { kortingscode: 'KNOP' }), brengen = await scherm('bezorging'), n = bank.opSleutel.size;
  bank.gedrag = 'stil';
  for (const s of [halen, brengen]) {
    const een = await s.tik();
    assert.equal(een.bestel.status, 200, JSON.stringify(een.bestel.body).slice(0, 200));
    assert.equal(een.betaal.status, 502); assert.equal(een.betaal.body.code, 'uitkomst-onbekend');
  }
  bank.gedrag = 'open';
  assert.equal(await korting(), 1, 'de promotiecode is op');
  await zone(false); // de zaak bezorgt intussen niet meer: dat keurt een nieuwe bestelling, geen herhaling
  await herstart();
  for (const s of [halen, brengen]) {
    const twee = await s.tik(), url = pagina(twee);
    assert.equal(twee.bestel.body.herhaald, true);
    assert.match(url, /^https:\/\/bank\.voorbeeld\/tr_proef/);
    assert.equal(pagina(await s.tik()), url, 'nog een tik opent dezelfde pagina');
    const mijn = await s.mijn();
    assert.equal(mijn.length, 1, 'er staat een bestelling');
    assert.equal(mijn[0].orderregels.filter(r => r.itemId === ITEM.id).length, 1, 'en het gerecht staat er een keer op');
  }
  assert.equal(gemaaktSinds(n), 2, 'een betaling per bestelling');
  assert.equal(await korting(), 1, 'een herhaling telt de promotiecode niet nog eens');
  await zone(true);
});

test('de server viel om terwijl zij de bank belde: dezelfde knop pakt die betaling weer op', async () => {
  const s = await scherm('afhaal'), n = bank.opSleutel.size;
  bank.gedrag = 'traag';
  let klaar = false;
  const weg = s.tik().finally(() => { klaar = true; });
  while (!klaar && gemaaktSinds(n) === 0) await new Promise(r => setTimeout(r, 25));
  assert.equal(gemaaktSinds(n), 1, 'de server belt de bank'); // zonder deze grens wacht de toets eeuwig op een bank die nooit gebeld wordt
  await stopHard(srv.child);
  assert.equal((await weg).betaal.status, 0);
  bank.gedrag = 'open';
  await start();
  assert.match(pagina(await s.tik()), /^https:\/\/bank\.voorbeeld\/tr_proef/);
  assert.equal(gemaaktSinds(n), 1, 'de bank kreeg twee keer dezelfde sleutel en maakte een betaling');
});

test('zolang er een betaling loopt komt er niets bij, en ter plekke betalen kan dan ook niet', async () => {
  const s = await scherm('afhaal'), n = bank.opSleutel.size, url = pagina(await s.tik());
  const nieuw = await s.bestel({ idem: s.idem + '-nieuw' });
  assert.equal(nieuw.status, 409); assert.equal(nieuw.body.code, 'betaling-loopt');
  const kas = await s.bestel({ betalingWijze: 'ontvangst' });
  assert.equal(kas.status, 409); assert.equal(kas.body.code, 'betaling-loopt');
  assert.equal((await s.mijn())[0].orderregels.length, 1);
  assert.equal(pagina(await s.tik()), url);
  assert.equal(gemaaktSinds(n), 1);
});

test('een sleutel van een ander lid, of van het andere kanaal, geeft nooit diens bestelling terug', async () => {
  const s = await scherm('afhaal'), ander = await scherm('afhaal');
  const zijn = (await s.bestel()).body.rekening;
  for (const vreemd of [() => ander.bestel({ idem: s.idem }),
    () => post('/api/gast/bezorg/bestel', { ...s.mand, adres: 'Damstraat 1', postcode: '1011AB' }, s.gast)]) {
    const r = await vreemd();
    assert.equal(r.status, 409, JSON.stringify(r.body).slice(0, 200));
    assert.equal(JSON.stringify(r.body).includes(zijn.rekeningId), false);
  }
  assert.deepEqual(await ander.mijn(), [], 'en er is voor de ander niets geopend');
  assert.equal((await s.mijn()).length, 1);
});

test('een geweigerde of verlopen betaling: dezelfde knop geeft meteen een nieuwe betaalpagina', async () => {
  for (const einde of ['failed', 'expired']) {
    const s = await scherm('afhaal'), n = bank.opSleutel.size, een = await s.tik(), url = pagina(een);
    bank.stand.set(url.split('/').pop(), einde);
    const stand = await post('/api/gast/bezorg/betaling/status', { betalingId: een.betaal.body.betaling.id }, s.gast);
    assert.match(stand.body.betaling.status, /^(GEWEIGERD|GEANNULEERD)$/);
    const twee = await s.tik();
    assert.notEqual(pagina(twee), url, einde + ': de oude pagina is dood');
    assert.equal(twee.betaal.poort, null, 'de route antwoordt zelf, en niet een bewaard antwoord');
    assert.equal(gemaaktSinds(n), 2);
  }
});

test('een betaalde bestelling: dezelfde knop plaatst niets nieuws en opent geen lege rekening', async () => {
  const s = await scherm('afhaal'), een = await s.tik();
  bank.stand.set(pagina(een).split('/').pop(), 'paid');
  await post('/api/gast/bezorg/betaling/status', { betalingId: een.betaal.body.betaling.id }, s.gast);
  await herstart();
  const twee = await s.tik();
  assert.equal(twee.bestel.body.rekening.rekeningId, een.bestel.body.rekening.rekeningId);
  assert.equal(twee.betaal.status, 409); assert.equal(twee.betaal.body.code, 'al-betaald');
  const mijn = await s.mijn();
  assert.equal(mijn.length, 1); assert.equal(mijn[0].openstaand, 0);
});

test('twee tikken op hetzelfde moment geven een betaling bij de bank', async () => {
  for (let i = 0; i < 3; i++) {
    const s = await scherm('afhaal'), n = bank.opSleutel.size, rek = (await s.bestel()).body.rekening.rekeningId;
    const beide = await Promise.all([s.betaal(rek), s.betaal(rek)]);
    const goed = beide.filter(r => r.status === 200);
    assert.ok(goed.length, JSON.stringify(beide.map(r => r.body)).slice(0, 300));
    assert.equal(new Set(goed.map(r => r.body.actie.url)).size, 1);
    assert.equal(gemaaktSinds(n), 1);
    assert.equal(pagina({ betaal: await s.betaal(rek) }), goed[0].body.actie.url, 'daarna opent de knop diezelfde pagina');
  }
});

const opHetBord = async rekeningId => JSON.stringify((await post('/api/supplier/horeca/keuken/bord', {}, ZAAK)).body).includes(rekeningId);

test('de kaart is geweigerd en de gast kiest voor betalen bij de zaak: dan krijgt de keuken de bestelling', async () => {
  const s = await scherm('afhaal'), een = await s.tik(), rek = een.bestel.body.rekening.rekeningId;
  assert.equal(await opHetBord(rek), false, 'zolang er online betaald wordt, wacht de keuken');
  bank.stand.set(pagina(een).split('/').pop(), 'failed');
  await post('/api/gast/bezorg/betaling/status', { betalingId: een.betaal.body.betaling.id }, s.gast);
  assert.equal(await opHetBord(rek), false);
  const kas = await s.bestel({ betalingWijze: 'ontvangst' });
  assert.equal(kas.status, 200, JSON.stringify(kas.body).slice(0, 200));
  assert.equal(await opHetBord(rek), true, 'het scherm zegt "Bevestigd", dus de keuken moet het weten');
  assert.equal((await s.bestel({ betalingWijze: 'ontvangst' })).status, 200);
  const mijn = await s.mijn();
  assert.equal(mijn.length, 1); assert.equal(mijn[0].orderregels.length, 1, 'en er is niets bijbesteld');
});

test('het tijdslot was net vol: dezelfde knop met een andere tijd maakt die bestelling af', async () => {
  assert.equal((await post('/api/supplier/horeca/bezorg/sloten', { sloten: { '18:00': 1, '18:30': 600 } }, ZAAK)).status, 200);
  for (const [kanaal, betalingWijze] of [['bezorging', 'ontvangst'], ['afhaal', 'ontvangst'], ['bezorging', 'online']]) {
    const s = await scherm(kanaal, { betalingWijze, tijd: '18:00' });
    for (let keer = 0; keer < 2; keer++) {
      const vol = await s.bestel();
      assert.equal(vol.status, 409, JSON.stringify(vol.body).slice(0, 200));
      assert.equal(vol.body.code, 'slot-vol'); assert.equal(vol.body.bestellingStaat, true);
    }
    const af = await s.bestel({ tijd: '18:30' });
    assert.equal(af.status, 200, JSON.stringify(af.body).slice(0, 200));
    const plek = kanaal === 'bezorging' ? 'bezorg' : 'afhaal';
    assert.equal(af.body[plek].tijd, '18:30');
    if (kanaal === 'bezorging') assert.equal(af.body.bezorg.adres, 'Damstraat 1', 'de bezorger weet waarheen');
    const mijn = await s.mijn();
    assert.equal(mijn.length, 1);
    assert.equal(mijn[0].orderregels.filter(r => r.itemId === ITEM.id).length, 1, 'het gerecht staat er een keer op');
    assert.equal(await opHetBord(af.body.rekening.rekeningId), betalingWijze === 'ontvangst');
    // en vanaf nu is het een gewone herhaling: er verschuift geen tijd meer en er gaat geen keukentijd meer af
    const weer = await s.bestel({ tijd: '18:00' });
    assert.equal(weer.status, 200); assert.equal(weer.body.herhaald, true);
    assert.equal((await s.mijn())[0][plek].tijd, '18:30');
  }
});
