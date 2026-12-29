/* AFREKENEN OP DE WINKELVLOER MET EEN BETAALCODE: EERST DE BON, DAN HET GELD (server/kern/retail/afrekenen.js).
   Een betaalcode wordt geind met een eigen vastlegging, halverwege het verzoek, en het verzoek zelf kan daarna nog
   botsen. Wat bij het geld hoort, moet er dus eerder staan dan het geld; en of er betaald is, weet de betaling zelf
   (server/kern/pay/kas-bezit.js).

   De hele keten is echt, van de route tot het grootboek en de factuur (./lib/winkelkassa.js). Gekeken wordt naar wat
   er in de DATABASE staat: een bon, een betaling, een factuur, en een stuk van de plank. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const winkel = require('./lib/winkelkassa');
const { context } = require('./lib/verzoekdeur');
const { LEASE_MS } = require('../server/kern/pay/kas-bezit');
require('../server/kern/retail/afrekenen'); require('../server/kern/retail/annulering');

const JURK = 'JURK-M', MIN = 60000;
const vanKobalt = ['lid:Kobalt', 4000];
/* Een verkoop, precies een keer: een bon die dicht is, een betaling, een factuur en een stuk minder. */
function eenVerkoop(k, wie = 'Kobalt') {
  const [bon] = k.bonnen();
  assert.deepEqual([k.bonnen().length, bon.total, bon.betaler, bon.betaling], [1, 40, wie, undefined]);
  assert.deepEqual([k.geld(), k.facturen(), k.voorraad()], [[['lid:' + wie, 4000]], [[bon.id, 40, wie]], 4]);
  return bon;
}
function geenVerkoop(k, tegen) {
  assert.deepEqual([k.geld(), k.facturen(), k.voorraad(), k.open()], [[], [], 5, 0]);
  assert.deepEqual(k.bonnen().map(b => b.total), tegen ? [-40, 40] : []);
}
const stil = async doe => { const echt = console.error, regels = []; console.error = (...a) => regels.push(a.join(' '));
  try { return [await doe(), regels.join('\n')]; } finally { console.error = echt; } };

for (const drager of ['code', 'qr']) test('betaald met een ' + drager + ': een bon met wie er betaalde, een factuur, een stuk minder, en de aankoop bij de klant', async t => {
  const k = await winkel(t);
  const r = await k.koop(await k[drager](), { klantKey: 'user-9' });
  assert.deepEqual([r.status, r.body.sale.betaler, r.body.sale.betaling], [200, 'Kobalt', undefined]);
  assert.equal(eenVerkoop(k).id, r.body.sale.id);
  assert.deepEqual([k.klant(), k.bewaard('retailApart')[0].status], [[[JURK, 40]], 'opgehaald']);
});

test('de bon ligt vast voordat er geld beweegt, ook wat er voor de klant apart lag', async t => {
  const k = await winkel(t);
  let gezien; k.stuk.tussen = i => { gezien = gezien || [k.voorraad(), k.open(), k.bewaard('retailApart')[0].status, i.identiteit.centen]; };
  await k.koop(await k.code(), { klantKey: 'user-9' });
  assert.deepEqual(gezien, [4, 1, 'opgehaald', 4000]);
});

test('verkopen drie kassa\'s tegelijk hetzelfde artikel, dan is er bij elke betaling een bon en een factuur', async t => {
  const k = await winkel(t);
  await k.zet(d => { d.paySaldi['lid:Bies'] = 20000; });
  const codes = [await k.code('Kobalt'), await k.code('Amber'), await k.code('Bies')];
  k.motor.traag = 30;
  const uit = await Promise.all(codes.map(c => k.koop(c)));
  const gelukt = uit.filter(r => r.status === 200).map(r => r.body.sale.id).sort();
  assert.ok(gelukt.length >= 1 && uit.every(r => [200, 409].includes(r.status)), JSON.stringify(uit.map(r => r.status)));
  assert.deepEqual([k.geld().length, k.voorraad(), k.open()], [gelukt.length, 5 - gelukt.length, 0], 'wie "laad opnieuw" kreeg, heeft niet betaald');
  assert.deepEqual(k.bonnen().map(b => b.id).sort(), gelukt);
  assert.deepEqual(k.facturen().map(f => f[0]).sort(), gelukt);
});

test('te weinig saldo: de bon draait terug, het stuk hangt er weer, bij de klant staat geen aankoop, en de code blijft van hem', async t => {
  const k = await winkel(t);
  await k.zet(d => { d.paySaldi['lid:Arm'] = 100; });
  const code = await k.code('Arm');
  const r = await k.koop(code, { klantKey: 'user-9' });
  assert.equal(r.status, 402);
  geenVerkoop(k, true);
  const [tegen, bon] = k.bonnen();
  assert.deepEqual([bon.geannuleerd.grond, tegen.vanBon === bon.id], ['betaling-mislukt', true]);
  assert.deepEqual([k.klant(), k.bewaard('retailApart')], [[], [{ id: 'r1', key: 'user-9', vsku: JURK, status: 'apart' }]], 'en wat voor hem apart lag, ligt weer apart');
  await k.zet(d => { d.paySaldi['lid:Arm'] = 5000; });
  assert.equal((await k.koop(code)).status, 200);
});

test('een code die niet deugt laat niets achter, ook geen bon met een tegenboeking', async t => {
  const k = await winkel(t);
  const klein = await k.code('Kobalt', 1000);
  const qr = await k.qr('Amber'); await k.code('Amber');   // een verse code verdringt de vorige
  const voor = k.motor.commits.length;
  const uit = []; for (const c of ['KC-BESTAAT-NIET', klein, qr, 'RTG1.verzonnen.token', undefined]) uit.push((await k.koop(c)).status);
  assert.deepEqual(uit, [404, 402, 404, 404, 404]);
  assert.deepEqual([k.motor.commits.length - voor, k.voorraad(), k.bonnen()], [0, 5, []]);
});

test('na het geld verandert alleen de bon nog: werk van een ander bij de winkels zet de verkoop niet om', async t => {
  const k = await winkel(t);
  let keer = 0; k.stuk.tussen = () => (keer++ ? null : k.zet(d => { d.suppliers[0].artikelen[0].price = 45; }));
  assert.equal((await k.koop(await k.code(), { klantKey: 'user-9' })).status, 200);
  eenVerkoop(k);
  assert.deepEqual([k.klant(), k.bewaard('suppliers')[0].artikelen[0].price], [[[JURK, 40]], 45]);
});

test('staat opladen even dicht, dan is dat een nee: later haalt dezelfde code alleen de nieuwe verkoop op', async t => {
  const k = await winkel(t);
  const code = await k.code();
  k.stuk.opladen = { status: 503, error: 'Nu even niet.', code: 'VRIJGAVE_DICHT', capability: 'geld.opwaarderen' };
  const r = await k.koop(code);
  assert.deepEqual([r.status, r.body.error], [503, 'Nu even niet.']);
  geenVerkoop(k, true);
  k.stuk.opladen = null; k.kas.klok.t += LEASE_MS * 2;
  const weer = await k.koop(code);
  assert.deepEqual([weer.status, k.geld(), k.voorraad(), k.facturen().length], [200, [vanKobalt], 4, 1]);
});

/* De laatste vastlegging van het verzoek mislukt: het geld is binnen, en de bon staat nog open. */
async function eindeMislukt(k, code, extra) {
  const geld = k.geld(), facturen = k.facturen();
  k.motor.faal = w => w.some(x => x.sleutel === 'posSales');
  const [r] = await stil(() => k.koop(code, extra));
  k.motor.faal = null;
  assert.deepEqual([r.status, k.open(), k.geld().length, k.facturen()], [503, 1, geld.length + 1, facturen]);
  for (let i = 0, open = false; i < 40 && !open; i++) { open = (await k.post('/api/supplier/retail')).status !== 503; if (!open) await new Promise(x => setTimeout(x, 50)); }
  return r;
}
const vraagt = (r, wanneer) => {
  assert.deepEqual([r.status, r.body.code], [409, 'AL_BETAALD']);
  assert.match(r.body.error, new RegExp('^Deze klant betaalde precies dit mandje ' + wanneer + ' al: € 40,00\\.$'));
};
/* Het antwoord valt weg: het grootboek boekte, en de kassa hoorde het niet. */
async function wegval(k, code, extra) {
  k.stuk.crash = true;
  const r = await k.koop(code, extra);
  assert.equal(r.status, 503); assert.match(r.body.error, /de bon staat open\. Reken zo precies hetzelfde opnieuw af; een nieuwe code van dezelfde klant mag ook/);
  assert.deepEqual([k.open(), k.geld(), k.voorraad(), k.facturen()], [1, [vanKobalt], 4, []]);
  assert.equal(JSON.stringify(k.bonnen()).includes(k.kas.kaal(code)), false, 'de code zelf staat niet op de bon');
}
for (const [wat, eerst, dan] of [
  ['dezelfde code', c => c, c => c],
  ['dezelfde code, anders getypt', c => c, c => ' ' + c.toLowerCase().replace(/-/g, ' ')]]) {
  test('geen antwoord: ' + wat + ' maakt DIE bon af', async t => {
    const k = await winkel(t), code = await k.code();
    await wegval(k, eerst(code), { klantKey: 'user-9' });
    const id = k.bonnen()[0].id;
    assert.equal((await k.post('/api/supplier/retail/bon', { saleId: id })).body.bon.betalingOpen, true);
    const bezig = await k.koop(dan(code));
    assert.deepEqual([bezig.status, k.open(), k.geld().length], [409, 1, 1], '"nog bezig" zegt niets over de eerste poging');
    k.kas.klok.t += LEASE_MS + 1000;
    const klaar = await k.koop(dan(code));
    assert.deepEqual([klaar.status, klaar.body.sale.id, klaar.body.herhaald], [200, id, undefined]);
    assert.equal(eenVerkoop(k).id, id);
    assert.deepEqual(k.klant(), [[JURK, 40]]);
    const nog = await k.koop(dan(code));   // en wie daarna nog eens tikt, ziet dezelfde verkoop
    assert.deepEqual([nog.status, nog.body.sale.id, nog.body.herhaald], [200, id, true]);
    eenVerkoop(k);
  });
}
test('geen antwoord bij een ondertekende code: ook die maakt de bon af', async t => {
  const k = await winkel(t), qr = await k.qr();
  await wegval(k, qr);
  k.kas.klok.t += LEASE_MS + 1000;
  assert.equal((await k.koop(qr)).status, 200);
  eenVerkoop(k);
});
test('geen antwoord, en de klant maakt een nieuwe code voor hetzelfde mandje: hij betaalt niet twee keer', async t => {
  const k = await winkel(t);
  await wegval(k, await k.qr());
  const nieuw = await k.code();
  assert.equal((await k.koop(nieuw)).status, 409, 'zolang de eerste poging nog kan lopen, is het antwoord nee');
  k.kas.klok.t += LEASE_MS + 1000;
  assert.equal((await k.koop(nieuw)).status, 200);
  eenVerkoop(k);
  assert.ok(k.kas.kassa.kasStand(nieuw), 'en zijn nieuwe code is nog van hem');
});
for (const drager of ['code', 'qr']) test('de nieuwe ' + drager + ' die een open bon afmaakte, hoort daarna bij die bon', async t => {
  const k = await winkel(t), oud = await k[drager]();
  await wegval(k, oud);
  k.kas.klok.t += LEASE_MS + 1000;
  const nieuw = await k[drager](), af = await k.koop(nieuw);
  assert.deepEqual([af.status, af.body.herhaald], [200, undefined]);
  for (const code of [nieuw, oud]) { const r = await k.koop(code); assert.deepEqual([r.status, r.body.herhaald, r.body.sale.id], [200, true, af.body.sale.id]); }
  eenVerkoop(k);
});
test('de ronde sloot de bon al: met een nieuwe code betaalt de klant niet nog eens, tenzij het een tweede verkoop is', async t => {
  const k = await winkel(t);
  await wegval(k, await k.code());
  await k.later(12 * MIN); await k.ronde();
  eenVerkoop(k);
  const nieuw = await k.code();
  vraagt(await k.koop(nieuw), 'zojuist');
  await k.later(3 * MIN);
  vraagt(await k.koop(nieuw), '3 minuten geleden');
  eenVerkoop(k);
  assert.equal((await k.koop(await k.code('Amber'))).status, 200, 'een ander met hetzelfde mandje krijgt die vraag niet');
  assert.equal((await k.koop(await k.code(), { regels: [{ vsku: 'JURK-L', aantal: 1 }] })).status, 200, 'en hijzelf met een ander mandje ook niet');
  const tweede = await k.koop(await k.code(), { nogmaals: true });
  assert.deepEqual([tweede.status, tweede.body.herhaald, k.open()], [200, undefined, 0]);
  assert.deepEqual([k.geld().map(g => g[0]).sort(), k.facturen().length, k.voorraad()], [['lid:Amber', 'lid:Kobalt', 'lid:Kobalt', 'lid:Kobalt'], 4, 2]);
  await k.later(61 * MIN);
  assert.equal((await k.koop(await k.code())).status, 200, 'na een uur is het gewoon een nieuwe verkoop');
});
for (const drager of ['code', 'qr']) test('een ' + drager + ' die al gebruikt is: even dezelfde verkoop, dan een vraag, en daarna niets meer waard', async t => {
  const k = await winkel(t), code = await k[drager](), r = await k.koop(code);
  for (const extra of [{}, { nogmaals: true }]) { const nog = await k.koop(code, extra); assert.deepEqual([nog.status, nog.body.herhaald, nog.body.sale.id], [200, true, r.body.sale.id]); }
  const dood = async extra => { const x = await k.koop(code, extra); assert.deepEqual([x.status, x.body.sale], [404, undefined]); };
  await dood({ regels: [{ vsku: 'JURK-L', aantal: 1 }] });   // een ander mandje is er niet mee betaald
  await k.later(6 * MIN);
  vraagt(await k.koop(code), '6 minuten geleden');
  await dood({ nogmaals: true });
  await k.later(55 * MIN);
  await dood();
  eenVerkoop(k);
});
/* EEN CODE IS EEN BETALING, in welke vorm de klant haar ook toont: de QR, of voorgelezen aan een kassa zonder camera. */
for (const [eerst, dan] of [['qr', 'code'], ['code', 'qr']]) test('eerst de ' + eerst + ', daarna dezelfde code als ' + dan + ': de kassa herkent haar bon, open of dicht', async t => {
  const open = await winkel(t), a = await open.beide();
  await eindeMislukt(open, a[eerst]);
  const af = await open.koop(a[dan]);
  assert.deepEqual([af.status, af.body.herhaald], [200, undefined]);
  eenVerkoop(open);

  const hangt = await winkel(t), b = await hangt.beide();
  await wegval(hangt, b[eerst]);
  hangt.kas.klok.t += LEASE_MS + 1000;
  assert.equal((await hangt.koop(b[dan])).status, 200);
  eenVerkoop(hangt);

  const dicht = await winkel(t), c = await dicht.beide(), r = await dicht.koop(c[eerst]);
  const nog = await dicht.koop(c[dan]);
  assert.deepEqual([nog.status, nog.body.herhaald, nog.body.sale.id], [200, true, r.body.sale.id]);
  const ander = await dicht.koop(c[dan], { regels: [{ vsku: 'JURK-L', aantal: 1 }] });
  assert.deepEqual([ander.status, ander.body.sale], [404, undefined], 'een ander mandje is er niet mee betaald');
  eenVerkoop(dicht);
});
test('de code onder een oude QR: na vijf minuten een vraag, en na een uur niets meer waard', async t => {
  const k = await winkel(t), c = await k.beide();
  await k.koop(c.qr);
  await k.later(6 * MIN);
  vraagt(await k.koop(c.code), '6 minuten geleden');
  await k.later(55 * MIN);
  assert.equal((await k.koop(c.code)).status, 404);
  eenVerkoop(k);
});

test('het geld is binnen en de bon moet nog sluiten: een tweede verkoop lift daar niet op mee', async t => {
  const k = await winkel(t);
  await eindeMislukt(k, await k.code());
  const eerste = k.bonnen()[0].id, nieuw = await k.code();
  vraagt(await k.koop(nieuw), 'zojuist');
  assert.deepEqual([k.open(), k.geld().length, k.voorraad(), k.facturen()], [1, 1, 4, []], 'de vraag zelf verandert niets');
  assert.ok(k.kas.kassa.kasStand(nieuw), 'en de nieuwe code is nog van hem');

  const tweede = await k.koop(nieuw, { nogmaals: true });
  assert.deepEqual([tweede.status, tweede.body.herhaald, tweede.body.sale.id === eerste], [200, undefined, false]);
  assert.deepEqual([k.geld().length, k.bonnen().length, k.voorraad(), k.open()], [2, 2, 3, 1]);
  assert.equal((await k.koop(nieuw)).body.sale.id, tweede.body.sale.id, 'zijn nieuwe code hoort bij zijn nieuwe verkoop');
  await k.later(11 * MIN); await k.ronde();
  assert.deepEqual([k.open(), k.geld().length, k.facturen().map(f => f[0]).sort()], [0, 2, [eerste, tweede.body.sale.id].sort()]);
});
test('staan er twee bonnen open, een betaald en een nog niet zeker, dan gaat de onzekere verder', async t => {
  const k = await winkel(t);
  await eindeMislukt(k, await k.code());
  k.stuk.crash = true;
  assert.equal((await k.koop(await k.code(), { nogmaals: true })).status, 503);
  const [tweede, eerste] = k.bonnen().map(b => b.id);
  k.kas.klok.t += LEASE_MS + 1000;
  const r = await k.koop(await k.code());
  assert.deepEqual([r.status, r.body.sale.id, k.open(), k.geld().length], [200, tweede, 1, 2]);
  await k.later(11 * MIN); await k.ronde();
  assert.deepEqual([k.open(), k.geld().length, k.facturen().map(f => f[0]).sort()], [0, 2, [eerste, tweede].sort()]);
});
test('betaalde de klant dit mandje vaker, dan zegt de vraag hoe vaak en wanneer', async t => {
  const k = await winkel(t);
  assert.equal((await k.koop(await k.code())).status, 200);
  await k.later(12 * MIN);
  await eindeMislukt(k, await k.code(), { nogmaals: true });   // de tweede verkoop, en het antwoord ging verloren
  const r = await k.koop(await k.code());
  assert.deepEqual([r.status, r.body.code, r.body.error], [409, 'AL_BETAALD',
    'Deze klant betaalde precies dit mandje al 2 keer: zojuist (€ 40,00), 12 minuten geleden (€ 40,00).']);
  assert.deepEqual([k.geld().length, k.voorraad()], [2, 3]);
});
test('een betaalde bon die open bleef staan, telt een uur mee, en de vraag noemt de jongste verkoop eerst', async t => {
  const k = await winkel(t);
  await eindeMislukt(k, await k.code());
  await k.later(12 * MIN);
  assert.equal((await k.koop(await k.code(), { nogmaals: true })).status, 200);
  const r = await k.koop(await k.code());
  assert.deepEqual([r.status, r.body.error], [409,
    'Deze klant betaalde precies dit mandje al 2 keer: zojuist (€ 40,00), 12 minuten geleden (€ 40,00).']);
  await k.later(50 * MIN);
  vraagt(await k.koop(await k.code()), '50 minuten geleden');
  assert.deepEqual([k.open(), k.geld().length, k.voorraad()], [1, 2, 3], 'en de oudste staat nog steeds open');
});

test('contant, terwijl er voor precies dit mandje een betaling bleef hangen: eerst de vraag', async t => {
  const contant = (k, extra) => k.koop(undefined, { method: 'contant', ...extra });
  const nee = r => [r.status, r.body.code, r.body.error];
  const loopt = await winkel(t);
  await wegval(loopt, await loopt.code());
  assert.deepEqual(nee(await contant(loopt)), [409, 'AL_BETAALD',
    'Voor precies dit mandje begon zojuist een betaling met RTG Pay van € 40,00, en die is nog niet bevestigd.']);
  assert.deepEqual([loopt.bonnen().length, loopt.voorraad()], [1, 4], 'de vraag zelf verandert niets');

  const k = await winkel(t);
  await eindeMislukt(k, await k.code());
  await k.later(3 * MIN);
  assert.deepEqual(nee(await contant(k)), [409, 'AL_BETAALD', 'Precies dit mandje is 3 minuten geleden al betaald met RTG Pay: € 40,00.']);
  assert.equal((await contant(k, { regels: [{ vsku: 'JURK-L', aantal: 1 }] })).status, 200, 'een ander mandje is een andere verkoop');
  assert.equal((await contant(k, { nogmaals: true })).status, 200, 'en een ander met hetzelfde mandje betaalt gewoon');
  assert.deepEqual([k.bonnen().length, k.open(), k.voorraad()], [3, 1, 3]);
  await k.later(58 * MIN);
  assert.equal((await contant(k)).status, 200, 'na een uur vraagt de kassa het niet meer');
});
test('contant zonder betaling die bleef hangen: geen vraag', async t => {
  const contant = k => k.koop(undefined, { method: 'contant' });
  const dicht = await winkel(t);
  await dicht.koop(await dicht.code());
  assert.equal((await contant(dicht)).status, 200, 'de vorige verkoop is gewoon betaald en gesloten');

  const om = () => { throw new Error('verbinding weg'); };
  const nooit = await winkel(t, { ogen: { int: om, vanBon: om } });
  await stil(async () => nooit.koop(await nooit.code()));
  nooit.ogen.int = nooit.ogen.vanBon = null;
  assert.deepEqual([nooit.open(), nooit.geld()], [1, []]);
  assert.equal((await contant(nooit)).status, 200, 'voor deze bon is nooit iets geboekt');
});

test('een betaalde bon die is teruggedraaid, telt niet als betaald', async t => {
  const k = await winkel(t), code = await k.code(), r = await k.koop(code);
  assert.equal((await k.annuleer(r.body.sale.id)).status, 200);
  assert.equal((await k.koop(code)).status, 404);
  assert.equal((await k.koop(await k.code())).status, 200);
  assert.deepEqual([k.geld().length, k.voorraad()], [2, 4]);
});
test('sluiten twee pogingen dezelfde bon tegelijk, dan is er een factuur, en hoort de ander dat het geld binnen is', async t => {
  const k = await winkel(t), code = await k.code();
  await eindeMislukt(k, code);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });   // op dezelfde milliseconde
  let ander; k.ogen.klaar = async () => { ander = await k.koop(code); };
  const r = await k.koop(code);
  assert.deepEqual([ander.status, ander.body.herhaald, r.status], [200, undefined, 409]);
  assert.match(r.body.error, /betaling van € 40,00 is binnen\. Reken niet opnieuw af/);
  eenVerkoop(k);
  vraagt(await k.koop(await k.code()), 'zojuist');   // en wie het toch doet, betaalt niet nog eens
  eenVerkoop(k);
});
test('was een ander net eerder klaar met deze bon, hier of op een andere server, dan is dat gewoon goed', async t => {
  const sluit = d => { const b = d.MODE[0]; b.kwijting = { at: new Date().toISOString(), codes: [b.betaling.code], merk: 'daar' }; b.betaler = 'Kobalt'; delete b.betaling; };
  for (const klaar of [(k, code) => k.koop(code), k => k.ander('posSales', sluit)]) {
    const k = await winkel(t), code = await k.code();
    await eindeMislukt(k, code);
    k.ogen.vanBon = async (a, echt) => { const u = await echt(); k.ogen.vanBon = null; await klaar(k, code); return u; };
    const r = await k.koop(code);
    assert.deepEqual([r.status, r.body.herhaald, k.open(), k.voorraad(), k.geld()], [200, true, 0, 4, [vanKobalt]]);
  }
});
test('sluit de klant de bon terwijl een manager hem terugdraait, dan gebeurt er een van de twee', async t => {
  const k = await winkel(t), code = await k.code();
  await eindeMislukt(k, code);
  await k.later(25 * 60 * MIN);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  let ander; k.ogen.klaar = async () => { ander = await k.annuleer(k.bonnen()[0].id); };
  const r = await k.koop(code), bon = k.bonnen().find(b => b.soort !== 'annulering');
  assert.deepEqual([ander.status, r.status], [200, 409]);
  assert.deepEqual([!!bon.geannuleerd, bon.betaler, k.facturen()], [true, undefined, []]);
});
test('een bon die een andere server schreef, kent deze kassa ook: open of al betaald', async t => {
  for (const open of [true, false]) {
    const k = await winkel(t), code = await k.code();
    if (open) await wegval(k, code); else await k.koop(code);
    const [bon] = k.bonnen();
    await k.zet(d => { d.posSales.MODE = []; });
    k.ander('posSales', d => { d.MODE = [bon]; });
    k.kas.klok.t += LEASE_MS + 1000;
    const r = await k.koop(open ? await k.code() : code);
    assert.deepEqual([r.status, r.body.herhaald, r.body.sale.id], [200, open ? undefined : true, bon.id]);
    assert.deepEqual([k.bonnen().length, k.geld()], [1, [vanKobalt]]);
  }
});
test('een betaling die al begon, gaat zonder nieuwe code verder; begon zij nooit, dan met de code van nu', async t => {
  const gevraagd = [], ogen = { int: (a, echt) => { gevraagd.push(!!a.code); return echt(); } };
  const k = await winkel(t, { ogen });
  await wegval(k, await k.code());
  k.kas.klok.t += LEASE_MS + 1000;
  await k.koop(await k.code());
  assert.deepEqual(gevraagd, [true, false]);
  const om = () => { throw new Error('verbinding weg'); }, m = await winkel(t, { ogen: { int: om, vanBon: om } }), code = await m.code();
  await stil(() => m.koop(code));
  assert.deepEqual([m.open(), m.geld()], [1, []]);
  delete m.ogen.vanBon; m.ogen.int = ogen.int;
  assert.equal((await m.koop(code)).status, 200);
  assert.deepEqual(gevraagd, [true, false, true]);
  eenVerkoop(m);
});
test('een andere klant met hetzelfde mandje, of dezelfde klant met een ander, koopt gewoon iets nieuws', async t => {
  const k = await winkel(t), code = await k.code();
  await wegval(k, code);
  k.kas.klok.t += LEASE_MS + 1000;
  assert.equal((await k.koop(await k.code('Amber'))).status, 200);
  assert.equal((await k.koop(await k.code('Kobalt'), { regels: [{ vsku: 'JURK-L', aantal: 1 }] })).status, 200);
  assert.deepEqual([k.open(), k.bonnen().length, k.geld().map(g => g[0]).sort()], [1, 3, ['lid:Amber', 'lid:Kobalt', 'lid:Kobalt']]);
  // met de code van de open bon kan een ander mandje niet mee: dat zou de klant niet betaald hebben
  const meer = await k.koop(code, { regels: [{ vsku: JURK, aantal: 2 }] });
  assert.equal(meer.status, 409);
  assert.match(meer.body.error, /nog een bon open van € 40,00 \(1x Jurk \(zwart, M\)\)/);
  assert.equal(k.open(), 1);
});

test('een heel trage betaling die is ingehaald: de bon blijft betaald, en er is een factuur', async t => {
  const k = await winkel(t), code = await k.code();
  let door, eersteHangt = new Promise(ja => { k.stuk.tussen = () => { k.stuk.tussen = null; ja(); return new Promise(r => { door = r; }); }; });
  const traag = k.koop(code);
  await Promise.race([eersteHangt, traag]); assert.ok(door, 'de eerste betaling loopt nog');
  k.kas.klok.t += LEASE_MS + 1000;
  const tweede = await k.koop(code);
  assert.equal(tweede.status, 200);
  door();
  const eerste = await traag;
  assert.deepEqual([eerste.status, eerste.body.sale.id, eerste.body.herhaald], [200, tweede.body.sale.id, true]);
  eenVerkoop(k);
});

for (const drager of ['code', 'qr']) test('twee keer getikt met dezelfde ' + drager + ': een bon, een betaling, een factuur', async t => {
  const k = await winkel(t), code = await k[drager]();
  k.motor.traag = 10;
  const uit = await Promise.all([k.koop(code), k.koop(code), k.koop(code)]);
  assert.ok(uit.some(r => r.status === 200) && uit.every(r => [200, 404, 409].includes(r.status)), JSON.stringify(uit.map(r => [r.status, r.body.error])));
  assert.deepEqual([k.geld(), k.voorraad()], [[vanKobalt], 4]);
  const open = k.open(); if (open) { k.kas.klok.t += LEASE_MS + 1000; assert.equal((await k.koop(code)).status, 200); }
  const goed = k.bonnen().filter(b => !b.geannuleerd && b.soort !== 'annulering');
  assert.deepEqual([goed.length, goed[0].betaler, k.facturen()], [1, 'Kobalt', [[goed[0].id, 40, 'Kobalt']]]);
});

test('pakt een ander verzoek een ondertekende code net op, dan draait dit de bon niet terug', async t => {
  let bezig = false;
  const k = await winkel(t, { ogen: { int: (a, echt) => (bezig ? { status: 409, code: 'CAPABILITY_BEZIG', error: 'Nog bezig.' } : echt()) } });
  bezig = true;
  assert.equal((await k.koop(await k.code())).status, 409);
  assert.deepEqual([k.open(), k.voorraad()], [1, 4]);
});

test('een QR betaalt de verkoop waarvoor zij getoond werd, en aan een andere kassa geen andere', async t => {
  const k = await winkel(t), qr = await k.qr();
  await wegval(k, qr);
  const nee = async (code, centen, van) => { const r = await k.gewoneKassa(code, centen, 'los-' + centen);
    assert.deepEqual([r.status, r.body.code], [409, 'KASCODE_ANDERE_VERKOOP']);
    assert.ok(r.body.error.includes('betaling van € ' + van + ' voor een andere verkoop. Deze verkoop is niet betaald'), r.body.error); };
  await nee(qr, 4000, '40,00');   // ook als de eerste betaling nog loopt: wachten helpt niet
  k.kas.klok.t += LEASE_MS + 1000;
  await nee(qr, 4000, '40,00'); await nee(qr, 2500, '40,00');
  assert.deepEqual([k.geld(), k.open()], [[vanKobalt], 1]);
  assert.equal((await k.koop(qr)).status, 200);
  eenVerkoop(k);
  // en zonder bonnummer telt het bedrag
  const los = await k.qr('Amber'); k.stuk.crash = true;
  assert.equal((await k.gewoneKassa(los, 2500, 'a')).status, 503);
  k.kas.klok.t += LEASE_MS + 1000;
  await nee(los, 4000, '25,00');
  assert.equal((await k.gewoneKassa(los, 2500, 'a')).status, 200);
});
test('staat opladen dicht, dan blijft de QR van de klant: zij betaalt straks alleen de verkoop die doorgaat', async t => {
  const k = await winkel(t), qr = await k.qr();
  k.stuk.opladen = { status: 503, error: 'Nu even niet.', capability: 'geld.opwaarderen' };
  assert.equal((await k.koop(qr)).status, 503);
  geenVerkoop(k, true);
  k.stuk.opladen = null;
  const r = await k.koop(qr, { regels: [{ vsku: 'JURK-L', aantal: 2 }] });
  assert.deepEqual([r.status, k.geld()], [200, [['lid:Kobalt', 8000]]]);
});
test('een geweigerde poging draait een bon niet terug die intussen is betaald', async t => {
  const k = await winkel(t), code = (await k.zet(d => { d.paySaldi['lid:Arm'] = 100; }), await k.code('Arm'));
  let ander; k.ogen.klaar = async () => { await k.zet(d => { d.paySaldi['lid:Arm'] = 9000; }); ander = await k.koop(code); };
  const r = await k.koop(code);
  assert.deepEqual([r.status, ander.status], [402, 200]);
  eenVerkoop(k, 'Arm');
});

test('zolang er een betaling loopt, draait ook een manager de bon niet terug; blijft hij een dag open, dan wel', async t => {
  const k = await winkel(t);
  await wegval(k, await k.code());
  const id = k.bonnen()[0].id;
  const nee = await k.annuleer(id);
  assert.equal(nee.status, 409); assert.match(nee.body.error, /loopt nog een betaling/);
  await k.later(25 * 3600000);
  assert.equal((await k.annuleer(id)).status, 200);
  assert.deepEqual([k.open(), k.voorraad()], [0, 5]);
});

test('valt de bon tijdens de betaling van een volle lijst af, dan komt hij terug: betaald of teruggedraaid', async t => {
  const oud = Array.from({ length: 300 }, (_, i) => ({ id: 'k' + i, total: 1, items: [], at: new Date().toISOString() }));
  const k = await winkel(t, { bonnen: oud });
  await k.zet(d => { d.paySaldi['lid:Arm'] = 100; });
  const weg = () => k.zet(d => { d.posSales.MODE = d.posSales.MODE.filter(b => !b.betaling); });
  k.stuk.tussen = () => { k.stuk.tussen = null; return weg(); };
  const r = await k.koop(await k.code());
  assert.deepEqual([r.status, k.bonnen()[0].id, k.bonnen()[0].betaler, k.voorraad()], [200, r.body.sale.id, 'Kobalt', 4]);
  k.stuk.tussen = () => { k.stuk.tussen = null; return weg(); };
  assert.equal((await k.koop(await k.code('Arm'))).status, 402);
  assert.deepEqual([k.bonnen()[0].soort, k.bonnen()[0].total, k.voorraad()], ['annulering', -40, 4]);
});

test('was de bon intussen toch teruggedraaid, dan zegt de kassa dat het geld binnen is, en van wie', async t => {
  const k = await winkel(t);
  k.stuk.tussen = () => { k.stuk.tussen = null; return k.zet(d => { const b = d.posSales.MODE[0]; b.geannuleerd = { at: 'nu', grond: 'vergissing' }; delete b.betaling; }); };
  const r = await k.koop(await k.code());
  assert.equal(r.status, 409); assert.match(r.body.error, /betaling van Kobalt is binnen, maar deze bon was intussen teruggedraaid/);
  assert.deepEqual([k.geld(), k.facturen()], [[vanKobalt], []]);
});

test('hapert de opslag na het geld, dan zegt de kassa dat het binnen is; de volgende poging of de ronde maakt het af', async t => {
  for (const door of ['code', 'ronde']) {
    const k = await winkel(t), code = await k.code(), r = await eindeMislukt(k, code);
    assert.match(r.body.error, /^De betaling van € 40,00 is binnen\. Reken niet opnieuw af: de bon sluit vanzelf, binnen een kwartier/);
    if (door === 'code') assert.equal((await k.koop(code)).status, 200); else { await k.later(11 * MIN); await k.ronde(); }
    eenVerkoop(k);
    // wat de zaak voor deze betaling verschuldigd is, stond er toen al
    assert.deepEqual(k.vergoedingen(), [[50, 'GEBOEKT']]);
  }
});

test('valt het innen zelf om, dan vraagt de kassa het de betaling: niets geboekt, dus de bon draait terug', async t => {
  const k = await winkel(t, { ogen: { int: () => { throw new Error('verbinding weg'); } } });
  const code = await k.code();
  const [r, regels] = await stil(() => k.koop(code));
  assert.equal(r.status, 503); assert.match(r.body.error, /niets afgeschreven/);
  assert.match(regels, /het innen gaf geen antwoord, bon [0-9a-f]+: verbinding weg/);
  geenVerkoop(k, true);
});
test('en kan de betaling dat ook niet zeggen, dan blijft de bon open, ook als er een foute code voorbijkomt', async t => {
  const om = () => { throw new Error('verbinding weg'); };
  const k = await winkel(t, { ogen: { int: om, vanBon: om } });
  const code = await k.code();
  const [r] = await stil(() => k.koop(code));
  assert.equal(r.status, 503); assert.match(r.body.error, /de bon staat open/);
  k.ogen.int = k.ogen.vanBon = null;
  assert.equal((await k.koop('KC-BESTAAT-NIET')).status, 404);
  assert.deepEqual([k.open(), k.voorraad()], [1, 4]);
});
test('zegt de opslag zelf nee tijdens het innen, dan hoort de kassa ook dan dat de bon openstaat', async t => {
  const k = await winkel(t, { ogen: { int: () => { throw context.huidige().hardeFout = Object.assign(new Error('gelijktijdig gewijzigd'), { code: 'PG_REQUEST_CONFLICT' }); } } });
  k.ogen.vanBon = k.ogen.int;
  const [r] = await stil(async () => k.koop(await k.code()));
  assert.equal(r.status, 409); assert.match(r.body.error, /de bon staat open\. Reken zo precies hetzelfde opnieuw af/);
  assert.equal(k.open(), 1);
});

test('contant blijft een vastlegging, met de aankoop en de factuur erbij', async t => {
  const k = await winkel(t, { ogen: { int: () => assert.fail('hier komt geen betaalcode aan te pas') } });
  const voor = k.motor.commits.length;
  const r = await k.koop(undefined, { method: 'contant', klantKey: 'user-9' });
  assert.deepEqual([r.status, r.body.sale.betaling, k.voorraad(), k.klant(), k.facturen()], [200, undefined, 4, [[JURK, 40]], [[r.body.sale.id, 40, null]]]);
  assert.equal(k.motor.commits.length - voor, 1);
});
