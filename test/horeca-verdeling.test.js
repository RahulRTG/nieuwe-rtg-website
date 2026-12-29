/* RTG Horeca: DE VERDELING -- wie betaalt welk deel van één rekening.

   Deze rekensom stond in kern/gast/ en was daardoor alleen bereikbaar voor wie
   zelf de QR scande. De bediening had één knop: door drieën. Nu staat hij in
   kern/horeca/verdeling.js en gebruiken beide deuren hem.

   Wat hier bewezen wordt:

   1. DE TWEE DEUREN GEVEN HETZELFDE ANTWOORD. Dezelfde rekening, dezelfde
      wijze, exact dezelfde delen -- ongeacht of de gast of de bediening het
      doet. Dat is de hele reden van de verhuizing; zonder deze toets is het
      alleen een bestand dat verplaatst is.
   2. DE SOM IS HEILIG. 10,00 door drie is 3,34 + 3,33 + 3,33, en elke wijze
      telt exact op tot wat er te betalen is.
   3. EEN VERDELING DIE NIET OPTELT WORDT GEWEIGERD, met het getal erbij, en er
      verandert niets.
   4. PER PRODUCT betaalt ieder wat op zijn naam staat; de fles voor de tafel
      gaat gelijk over iedereen, en korting en fooi gaan evenredig mee in plaats
      van bij één iemand te blijven hangen.
   5. HET SPOOR DRAAGT WIE HET DEED. Een verdeling van de bediening staat op
      haar naam en niet als "gast" -- anders is achteraf niet na te gaan wie wat
      heeft afgesproken.
   6. VERDELEN IS GEEN SPLITSEN. Er komt geen tweede rekening bij.

   Draai: node --experimental-sqlite --test test/horeca-verdeling.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer } = require('./helper');
const { registreerGratis } = require('../scripts/lib/gratisaccount');

let BASE, child, tok;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-verdeling-'));
/* De gast aan tafel heeft een gratis account (eigenaarsbesluit 19 oktober 2026):
   de QR is een extra sleutel bij de sessie, nooit een vervanging. Een /api/gast-
   aanroep zonder eigen token reist met dat account mee; een expliciete null is
   een aanroep zonder account. */
const gastLeden = new Map();
async function api(pad, body, token) {
  if (token === undefined && String(pad).startsWith('/api/gast/')) {
    if (!gastLeden.has(BASE)) gastLeden.set(BASE, await registreerGratis(BASE));
    token = (gastLeden.get(BASE) || {}).token;
  }
  return apiKaal(pad, body, token);
}
const apiKaal = (pad, body, token) => fetch(BASE + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {})
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const H = (pad, body) => api(pad, body, tok);

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '' } }));
  const roster = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const mgr = roster.staff.find(x => x.role === 'manager') || roster.staff[0];
  tok = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: mgr.id, pin: '1234' })).body.token;
  assert.ok(tok, 'de zaak-inlog werkt');
});
test.after(() => {
  if (child) try { child.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

/* Een tafel met stoelen en regels. `voor` is het stoelnummer of null (tafel). */
async function tafel(naam, stoelen, regels) {
  const r = (await H('/api/supplier/horeca/rekening/open', { kanaal: 'tafel', tafel: naam, gasten: stoelen.length })).body.rekening;
  for (const s of stoelen) await H('/api/supplier/horeca/gezelschap/stoel', { rekeningId: r.id, handle: s });
  for (const x of (regels || [])) {
    const regel = (await H('/api/supplier/horeca/rekening/regel', { rekeningId: r.id, naam: x.naam, prijs: x.prijs,
      aantal: x.aantal || 1, gang: 1, station: 'koud' })).body.regel;
    if (x.voor) await H('/api/supplier/horeca/rekening/regel/stoel', { rekeningId: r.id, regelId: regel.id, nr: x.voor });
  }
  return (await H('/api/supplier/horeca/rekening', { rekeningId: r.id })).body.rekening;
}

test('gelijk verdelen verliest geen cent: 10,00 door drie is 3,34 + 3,33 + 3,33', async () => {
  const r = await tafel('V1', ['A', 'B', 'C'], [{ naam: 'Deelgerecht', prijs: 10 }]);
  const v = (await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: r.id, wijze: 'gelijk' })).body;
  assert.equal(v.verdeling.teBetalen, 1000);
  assert.deepEqual(v.verdeling.delen.map(d => d.centen), [334, 333, 333]);
  assert.equal(v.verdeling.delen.reduce((t, d) => t + d.centen, 0), 1000);
  // en de namen staan erbij, want "nr 3 betaalt 3,33" laat de bediening zoeken
  assert.deepEqual(v.verdeling.delen.map(d => d.handle), ['A', 'B', 'C']);
});

test('per product betaalt ieder wat op zijn naam staat, en de tafel deelt de rest', async () => {
  const r = await tafel('V2', ['Anne', 'Sam'], [
    { naam: 'Entrecote', prijs: 46, voor: 1 },
    { naam: 'Zeebaars', prijs: 38, voor: 2 },
    { naam: 'Fles wijn', prijs: 42 }            // op niemands naam
  ]);
  const v = (await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: r.id, wijze: 'product' })).body;
  const bij = (naam) => v.verdeling.delen.find(d => d.handle === naam).centen;
  // 46 + 21 = 67 en 38 + 21 = 59, samen 126
  assert.equal(bij('Anne'), 6700);
  assert.equal(bij('Sam'), 5900);
  assert.equal(v.verdeling.delen.reduce((t, d) => t + d.centen, 0), 12600);
  assert.equal(v.verdeling.teBetalen, 12600);
});

test('korting en fooi gaan evenredig mee, niet bij een van de twee hangen', async () => {
  const r = await tafel('V3', ['Anne', 'Sam'], [
    { naam: 'Duur', prijs: 60, voor: 1 },
    { naam: 'Goedkoop', prijs: 40, voor: 2 }
  ]);
  // korting vraagt altijd een reden; die hoort bij het bedrag te staan
  const k = await H('/api/supplier/horeca/korting', { rekeningId: r.id, procent: 10, reden: 'stamgast' });
  assert.equal(k.status, 200, 'de korting gaat erop: ' + JSON.stringify(k.body).slice(0, 120));
  const v = (await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: r.id, wijze: 'product' })).body;
  const bij = (naam) => v.verdeling.delen.find(d => d.handle === naam).centen;
  assert.equal(v.verdeling.teBetalen, 9000, 'de rekening is 90 euro na korting');
  assert.equal(bij('Anne'), 5400, '60% van 90');
  assert.equal(bij('Sam'), 3600, '40% van 90');
  assert.equal(bij('Anne') + bij('Sam'), 9000);
});

test('een verdeling die niet optelt wordt geweigerd, met het getal erbij', async () => {
  const r = await tafel('V4', ['A', 'B'], [{ naam: 'Iets', prijs: 50 }]);
  const mis = await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: r.id, wijze: 'persoon',
    delen: [{ nr: 1, centen: 2000 }, { nr: 2, centen: 2000 }] });
  assert.equal(mis.status, 409);
  assert.match(mis.body.error, /40[.,]00/, 'het genoemde bedrag staat erin');
  assert.match(mis.body.error, /50[.,]00/, 'en waar het op had moeten uitkomen');
  assert.match(mis.body.error, /niets gewijzigd/);
  const na = (await H('/api/supplier/horeca/rekening', { rekeningId: r.id })).body.rekening;
  assert.ok(!na.verdeling, 'en er staat inderdaad geen verdeling op');
});

test('percentages moeten op honderd uitkomen', async () => {
  const r = await tafel('V5', ['A', 'B'], [{ naam: 'Iets', prijs: 50 }]);
  const mis = await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: r.id, wijze: 'percentage',
    delen: [{ nr: 1, procent: 60 }, { nr: 2, procent: 30 }] });
  assert.equal(mis.status, 400);
  assert.match(mis.body.error, /90%/);

  const goed = (await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: r.id, wijze: 'percentage',
    delen: [{ nr: 1, procent: 60 }, { nr: 2, procent: 40 }] })).body;
  assert.deepEqual(goed.verdeling.delen.map(d => d.centen), [3000, 2000]);
});

test('een tafel zonder stoelen krijgt een reden die zegt wat er moet gebeuren', async () => {
  const r = await tafel('V6', [], [{ naam: 'Iets', prijs: 20 }]);
  const mis = await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: r.id, wijze: 'gelijk' });
  assert.equal(mis.status, 409);
  assert.match(mis.body.error, /niemand op deze rekening/);
});

test('verdelen is geen splitsen: er komt geen tweede rekening bij', async () => {
  const voor = (await H('/api/supplier/horeca/rekeningen', { status: 'open' })).body.rekeningen.length;
  const r = await tafel('V7', ['A', 'B'], [{ naam: 'Iets', prijs: 30 }]);
  await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: r.id, wijze: 'gelijk' });
  const na = (await H('/api/supplier/horeca/rekeningen', { status: 'open' })).body.rekeningen;
  assert.equal(na.length, voor + 1, 'alleen de tafel zelf is erbij gekomen');
  assert.ok(na.find(x => x.tafel === 'V7'), 'en die staat er nog gewoon');
});

test('het spoor draagt wie het deed: de bediening is geen "gast"', async () => {
  const r = await tafel('V8', ['A', 'B'], [{ naam: 'Iets', prijs: 30 }]);
  await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: r.id, wijze: 'gelijk' });
  const na = (await H('/api/supplier/horeca/rekening', { rekeningId: r.id })).body.rekening;
  const regel = (na.audit || []).filter(x => x.wat === 'verdeling').pop();
  assert.ok(regel, 'er staat een auditregel voor de verdeling');
  assert.equal(regel.bron, 'zaak');
  assert.notEqual(regel.actor, 'gast', 'niet als gast geboekt');
  assert.ok(regel.actor && regel.actor.length > 1, 'maar met de naam van de medewerker: ' + regel.actor);
  assert.ok(na.verdeling.door, 'en de verdeling zelf draagt hem ook');
});

/* ---- DE KERN VAN DE VERHUIZING ---------------------------------------- */
test('de gastdeur en de zaaldeur geven exact dezelfde verdeling', async () => {
  // een tafel met een QR-gast erbij, zodat beide deuren op dezelfde rekening kijken
  const qr = (await H('/api/supplier/horeca/gast/qr', { tafel: 'V9' })).body;
  const noor = (await api('/api/gast/aanschuiven', { token: qr.token, naam: 'Noor' })).body;
  assert.ok(noor.sleutel, 'de gast schuift aan');
  const open = (await H('/api/supplier/horeca/rekeningen', { status: 'open' })).body.rekeningen.find(x => x.tafel === 'V9');
  await H('/api/supplier/horeca/gezelschap/stoel', { rekeningId: open.id, handle: 'Kim' });

  const regels = [
    { naam: 'Oesters', prijs: 24, voor: noor.deelnemer ? noor.deelnemer.nr : 1 },
    { naam: 'Tartaar', prijs: 26, voor: 2 },
    { naam: 'Fles wijn', prijs: 42 }
  ];
  for (const x of regels) {
    const regel = (await H('/api/supplier/horeca/rekening/regel', { rekeningId: open.id, naam: x.naam, prijs: x.prijs,
      aantal: 1, gang: 1, station: 'koud' })).body.regel;
    if (x.voor) await H('/api/supplier/horeca/rekening/regel/stoel', { rekeningId: open.id, regelId: regel.id, nr: x.voor });
  }

  for (const wijze of ['gelijk', 'product']) {
    const zaak = (await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: open.id, wijze: wijze })).body;
    const gast = (await api('/api/gast/verdeel', { sleutel: noor.sleutel, wijze: wijze })).body;
    /* De twee deuren geven hun antwoord in een andere VORM -- de gast krijgt
       het plat met "ben ik dit" erbij, de zaak genest met de hele rekening --
       maar de GETALLEN moeten identiek zijn. Alleen daar gaat deze toets over. */
    assert.ok(Array.isArray(gast.delen), 'de gastdeur antwoordt ook: ' + JSON.stringify(gast).slice(0, 140));
    assert.deepEqual(
      gast.delen.map(d => ({ nr: d.nr, centen: d.centen })),
      zaak.verdeling.delen.map(d => ({ nr: d.nr, centen: d.centen })),
      'wijze "' + wijze + '": dezelfde tafel hoort hetzelfde antwoord te geven, door welke deur je ook kijkt');
    assert.equal(gast.teBetalen, zaak.verdeling.teBetalen);
    assert.equal(gast.wijze, zaak.verdeling.wijze);
  }
});

for (const geval of [
  { naam: 'eigen product', tafel: 'V-DINER-EIGEN', verwijder: 'Anne gerecht', verwacht: [0, 1000],
    regels: [{ naam: 'Anne gerecht', prijs: 10, voor: 1 }, { naam: 'Sam gerecht', prijs: 10, voor: 2 }] },
  { naam: 'gedeeld product', tafel: 'V-DINER-GEDEELD', verwijder: 'Tafelgerecht', verwacht: [1000, 2000],
    regels: [{ naam: 'Anne gerecht', prijs: 10, voor: 1 }, { naam: 'Sam gerecht', prijs: 20, voor: 2 },
      { naam: 'Tafelgerecht', prijs: 6 }] }
]) {
  test('Diner: productverdeling na correctie van een ' + geval.naam + ' belast de juiste gast', async () => {
    const r = await tafel(geval.tafel, ['Anne', 'Sam'], geval.regels);
    const teCorrigeren = r.regels.find(x => x.naam === geval.verwijder);
    assert.ok(teCorrigeren, 'het te corrigeren product staat op de bestaande rekening');
    const afspraak = await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: r.id, wijze: 'product' });
    assert.equal(afspraak.status, 200, JSON.stringify(afspraak.body));
    assert.ok(afspraak.body.rekening.verdeling, 'er staat vooraf een verdeling op de rekening');
    const correctie = await H('/api/supplier/horeca/rekening/regel/corrigeer', {
      rekeningId: r.id, regelId: teCorrigeren.id, grond: 'niet-gebracht', reden: 'Dit gerecht is niet geleverd'
    });
    assert.equal(correctie.status, 200, JSON.stringify(correctie.body));
    const na = correctie.body.rekening;
    assert.deepEqual(na.regels.map(x => x.id), r.regels.map(x => x.id), 'correctie bewaart alle oorspronkelijke regels');
    assert.ok(na.regels.find(x => x.id === teCorrigeren.id).gecorrigeerd);
    const verwachtTotaal = geval.verwacht.reduce((n, bedrag) => n + bedrag, 0);
    assert.equal(na.totalen.teBetalen, verwachtTotaal, 'de bestaande horecasom telt het gecorrigeerde product nul');
    assert.equal(na.verdeling, null, 'het correctieantwoord toont geen verouderde afspraak');
    const ongeldig = await H('/api/supplier/horeca/rekening', { rekeningId: r.id });
    assert.equal(ongeldig.status, 200);
    assert.equal(ongeldig.body.rekening.verdeling, null, 'ook de opgeslagen rekening heeft geen verouderde afspraak');

    const uit = await H('/api/supplier/horeca/rekening/verdeel', { rekeningId: r.id, wijze: 'product' });
    assert.equal(uit.status, 200, JSON.stringify(uit.body));
    assert.deepEqual(uit.body.verdeling.delen.map(d => ({ handle: d.handle, centen: d.centen })),
      ['Anne', 'Sam'].map((handle, i) => ({ handle, centen: geval.verwacht[i] })),
      'een kloppende totaalsom mag niet verbergen dat de verkeerde gast betaalt');
    assert.equal(uit.body.verdeling.teBetalen, na.totalen.teBetalen);
    assert.equal(uit.body.verdeling.delen.reduce((n, d) => n + d.centen, 0), na.totalen.teBetalen);
    const bewaard = await H('/api/supplier/horeca/rekening', { rekeningId: r.id });
    assert.equal(bewaard.status, 200);
    assert.equal(bewaard.body.rekening.id, r.id);
    assert.deepEqual(bewaard.body.rekening.betalingen, [], 'verdelen verplaatst geen geld');
  });
}

test('Diner-betaalselectie: regelbedragen delen korting en fooi centexact zonder gecorrigeerde nulregel', () => {
  const horeca = require('../server/kern/horeca')({ db: { data: {} }, crypto: require('node:crypto') });
  const verdeling = require('../server/kern/horeca/verdeling')({ horeca });
  const rekening = { status: 'open', deelnemers: [{ nr: 1 }, { nr: 2 }, { nr: 3 }],
    regels: [
      { id: 'oud', centen: 500, aantal: 1, gecorrigeerd: true },
      { id: 'a', centen: 333, aantal: 1, gastNr: 1 },
      { id: 'b', centen: 333, aantal: 1, gastNr: 2 },
      { id: 'c', centen: 334, aantal: 1, gastNr: 3 }
    ], kortingen: [{ procent: 10 }], fooiCenten: 101, betalingen: [] };
  const voor = JSON.stringify(rekening), regels = verdeling.berekenRegels(rekening);
  assert.deepEqual(regels.delen, [{ regelId: 'a', centen: 334 }, { regelId: 'b', centen: 333 },
    { regelId: 'c', centen: 334 }]);
  assert.equal(regels.basis.teBetalen, 1001);
  assert.equal(regels.delen.reduce((s, d) => s + d.centen, 0), horeca.totaal(rekening).teBetalen);
  assert.deepEqual(regels.delen.map(d => d.centen),
    verdeling.bereken(rekening, { wijze: 'product' }).verdeling.delen.map(d => d.centen),
    'een product per stoel gebruikt precies dezelfde rekensom');
  assert.equal(regels.basis.regels[0].centen, 0, 'correctie blijft in de basis staan en krijgt geen restcent');
  assert.equal(JSON.stringify(rekening), voor, 'de regelprojectie schrijft niets');
});
