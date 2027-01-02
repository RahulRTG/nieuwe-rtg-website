/* EEN RETOUR AAN DE KASSA, MET HET BONNUMMER ERBIJ: de bon bepaalt de prijs en de factuur
   krijgt een creditnota. Zonder die creditnota droeg de zaak btw af over geld dat terug was.

   Draai los: node --test test/kassaretour-credit.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { huis } = require('./lib/commissiehuis');
const { startServer } = require('./helper');
const { maakVerrekening } = require('../server/kern/commercie/verrekening');
const { vindRetour, kiesFactuurregels } = require('../server/kern/kassa/retourbon');
const { bonregels } = require('../server/kern/kassa/bonregels');

const bon = extra => ({ id: 'b1', bon: 'AB12', method: 'contant', total: 27, // 30 min 10% korting
  items: [{ name: 'Wijn', qty: 1, price: 10 }, { name: 'Soep', qty: 2, price: 10 }], ...extra });
const BTW = { Wijn: 21, Soep: 9 };
const vraag = (lade, ...items) => vindRetour(lade, 'ab12', items.map(([name, qty]) => ({ name, qty, price: 999 })));

test('de bon bepaalt de prijs, na korting, en losse retouren worden samen nooit meer dan de verkoop', () => {
  const verkoop = bon({ total: 26.99 }), lade = [verkoop];
  let som = 0;
  for (let i = 0; i < 2; i++) {
    const r = vraag(lade, ['Soep', 1]);
    som += r.centen;
    lade.unshift({ id: 'r' + i, bon: 'ZZ', retour: true, total: -r.centen / 100, retourVan: { id: 'b1', regels: r.regels } });
  }
  const wijn = vraag(lade, ['Wijn', 1]);
  assert.equal(som + wijn.centen, 2699);
  assert.equal(vraag(lade, ['Soep', 1]).status, 409, 'er is niets meer over');
});

test('wat niet kan, zegt waarom', () => {
  assert.equal(vraag([], ['Soep', 1]).status, 404);
  assert.match(vraag([bon()], ['Taart', 1]).error, /staat niet op deze bon/);
  assert.match(vraag([bon()], ['Soep', 3]).error, /nog 2 terug/);
  assert.match(vraag([bon()], ['Soep', 2], ['Soep', 1]).error, /nog 2 terug/, 'twee regels van hetzelfde tellen samen');
  assert.match(vraag([bon({ method: 'tafel' })], ['Soep', 1]).error, /nog niet betaald/);
});

test('de bon van een hele tafel wijst naar de posten die zij sloot', () => {
  const lade = [{ id: 'c1', bon: 'AB12', items: null, total: 27, method: 'contant' },
    bon({ bon: 'QQ99', method: 'tafel', settled: true, afgerekendMet: 'c1' })];
  assert.equal(vraag(lade, ['Soep', 1]).bon.id, 'b1');
});

test('een bonnummer dat terugkomt: de nieuwste bon waar het artikel op staat', () => {
  const lade = [bon({ id: 'nieuw', items: [{ name: 'Taart', qty: 1, price: 27 }] }), bon()];
  assert.equal(vraag(lade, ['Soep', 1]).bon.id, 'b1');
  assert.equal(vraag(lade, ['Taart', 1]).bon.id, 'nieuw');
});

test('elk artikel gaat van zijn eigen factuurregel, en past het niet dan raadt niemand', () => {
  const ruimte = [{ bronRegel: 0, omschrijving: 'Wijn', resterendMinor: 900 }, { bronRegel: 1, omschrijving: 'Soep', resterendMinor: 1 }, { bronRegel: 2, omschrijving: 'Soep', resterendMinor: 1799 }];
  assert.deepEqual(kiesFactuurregels([{ naam: 'Soep', centen: 900 }], ruimte), [{ bronRegel: 1, bedragMinor: 1 }, { bronRegel: 2, bedragMinor: 899 }]);
  assert.equal(kiesFactuurregels([{ naam: 'Soep', centen: 1801 }], ruimte), null);
});

test('de factuur krijgt per retour een creditnota met de btw van dat artikel', async () => {
  const w = huis(), verkoop = bon();
  w.db.data.posSales = { Z: [verkoop] };
  await w.facturatie.boek({ soort: 'verkoop', verkoperCode: 'Z', verkoperNaam: 'Zaak', koper: { naam: 'Kasklant' }, ref: 'b1', methode: 'contant', betaald: true,
    regels: bonregels(verkoop.items, verkoop.total).map(r => ({ ...r, btw: BTW[r.omschrijving] })) });
  const v = maakVerrekening({ db: w.db, save() {}, nu: () => w.klok, facturatie: () => w.facturatie,
    prijsmeldingen: { lijst: () => [] }, rekLid: k => k, rekPartner: c => c, boekAsync: async () => ({ ok: true }) });
  const retour = (id, ...items) => {
    const r = vraag(w.db.data.posSales.Z, ...items);
    const s = { id, bon: 'R' + id, retour: true, total: -r.centen / 100, at: '2026-11-05T12:00:00.000Z', items: r.items,
      retourVan: { id: r.bon.id, bon: r.bon.bon, regels: r.regels }, creditnota: { stand: 'open' } };
    w.db.data.posSales.Z.unshift(s); return s;
  };
  const credits = () => w.db.data.facturen.filter(f => f.documentSoort === 'creditnota').map(f => [f.totaal, f.btwBedrag]);
  const een = retour('1', ['Soep', 1]);
  assert.deepEqual(await v.crediteerTerugbetaald(), { creditnotas: 1, wachten: 0, mislukt: 0 });
  assert.deepEqual(await v.crediteerTerugbetaald(), { creditnotas: 0, wachten: 0, mislukt: 0 });
  assert.deepEqual([credits(), een.creditnota.stand], [[[-9, -0.75]], 'klaar']);
  retour('2', ['Soep', 1], ['Wijn', 1]);
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 1);
  assert.equal(Math.round(w.db.data.facturen.reduce((s, f) => s + f.btwBedrag * 100, 0)), 0, 'alles terug, dus geen btw meer');
});

test('aan de kassa: de opgegeven prijs telt niet, en twee keer hetzelfde terug kan niet', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kasret-'));
  const { child, base } = await startServer({ env: { RTG_DATA_DIR: map, SMTP_URL: '' } });
  try {
    const roep = async (pad, body, token) => { const r = await fetch(base + pad, { method: 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } }); return { status: r.status, ...await r.json() }; };
    const staf = (await roep('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find(x => x.role !== 'manager');
    const { token } = await roep('/api/supplier/login', { code: 'KIKUNOI', staffId: staf.id, pin: '5678' });
    const { sale } = await roep('/api/supplier/pos/sale', { total: 9, method: 'contant', korting: { bedrag: 1, reden: 'vast' }, items: [{ name: 'Thee', qty: 1, price: 10 }] }, token);
    const terug = bonnr => roep('/api/supplier/kassa/retour', { bon: bonnr, reden: 'koud', items: [{ name: 'Thee', qty: 1, price: 50 }] }, token);
    const r = await terug(sale.bon);
    assert.equal(r.sale.total, -9);
    assert.match(r.melding, /creditnota/);
    assert.equal((await terug(sale.bon)).status, 409);
    assert.equal((await terug('NEE')).status, 404);
  } finally { try { child.kill('SIGKILL'); } catch (e) {} fs.rmSync(map, { recursive: true, force: true }); }
});
