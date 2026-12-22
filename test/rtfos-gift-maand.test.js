/* ============================================================================
   DE MAANDGIFT AAN DE LOKALE FOUNDATION (kern/rtfos/gift-maand.js).

   Besluit van 22 december 2026 (PRIJZEN.md par. 10.5): het lid kiest zelf een
   bedrag van ten minste 10 euro. Leden geven samen met hun pas, uit het RTG
   Pay-saldo; niet-leden tekenen een machtiging, en daarvan wordt (nog) niets
   geind. Wat deze toets vastlegt:

   1. De weg volgt uit een lopende getekende pas, niet uit het verzoek.
   2. Een gift gaat alleen na een bevestigde pasbetaling, een keer per termijn,
      langs gift-betalen.js -- met de stad als oormerk en als maandgift geboekt.
   3. Geen saldo is overslaan met een reden, geen schuld.
   4. De machtiging int niets en zegt dat; een tweede afspraak vervangt de eerste.
   5. Het scherm belooft geen aftrek en noemt de transactiekosten.

   Draai los: node --test test/rtfos-gift-maand.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const { maandenVan, maakMaandgiftHaak } = require('../server/kern/maandgift-haak');

function bouw({ payAntwoord } = {}) {
  const db = { data: { contracten: [] } };
  const ctx = require('../server/kern/rtfos/basis')({ db, save: () => {}, crypto: require('crypto'),
    boardroomWie: () => null, magBoardroom: () => false });
  Object.assign(ctx, { db, save: () => {}, crypto: require('crypto') });
  const geboekt = [];
  ctx.pay = { partnerIn: async (b) => { geboekt.push(b);
    return typeof payAntwoord === 'function' ? payAntwoord(b) : { ok: true, centen: b.centen, kosten: 35 }; } };
  ctx.S().steden.push({ id: 'S1', naam: 'Haarlem', status: 'actief' });
  ctx.S().steden.push({ id: 'S2', naam: 'Dicht', status: 'voorbereiding' });
  ctx.lopendePas = id => db.data.contracten.some(c => c.accountId === id && c.automatischAbonnement &&
    ['ACTIEF', 'OPZEGGEND'].includes(c.status));
  const gift = require('../server/kern/rtfos/gift')(ctx);
  ctx.bronUitGift = (x) => { const b = Object.assign({ id: 'B' + (ctx.S().bronnen.length + 1) }, x);
    ctx.S().bronnen.push(b); return b; };
  gift.standZet({ stand: 'open', ontvanger: { soort: 'wallet', code: 'RTF01' }, vormen: ['eenmalig'], anbi: 'onbekend' }, 'eigenaar');
  return { gift, ctx, db, geboekt };
}
const lidMet = (db, accountId) => db.data.contracten.push({ id: 'C' + accountId, accountId,
  automatischAbonnement: true, status: 'ACTIEF', aanbod: { frequentie: 'maand' } });
const machtiging = { houder: 'J. Jansen', ibanEinde: '1234', max: 50 };

test('de stand is open en de ontvanger staat', () => {
  const { gift } = bouw();
  assert.equal(gift.stand().stand, 'open');
});

test('minimaal 10 euro, en alleen een stad die open is', () => {
  const { gift, db } = bouw(); lidMet(db, 7);
  assert.equal(gift.maand.zet('Lid', { euro: 9.99, stad: 'S1' }, { accountId: 7 }).status, 400);
  assert.equal(gift.maand.zet('Lid', { euro: 10, stad: 'S2' }, { accountId: 7 }).status, 400);
  assert.equal(gift.maand.zet('Lid', { euro: 10, stad: 'NIEMAND' }, { accountId: 7 }).status, 400);
  assert.equal(gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 }).ok, true);
});

test('de weg volgt uit een lopende getekende pas, en niet uit het verzoek', () => {
  const { gift, db } = bouw(); lidMet(db, 7);
  assert.equal(gift.maand.zet('Lid', { euro: 15, stad: 'S1', weg: 'machtiging' }, { accountId: 7 }).maandgift.weg, 'pas');
  const los = gift.maand.zet('Los', Object.assign({ euro: 15, stad: 'S1', weg: 'pas' }, machtiging), { accountId: 8 });
  assert.equal(los.maandgift.weg, 'machtiging');
  db.data.contracten[0].status = 'BEEINDIGD';
  const ex = gift.maand.zet('Lid', Object.assign({ euro: 15, stad: 'S1' }, machtiging), { accountId: 7 });
  assert.equal(ex.maandgift.weg, 'machtiging', 'een beeindigde pas is geen lid meer');
});

test('na een bevestigde pasbetaling gaat de gift langs gift-betalen, met stad en als maandgift', async () => {
  const { gift, ctx, db, geboekt } = bouw(); lidMet(db, 7);
  gift.maand.zet('Lid', { euro: 12.5, stad: 'S1' }, { accountId: 7 });
  const r = await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 2, maanden: 1 });
  assert.equal(r.ok, true);
  assert.equal(geboekt.length, 1);
  assert.equal(geboekt[0].centen, 1250);
  assert.equal(geboekt[0].supplierCode, 'RTF01');
  assert.match(geboekt[0].oms, /^Maandgift RTFoundation/);
  const bron = ctx.S().bronnen[0];
  assert.equal(bron.stad, 'S1');
  assert.equal(bron.soort, 'maandelijkse_donatie');
});

test('een keer per pastermijn, ook als de afwikkeling herhaalt', async () => {
  const { gift, db, geboekt } = bouw(); lidMet(db, 7);
  gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 3 });
  const tweede = await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 3 });
  assert.equal(tweede.herhaald, true);
  assert.equal(geboekt.length, 1);
  await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 4 });
  assert.equal(geboekt.length, 2);
});

test('een jaartermijn geeft twaalf maanden in een keer, en dat komt uit het aanbod', async () => {
  assert.equal(maandenVan({ aanbod: { frequentie: 'maand' } }, 1), 1);
  assert.equal(maandenVan({ aanbod: { frequentie: 'jaar' } }, 1), 12);
  assert.equal(maandenVan({ aanbod: { frequentie: 'jaar', voorwaarden: { jaarVervolg: 'maand' } } }, 2), 1);
  const { gift, db, geboekt } = bouw(); lidMet(db, 7);
  gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 1, maanden: 12 });
  assert.equal(geboekt[0].centen, 12000);
});

test('geen saldo is overslaan met een reden, en er wordt niets ingehaald', async () => {
  let keer = 0;
  const { gift, db, geboekt } = bouw({ payAntwoord: (b) => (++keer === 1
    ? { status: 409, error: 'Onvoldoende saldo.' } : { ok: true, centen: b.centen, kosten: 35 }) });
  lidMet(db, 7);
  gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  const r = await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 2 });
  assert.equal(r.status, 'overgeslagen');
  assert.match(r.reden, /saldo/i);
  await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 3 });
  assert.equal(geboekt[1].centen, 1000, 'de volgende termijn haalt de overgeslagen maand niet in');
  const t = gift.maand.mijn('Lid').maandgift.termijnen;
  assert.deepEqual(t.map(x => x.status), ['overgeslagen', 'gegeven']);
});

test('een machtiging int niets, zegt dat, en weigert een maximum onder het maandbedrag', async () => {
  const { gift, geboekt } = bouw();
  const laag = gift.maand.zet('Los', Object.assign({ euro: 60, stad: 'S1' }, machtiging), { accountId: 8 });
  assert.equal(laag.status, 400);
  assert.equal(gift.maand.zet('Los', { euro: 20, stad: 'S1' }, { accountId: 8 }).status, 400, 'zonder machtiging geen afspraak');
  const r = gift.maand.zet('Los', Object.assign({ euro: 20, stad: 'S1', iban: 'NL91ABNA0417164300' }, machtiging), { accountId: 8 });
  assert.equal(r.ok, true);
  assert.equal(r.geindNu, false);
  assert.equal(r.maandgift.machtiging.ibanEinde, '1234');
  assert.ok(!JSON.stringify(r).includes('0417164300'), 'het volledige rekeningnummer wordt niet bewaard');
  assert.match(gift.maand.maandAankondiging('Los').tekst, /zou/);
  const p = await gift.maand.naPasbetaling('Los', { contractId: 'X', termijn: 1 });
  assert.equal(p.geen, true);
  assert.equal(geboekt.length, 0, 'een machtiging boekt niets');
});

test('een tweede afspraak vervangt de eerste, en stoppen trekt de machtiging in', () => {
  const { gift } = bouw();
  const een = gift.maand.zet('Los', Object.assign({ euro: 20, stad: 'S1' }, machtiging), { accountId: 8 });
  const twee = gift.maand.zet('Los', Object.assign({ euro: 25, stad: 'S1' }, machtiging), { accountId: 8 });
  assert.equal(twee.vervangen, een.maandgift.id);
  const s = gift.maand.stop('Los');
  assert.equal(s.ok, true);
  assert.equal(s.maandgift.machtiging.actief, false);
  assert.equal(gift.maand.mijn('Los').maandgift, null);
  assert.equal(gift.maand.stop('Los').status, 404);
});

test('het scherm belooft geen aftrek, noemt het vijfjaarsplan en de transactiekosten', () => {
  const { gift, db } = bouw(); lidMet(db, 7);
  const zegt = gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 }).zegt.join(' ');
  assert.match(zegt, /geen periodieke gift/);
  assert.match(zegt, /vijf jaar/);
  assert.match(zegt, /transactiekosten/i);
  assert.doesNotMatch(zegt, /is aftrekbaar|wel aftrekbaar|100%/i);
  assert.match(zegt, /€ 10,00/);
});

test('een losse gift kan zich via de route niet als maandgift voordoen', async () => {
  const { gift, ctx } = bouw();
  await gift.bevestig({ codenaam: 'Lid', euro: 10, stad: 'S1', maandgift: true });
  assert.equal(ctx.S().bronnen[0].soort, 'donatie');
});

test('de haak wacht niet en gooit niet: de pasbetaling loopt hier nooit op stuk', async () => {
  const fouten = [];
  const log = { warn: (...a) => fouten.push(a.join(' ')) };
  const kapot = { maand: { naPasbetaling: async () => { throw new Error('stuk'); } } };
  const accounts = { getUserById: () => ({ codename: 'Lid' }) };
  const haak = maakMaandgiftHaak({ contractVan: () => null, accounts, gift: () => kapot, log });
  assert.equal(haak({ accountId: 7, contractId: 'C7', termijn: 2 }), undefined);
  await new Promise(r => setImmediate(r));
  assert.ok(fouten.some(f => /stuk/.test(f)));
  const zonder = maakMaandgiftHaak({ accounts, gift: () => null, log });
  assert.doesNotThrow(() => zonder({ accountId: 7 }));
});

test('de afwikkeling geeft haar eigen uitkomst terug, en de gift volgt alleen na een geslaagde', async () => {
  const { maakPasAfgewikkeld, lopendePas } = require('../server/kern/maandgift-haak');
  const gezien = [];
  let uitkomst = { ok: false, status: 'WACHT_OP_KLANT' };
  const kern = {
    aanmeldingen: { automatisch: { afgewikkeld: async () => uitkomst },
      contracten: { vind: () => ({ aanbod: { frequentie: 'jaar' } }),
        rij: () => [{ accountId: 7, automatischAbonnement: true, status: 'OPZEGGEND' },
          { accountId: 9, automatischAbonnement: true, status: 'BEEINDIGD' }] } },
    rtfos: { gift: { maand: { naPasbetaling: async (wie, o) => { gezien.push([wie, o.maanden]); return { ok: true }; } } } }
  };
  const af = maakPasAfgewikkeld(kern, { accounts: { getUserById: () => ({ codename: 'Lid' }) }, log: console });
  assert.deepEqual(await af({ accountId: 7, contractId: 'C7', termijn: 1 }), uitkomst);
  assert.equal(gezien.length, 0, 'een termijn die nog wacht, gaf toch een gift');
  uitkomst = { ok: true };
  assert.deepEqual(await af({ accountId: 7, contractId: 'C7', termijn: 1 }), uitkomst);
  assert.deepEqual(gezien, [['Lid', 12]]);
  const pas = lopendePas(kern);
  assert.equal(pas(7), true);
  assert.equal(pas(9), false);
  assert.equal(pas(1), false);
});
