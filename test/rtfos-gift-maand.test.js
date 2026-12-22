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
const { maakMaandgiftHaak, volgendePas } = require('../server/kern/maandgift-haak');

function bouw({ payAntwoord } = {}) {
  const db = { data: { contracten: [] } };
  const ctx = require('../server/kern/rtfos/basis')({ db, save: () => {}, crypto: require('crypto'),
    boardroomWie: () => null, magBoardroom: () => false });
  Object.assign(ctx, { db, save: () => {}, crypto: require('crypto') });
  const geboekt = [];
  ctx.pay = { MAX_CENTEN: 500000, partnerIn: async (b) => { geboekt.push(b);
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
/* Een getekend contract zoals kern/commercie/contract/abonnement.js het leest. */
const contract = (frequentie, startAt = '2026-01-10T00:00:00.000Z') => ({ id: 'C7', accountId: 7, automatischAbonnement: true,
  status: 'ACTIEF', startAt, verrekening: {}, aanbod: { frequentie, voorwaarden: { jaarVervolg: 'maand' },
    prijs: { btwProfiel: 'NL_HOOG', maand: { brutoCenten: 6500 }, jaar: { brutoCenten: 78000 } } } });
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

test('de voorproef zegt vooraf wat zetten daarna vastlegt, en legt zelf niets vast', () => {
  const { gift, db, ctx } = bouw(); lidMet(db, 7);
  const m = gift.maand.mijn('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  assert.equal(m.weg, 'pas');
  assert.deepEqual(m.steden, [{ id: 'S1', naam: 'Haarlem' }], 'een dichte stad stond in de keuzelijst');
  assert.equal((ctx.S().maandgiften || []).length, 0, 'lezen legde iets vast');
  assert.deepEqual(gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 }).zegt, m.voorproef.zegt);
  assert.equal(gift.maand.mijn('Lid', { euro: 9, stad: 'S1' }, { accountId: 7 }).status, 400);
  assert.equal(gift.maand.mijn('Los', {}, { accountId: 8 }).weg, 'machtiging');
});

test('loopt de pas af, dan zegt het overzicht dat er niets meer gaat', () => {
  const { gift, db } = bouw(); lidMet(db, 7);
  gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  assert.equal(gift.maand.mijn('Lid', {}, { accountId: 7 }).letOp, null);
  db.data.contracten[0].status = 'BEEINDIGD';
  assert.match(gift.maand.mijn('Lid', {}, { accountId: 7 }).letOp, /geen lopende pas/);
});

test('staan losse giften dicht, dan is er geen maandgift te zetten', () => {
  const { gift, db } = bouw(); lidMet(db, 7);
  gift.standZet({ vormen: ['periodiek'] }, 'eigenaar');
  assert.equal(gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 }).status, 409);
  assert.equal(gift.standZet({ vormen: [] }, 'eigenaar').status, 409, 'een open stand bleef zonder vorm achter');
  assert.deepEqual(gift.stand().vormen, ['periodiek']);
});

test('een stad die dichtgaat ontvangt niets meer, en een storing lekt geen foutmelding', async () => {
  const { gift, db, ctx, geboekt } = bouw({ payAntwoord: () => { throw new Error('ECONNREFUSED 10.0.0.5'); } });
  lidMet(db, 7);
  gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  const stuk = await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 1 });
  assert.equal(stuk.status, 'overgeslagen');
  assert.doesNotMatch(stuk.reden, /ECONN|10\.0/);
  ctx.S().steden[0].status = 'gesloten';
  const dicht = await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 2 });
  assert.match(dicht.reden, /stad/);
  assert.equal(geboekt.length, 1, 'er ging toch een boeking naar een dichte stad');
});

test('een overgeslagen termijn geeft het lid een bericht, een keer, en een gelukte geen', async () => {
  let saldo = false;
  const { gift, db } = bouw({ payAntwoord: (b) => (saldo ? { ok: true, centen: b.centen, kosten: 35 }
    : { status: 409, error: 'Onvoldoende saldo.' }) });
  lidMet(db, 7);
  gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  const post = [];
  const haak = maakMaandgiftHaak({ accounts: { getUserById: () => ({ codename: 'Lid' }) }, gift: () => gift,
    log: { warn: (...a) => assert.fail(a.join(' ')) }, meld: (k, n) => post.push([k, n]) });
  const ga = termijn => haak({ accountId: 7, contractId: 'C7', termijn });
  await ga(2);
  await ga(2);
  assert.equal(post.length, 1, 'dezelfde termijn gaf ' + post.length + ' berichten');
  assert.equal(post[0][0], 'user-7');
  assert.match(post[0][1].body, /€ 10,00.*Haarlem.*saldo.*niet in/);
  saldo = true;
  await ga(3);
  assert.equal(post.length, 1, 'een gelukte gift gaf ook een bericht');
});

test('het incassocontract: een echt ID, terug te vinden, en ook daarna wordt er niets geind', () => {
  const { gift, ctx, db } = bouw(); lidMet(db, 7);
  const incasso = require('../server/kern/rtfos/gift-incasso')(ctx);
  gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  gift.maand.zet('Los', Object.assign({ euro: 20, stad: 'S1' }, machtiging), { accountId: 8 });
  const leeg = incasso.overzicht();
  assert.equal(leeg.contract, null);
  assert.deepEqual([leeg.samenMetPas.aantal, leeg.machtigingen.aantal, leeg.machtigingen.perMaand], [1, 1, 20]);
  assert.ok(!JSON.stringify(leeg).includes('Jansen'), 'de naam op de rekening staat in het kantooroverzicht');
  const goed = { incassantId: 'DE98 ZZZ0 9999 9999 99', bank: 'Voorbeeldbank', kenmerk: 'INC-1', vanaf: '2027-01-01' };
  assert.equal(incasso.contractZet(Object.assign({}, goed, { incassantId: 'DE97ZZZ09999999999' }), 'baas').status, 400);
  assert.equal(incasso.contractZet(Object.assign({}, goed, { bank: '' }), 'baas').status, 400);
  assert.equal(incasso.contractZet(Object.assign({}, goed, { vanaf: 'straks' }), 'baas').status, 400);
  const r = incasso.contractZet(goed, 'baas');
  assert.equal(r.contract.incassantId, 'DE98ZZZ09999999999');
  assert.equal(r.geindNu, false);
  assert.ok(r.vraagt.some(v => /koppeling/.test(v)));
  assert.equal(incasso.contractZet({ contract: null }, 'baas').contract, null);
  assert.equal(incasso.contractZet({ contract: null }, 'baas').status, 404);
});

test('een losse gift kan zich via de route niet als maandgift voordoen', async () => {
  const { gift, ctx } = bouw();
  await gift.bevestig({ codenaam: 'Lid', euro: 10, stad: 'S1', maandgift: true });
  assert.equal(ctx.S().bronnen[0].soort, 'donatie');
});

test('de haak gooit niet: de pasbetaling loopt hier nooit op stuk', async () => {
  const fouten = [];
  const log = { warn: (...a) => fouten.push(a.join(' ')) };
  const kapot = { maand: { naPasbetaling: async () => { throw new Error('stuk'); } } };
  const accounts = { getUserById: () => ({ codename: 'Lid' }) };
  const haak = maakMaandgiftHaak({ contractVan: () => null, accounts, gift: () => kapot, log });
  await haak({ accountId: 7, contractId: 'C7', termijn: 2 });
  assert.ok(fouten.some(f => /stuk/.test(f)));
  const zonder = maakMaandgiftHaak({ accounts, gift: () => null, log });
  await zonder({ accountId: 7 });
});

test('de afwikkeling geeft haar eigen uitkomst terug, en de gift volgt alleen na een geslaagde', async () => {
  const { maakPasAfgewikkeld, lopendePas } = require('../server/kern/maandgift-haak');
  const gezien = [];
  let uitkomst = { ok: false, status: 'WACHT_OP_KLANT' };
  const kern = {
    aanmeldingen: { automatisch: { afgewikkeld: async () => uitkomst },
      contracten: { vind: () => contract('jaar'),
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

test('te weinig saldo laadt NIET bij: de echte zaakbetaling, zonder bank en zonder kaart', async () => {
  const bijgeladen = [];
  const boekAsync = async () => ({ status: 402, error: 'Onvoldoende saldo.' });
  const betaalMetDekking = require('../server/kern/pay/dekking')({ boekAsync, reserveerSleutel: () => null,
    zorgSaldo: async (x) => { bijgeladen.push(x); return { ok: true, bijgeladen: x.centen }; } });
  const { partnerIn } = require('../server/kern/pay/partner')({ save() {}, rekLid: x => 'lid:' + x, rekPartner: x => 'zaak:' + x,
    saldoVan: () => 0, metIdem: (_k, _v, fn) => fn(), boekAsync, betaalMetDekking, betaaldienstKosten: () => 0,
    grootboek: () => [], MIN_CENTEN: 1, MAX_CENTEN: 500000, fees: {}, opdrachten: { registreerTeruggang() {} } });
  const { gift, db } = bouw({ payAntwoord: partnerIn }); lidMet(db, 7);
  gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  const r = await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 2 });
  assert.equal(r.status, 'overgeslagen');
  assert.match(r.reden, /saldo/i);
  assert.equal(bijgeladen.length, 0, 'de maandgift laadde de wallet bij');
  await gift.bevestig({ codenaam: 'Lid', euro: 10 });
  assert.equal(bijgeladen.length, 1, 'een losse gift met een druk op de knop laadt wel bij');
});

test('een ander bedrag tussen een afwikkeling en haar herhaling geeft niet nog eens', async () => {
  const { gift, db, geboekt } = bouw(); lidMet(db, 7);
  gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 3 });
  gift.maand.zet('Lid', { euro: 15, stad: 'S1' }, { accountId: 7 });
  assert.equal((await gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 3 })).herhaald, true);
  assert.equal(geboekt.length, 1);
});

test('twee passen geven een keer per maand, en een jaartermijn trekt de gedekte maand eraf', async () => {
  const { gift, db, geboekt } = bouw(); lidMet(db, 7);
  gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  const na = (contractId, termijn, van, tot, maanden = 1) => gift.maand.naPasbetaling('Lid',
    { contractId, termijn, maanden, van: van + 'T00:00:00.000Z', tot: tot + 'T00:00:00.000Z' });
  await na('A', 1, '2026-01-01', '2026-02-01');
  assert.equal((await na('B', 1, '2026-01-15', '2026-02-15')).gedekt, true);
  await na('A', 2, '2026-02-01', '2026-03-01');
  assert.deepEqual(geboekt.map(g => g.centen), [1000, 1000]);
  await na('J', 1, '2026-02-10', '2027-02-10', 12);
  assert.equal(geboekt[2].centen, 11000, 'de al gegeven maand ging nog eens mee');
  assert.equal((await na('A', 3, '2026-03-01', '2026-04-01')).gedekt, true);
});

test('wijzigt de afspraak tijdens de boeking, dan staat de uitkomst bij de afspraak die gaf', async () => {
  let los; const wacht = new Promise(r => { los = r; });
  const { gift, ctx, db } = bouw({ payAntwoord: async b => { await wacht; return { ok: true, centen: b.centen, kosten: 0 }; } });
  lidMet(db, 7);
  gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  const bezig = gift.maand.naPasbetaling('Lid', { contractId: 'C7', termijn: 1 });
  gift.maand.stop('Lid');
  ctx.S().maandgiften = JSON.parse(JSON.stringify(ctx.S().maandgiften));
  los(); await bezig;
  assert.equal(ctx.S().maandgiften[0].termijnen[0].status, 'gegeven', 'de uitkomst landde in een dode kopie');
});

test('er is een maximum, afgeleid van het plafond per boeking', () => {
  const { gift, db } = bouw(); lidMet(db, 7);
  assert.equal(gift.maand.mijn('Lid', {}, { accountId: 7 }).maximum, 416);
  const r = gift.maand.zet('Lid', { euro: 417, stad: 'S1' }, { accountId: 7 });
  assert.equal(r.status, 400);
  assert.match(r.error, /ten hoogste € 416,00/);
});

test('wie een jaar vooruit betaalde, leest wanneer de gift begint', () => {
  const { gift, db, ctx } = bouw(); lidMet(db, 7);
  const start = new Date(Date.now() - 60 * 24 * 3600e3).toISOString();
  const kern = { aanmeldingen: { contracten: { rij: () => [contract('jaar', start)] } } };
  ctx.volgendePas = volgendePas(kern);
  const op = ctx.volgendePas(7);
  assert.ok(Date.parse(op) - Date.now() > 270 * 24 * 3600e3, 'het jaar was al betaald: ' + op);
  assert.equal(ctx.volgendePas(8), null);
  const zegt = gift.maand.mijn('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 }).voorproef.zegt.join(' ');
  assert.ok(zegt.includes(op.slice(0, 10).split('-').reverse().join('-')), zegt);
  assert.match(zegt, /voor die tijd geef je niets/);
  assert.match(zegt, /laden je saldo er niet voor bij/);
});

test('de haak wacht op de gift en geeft de periode van de termijn mee', async () => {
  const gezien = []; let boekAf, terug = false;
  const boeking = new Promise(r => { boekAf = r; });
  const gift = { maand: { naPasbetaling: async (_w, o) => { gezien.push(o); await boeking; } } };
  const haak = maakMaandgiftHaak({ accounts: { getUserById: () => ({ codename: 'Lid' }) }, gift, contractVan: () => contract('jaar'),
    log: { warn: (...a) => assert.fail(a.join(' ')) } });
  const loopt = haak({ accountId: 7, contractId: 'C7', termijn: 1 }).then(() => { terug = true; });
  await new Promise(setImmediate);
  assert.equal(gezien.length, 1);
  assert.equal(terug, false, 'de haak kwam terug terwijl de gift nog liep');
  boekAf(); await loopt;
  await haak({ accountId: 7, contractId: 'C7', termijn: 2 });
  assert.deepEqual(gezien.map(o => o.maanden), [12, 1]);
  assert.equal(gezien[1].van.slice(0, 10), '2027-01-10');
});

test('wissen: de afspraak stopt, de naam gaat eruit en het kenmerk telt door', () => {
  const { gift, ctx } = bouw();
  gift.maand.zet('Los', Object.assign({ euro: 20, stad: 'S1' }, machtiging), { accountId: 8 });
  assert.equal(gift.maand.vergeet('Los').gewist, 1);
  const over = JSON.stringify([ctx.S().maandgiften, ctx.S().audit]);
  assert.ok(!/Los|Jansen|1234/.test(over), over);
  assert.equal(gift.maand.mijn('Los', {}, { accountId: 8 }).maandgift, null);
  const r = gift.maand.zet('Ander', Object.assign({ euro: 20, stad: 'S1' }, machtiging), { accountId: 9 });
  assert.equal(r.maandgift.machtiging.kenmerk, 'RTF-M-00002');
});

test('dezelfde herhaalsleutel tekent geen tweede machtiging, en een ander bedrag eronder wordt geweigerd', () => {
  const { gift, ctx } = bouw();
  const b = Object.assign({ euro: 15, stad: 'S1' }, machtiging), sleutel = { accountId: 8, idemSleutel: 'k1' };
  const een = gift.maand.zet('Los', b, sleutel), twee = gift.maand.zet('Los', b, sleutel);
  assert.equal(twee.herhaald, true);
  assert.equal(twee.maandgift.machtiging.kenmerk, een.maandgift.machtiging.kenmerk);
  assert.equal(twee.maandgift.actief, true, 'de herhaling verving de eerste');
  assert.equal(twee.geindNu, false);
  assert.equal(ctx.S().maandgiften.length, 1);
  assert.equal(gift.maand.zet('Los', Object.assign({}, b, { euro: 20 }), sleutel).status, 409);
  assert.ok(!gift.maand.zet('Ander', b, sleutel).herhaald, 'de sleutel van een ander gaf zijn afspraak terug');
  const nieuw = gift.maand.zet('Los', b, { accountId: 8, idemSleutel: 'k2' });
  assert.equal(nieuw.vervangen, een.maandgift.id);
  const oud = gift.maand.zet('Los', b, sleutel);
  assert.equal(oud.maandgift.actief, false, 'een late herhaling wekte een vervangen afspraak');
  assert.match(oud.zegt[0], /loopt niet meer/);
});

test('nog eens stoppen met dezelfde sleutel is gelukt, en raakt een nieuwere maandgift niet', () => {
  const { gift, db } = bouw(); lidMet(db, 7);
  const zet = () => gift.maand.zet('Lid', { euro: 10, stad: 'S1' }, { accountId: 7 });
  const een = zet();
  assert.equal(gift.maand.stop('Lid', { idemSleutel: 's1' }).ok, true);
  const nog = gift.maand.stop('Lid', { idemSleutel: 's1' });
  assert.equal(nog.herhaald, true);
  assert.equal(nog.maandgift.id, een.maandgift.id);
  assert.equal(gift.maand.stop('Lid').status, 404);
  const twee = zet();
  gift.maand.stop('Lid', { idemSleutel: 's1' });
  assert.equal(gift.maand.mijn('Lid', {}, { accountId: 7 }).maandgift.id, twee.maandgift.id);
});
