/* De factuur van RTG voor de commissie: een per maand, volledig, en nooit dubbel. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ontbreekt, VERKOPER } = require('../server/kern/commercie/commissiefactuur');
const { huis } = require('./lib/commissiehuis');

const GEGEVENS = { naam: 'Eetwinkel Z', adres: 'Dorpsstraat 1', plaats: '1234 AB Utrecht', btwNummer: 'NL123456789B01' };
const DEC = Date.parse('2026-12-01T09:00:00Z');
async function novembermetdrie(o = {}) {
  const w = huis({ pas: 'gratis', ...o });
  w.rijen = [121, 33.33, 12.1].map(price => w.bestel({ customerTier: 'guest', items: [{ price, qty: 1 }], total: price }));
  if (o.land && o.land !== 'NL') w.afspraak.zetAfspraakBtw('Z', o.profiel, 'Boardroom');
  await w.rek.verrekenCommissie();
  return w;
}
const cent = n => Math.round(n * 100);
const facturen = w => w.db.data.facturen || [];
const tekst = (w, f) => w.facturatie.pdf(f).toString('latin1');

test('pas na de maand komt er een factuur, en die sluit op de cent met wat is ingehouden', async () => {
  const w = await novembermetdrie();
  w.afspraak.zetFactuurgegevens('Z', GEGEVENS, 'Manager');
  assert.equal((await w.rek.factureerCommissie()).facturen, 0, 'november loopt nog');
  w.klok = DEC;
  assert.equal((await w.rek.factureerCommissie()).facturen, 1);
  assert.equal((await w.rek.factureerCommissie()).facturen, 0, 'de tweede ronde doet niets');
  const [f] = facturen(w), som = k => w.rijen.reduce((s, v) => s + v.verkoopcommissie[k], 0);
  assert.equal(facturen(w).length, 1);
  assert.deepEqual([cent(f.totaal), cent(f.btwBedrag), cent(f.subtotaal)], [som('inhoudingCenten'), som('btwCenten'), som('commissieCenten')]);
  assert.match(f.nummer, /^RTG-\d{4}-000001$/);
  assert.deepEqual([f.betaald, f.koper.supplierCode, f.regels.length], [true, 'Z', 3]);
  assert.equal(w.rijen[0].verkoopcommissie.factuur.nummer, f.nummer);
  assert.deepEqual(w.seinen, [['Z', '2026-11']]);
});

test('op de pdf staan de gegevens die op een factuur horen', async () => {
  const w = await novembermetdrie();
  w.afspraak.zetFactuurgegevens('Z', GEGEVENS, 'Manager'); w.klok = DEC; await w.rek.factureerCommissie();
  const t = tekst(w, facturen(w)[0]);
  for (const stuk of ['Overhoeksplein 1', 'KvK 82273510', 'NL002291440B89', 'Eetwinkel Z', 'Dorpsstraat 1', '1234 AB Utrecht', 'NL123456789B01', 'commissie 2026-11', 'Betalen is niet nodig'])
    assert.ok(t.includes(stuk), stuk);
  assert.ok(!t.includes('bemiddelaar'), 'hier is RTG zelf de verkoper');
});

test('zonder factuurgegevens wacht de factuur, zichtbaar voor zaak en kantoor', async () => {
  const w = await novembermetdrie(); w.klok = DEC;
  assert.equal((await w.rek.factureerCommissie()).wachten, 1);
  assert.equal(facturen(w).length, 0);
  assert.equal(w.rek.wachtOp('Z'), 'factuurgegevens');
  assert.deepEqual(w.rek.commissieOpen().factuurWacht, [{ code: 'Z', op: 'factuurgegevens' }]);
  assert.equal(w.afspraak.zetFactuurgegevens('Z', { ...GEGEVENS, adres: '' }, 'Manager').status, 400);
  assert.equal(w.afspraak.zetFactuurgegevens('Z', { ...GEGEVENS, btwNummer: '12345' }, 'Manager').status, 400);
  assert.equal(w.afspraak.zetFactuurgegevens('Z', GEGEVENS, 'Manager').ok, true);
  assert.equal(w.rek.wachtOp('Z'), null);
  assert.equal((await w.rek.factureerCommissie()).facturen, 1);
});

test('verlegde btw vraagt het btw-nummer van de zaak en noemt de verlegging', async () => {
  const w = await novembermetdrie({ land: 'BE', profiel: 'eu-b2b-verlegd' }); w.klok = DEC;
  w.afspraak.zetFactuurgegevens('Z', { ...GEGEVENS, btwNummer: '' }, 'Manager');
  assert.equal(w.rek.wachtOp('Z'), 'btw-nummer');
  w.afspraak.zetFactuurgegevens('Z', { ...GEGEVENS, btwNummer: 'BE 0123.456.789' }, 'Manager');
  await w.rek.factureerCommissie();
  const [f] = facturen(w);
  assert.deepEqual([f.btwBedrag, f.commissie.vermelding, f.commissie.koper.btwNummer], [0, 'Btw verlegd', 'BE0123456789']);
  assert.ok(tekst(w, f).includes('Btw verlegd'));
});

test('een terugbetaalde verkoop geeft een creditnota over precies dat deel', async () => {
  const w = await novembermetdrie(); w.klok = DEC;
  w.afspraak.zetFactuurgegevens('Z', GEGEVENS, 'Manager'); await w.rek.factureerCommissie();
  const v = w.rijen[1]; v.refunded = true;
  for (const bedrag of [11.11, 33.33]) {
    v.terugbetaling = { bedrag };
    await w.rek.verrekenCommissie();
    assert.equal((await w.rek.factureerCommissie()).creditnotas, 1);
    assert.equal((await w.rek.factureerCommissie()).creditnotas, 0);
  }
  const credits = facturen(w).filter(f => f.documentSoort === 'creditnota'), bron = facturen(w).find(f => f.documentSoort !== 'creditnota');
  const c = v.verkoopcommissie;
  assert.equal(credits.reduce((s, f) => s - cent(f.totaal), 0), c.inhoudingCenten);
  assert.equal(credits.reduce((s, f) => s - cent(f.btwBedrag), 0), c.btwCenten);
  assert.equal(new Set(facturen(w).map(f => f.nummer)).size, 3, 'elk stuk een eigen nummer');
  assert.deepEqual(w.facturatie.afwikkeling(bron).saldoMinor, 0, 'er staat niets meer open naar een van beide kanten');
  assert.ok(tekst(w, credits[0]).includes('correctie op ' + bron.nummer));
});

test('een mislukte commit of een kwijt antwoord geeft nooit een tweede factuur', async () => {
  const w = await novembermetdrie(); w.klok = DEC; w.afspraak.zetFactuurgegevens('Z', GEGEVENS, 'Manager');
  w.factuurStuk = true; assert.equal((await w.rek.factureerCommissie()).mislukt, 1); assert.equal(facturen(w).length, 0);
  w.factuurStuk = false; w.factuurAntwoordKwijt = true; await w.rek.factureerCommissie();
  assert.equal(w.rijen[0].verkoopcommissie.factuur, undefined);
  w.factuurAntwoordKwijt = false;
  assert.equal((await w.rek.factureerCommissie()).facturen, 0, 'de bestaande wordt teruggevonden');
  assert.equal(facturen(w).length, 1);
  assert.equal(w.rijen[2].verkoopcommissie.factuur.nummer, facturen(w)[0].nummer);
});

test('meer dan zestig verkopen worden twee facturen, zonder er een te missen', async () => {
  const w = huis({ pas: 'gratis' });
  for (let i = 0; i < 61; i++) w.bestel();
  await w.rek.verrekenCommissie(); w.klok = DEC; w.afspraak.zetFactuurgegevens('Z', GEGEVENS, 'Manager');
  assert.equal((await w.rek.factureerCommissie()).facturen, 2);
  assert.equal(new Set(facturen(w).flatMap(f => f.commissie.verkopen)).size, 61);
});

test('welk gegeven ontbreekt hangt af van de btw-behandeling', () => {
  assert.equal(ontbreekt({}, 'nl-21'), 'factuurgegevens');
  assert.equal(ontbreekt({ factuurgegevens: { ...GEGEVENS, btwNummer: '' } }, 'nl-21'), null);
  assert.equal(ontbreekt({ factuurgegevens: { ...GEGEVENS, btwNummer: '' } }, 'eu-b2b-verlegd'), 'btw-nummer');
  assert.equal(VERKOPER, 'rtg:commissie');
});
