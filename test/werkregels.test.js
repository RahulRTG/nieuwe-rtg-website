/* BEDRIJFSREGELS: beleid dat iets tegenhoudt.

   "Contract boven 50.000 euro? Dan moet juridisch ernaar kijken en de CFO
   tekenen." Zeven beweringen, en ze komen allemaal uit de vraag hoe je hier
   onderuit zou komen:

   1. EEN REGEL VOOR EEN SOORT DIE NERGENS WORDT AFGEDWONGEN, BESTAAT NIET.
      Anders staat er beleid op een scherm dat niets doet, en dat leest als
      bewaking die er niet is.
   2. ONDER DE DREMPEL VERANDERT ER NIETS. Twee handtekeningen en klaar.
   3. BOVEN DE DREMPEL HOUDT DE REGEL HET TEGEN. Beide partijen getekend en
      tóch niet actief, met bij naam wat er ontbreekt.
   4. EEN MENS KEURT EEN KEER GOED. Wie twee rechten draagt, vinkt een
      vier-ogen-regel niet in zijn eentje af -- en het beheer-token keurt niet.
   5. MET DE VEREISTE GOEDKEURINGEN GAAT HIJ WEL ACTIEF.
   6. HET BEDRAG OPHOGEN IS DE UITWEG, EN DIE IS DICHT. Een goedkeuring geldt
      voor het bedrag waarop hij is gegeven; gaat de waarde omhoog, dan vervalt
      hij en valt het contract terug.
   7. GOEDKEUREN KAN ALLEEN WAAR EEN REGEL EROM VRAAGT.

   Draai los: node --test test/werkregels.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer } = require('./helper');

let BASE, child;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkregels-'));
const api = (pad, body) => fetch(BASE + (pad.startsWith('/api/') ? pad : '/api/bedrijf' + pad), {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

/* Alleen de sleutels die de poort leest -- zie de kop van werkregister.test.js
   voor waarom `id` en `naam` hier niet in horen. */
async function lid(ruimte, beheer, naam, rollen) {
  const a = (await api('/api/bedrijf/lid/aanmeld', { werkruimte: ruimte, naam })).body;
  await api('/api/bedrijf/lid/besluit', { werkruimte: ruimte, beheerToken: beheer, lidId: a.lidId, akkoord: true });
  await api('/api/bedrijf/lid/rollen', { werkruimte: ruimte, beheerToken: beheer, lidId: a.lidId, rollen });
  return { werkruimte: ruimte, lidToken: a.lidToken };
}
const teken = async (con, partij, naam, wie) => {
  const lijst = await api('/api/bedrijf/contracten', wie);
  const c = lijst.body.contracten.find(c => c.id === con);
  return api('/api/bedrijf/contract/teken', Object.assign({ contractId: con, partij, naam,
    voorwaardenVersie: c.voorwaardenVersie }, wie));
};

let W, B, JU, FI, DI;

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '' } }));
  const w = (await api('/api/bedrijf/werkruimte/maak', { naam: 'Noordkaap Holding', land: 'NL' })).body;
  W = w.werkruimte; B = w.beheerToken;
  JU = await lid(W, B, 'Joris', ['jurist']);      // recht
  FI = await lid(W, B, 'Fien', ['financieel']);    // geld, cijfer, klant -- GEEN geld.goedkeuren
  DI = await lid(W, B, 'Dana', ['directie']);      // alles, inclusief geld.goedkeuren en recht

  const r = await api('/api/bedrijf/regel/zet', { werkruimte: W, beheerToken: B, soort: 'contract',
    boven: 50000, eist: ['recht', 'geld.goedkeuren'] });
  assert.equal(r.status, 200, 'de regel hoort te staan voordat de rest begint');
});

test.after(() => {
  if (child) try { child.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('1. een regel voor een soort die nergens wordt afgedwongen, bestaat niet', async () => {
  const uit = await api('/api/bedrijf/regel/zet', { werkruimte: W, beheerToken: B, soort: 'project',
    boven: 10000, eist: ['geld.goedkeuren'] });
  assert.equal(uit.status, 400, 'er is geen plek waar zo\'n regel iets tegenhoudt');
  assert.match(uit.body.let, /theater/i, 'en het antwoord zegt waarom');

  const lijst = (await api('/api/bedrijf/regels', { werkruimte: W, beheerToken: B })).body;
  assert.equal(lijst.regels.length, 1, 'alleen de contractregel staat er');
  assert.match(lijst.regels[0].afgedwongen, /activeren van een contract/i, 'elke regel noemt WAAR hij bijt');
});

test('2. onder de drempel verandert er niets', async () => {
  const c = (await api('/api/bedrijf/contract/zet', Object.assign({ titel: 'Kantoorplanten',
    wederpartij: 'Groenhof', soort: 'leverancier', waarde: 4000 }, JU))).body.contract;
  await teken(c.id, 'wij', 'Joris', JU);
  const na = await teken(c.id, 'wederpartij', 'Groenhof BV', JU);
  assert.equal(na.body.contract.status, 'actief', 'twee handtekeningen en klaar');

  const k = (await api('/api/bedrijf/keuring', Object.assign({ soort: 'contract', id: c.id }, JU))).body;
  assert.deepEqual(k.regels, [], 'dit contract valt onder geen enkele regel');
});

test('3. boven de drempel houdt de regel het tegen', async () => {
  const c = (await api('/api/bedrijf/contract/zet', Object.assign({ titel: 'Vervoer Fjordlijn',
    wederpartij: 'Fjordlijn Transport', soort: 'leverancier', waarde: 120000 }, JU))).body.contract;
  await teken(c.id, 'wij', 'Joris', JU);
  const na = await teken(c.id, 'wederpartij', 'Fjordlijn BV', JU);

  assert.equal(na.body.contract.status, 'wacht op goedkeuring', 'beide getekend en tóch niet actief');
  assert.deepEqual(na.body.ontbreekt.sort(), ['geld.goedkeuren', 'recht'], 'en er staat bij naam wat ontbreekt');
  assert.match(na.body.let, /bedrijfsregel eist goedkeuring/i);
});

test('4. een mens keurt een keer goed, en het beheer-token keurt niet', async () => {
  const c = (await api('/api/bedrijf/contract/zet', Object.assign({ titel: 'Wagenpark',
    wederpartij: 'Kaap Lease', soort: 'leverancier', waarde: 200000 }, JU))).body.contract;
  await teken(c.id, 'wij', 'Joris', JU);
  await teken(c.id, 'wederpartij', 'Kaap Lease BV', JU);

  const beheer = await api('/api/bedrijf/keur', { werkruimte: W, beheerToken: B, soort: 'contract', id: c.id, recht: 'recht' });
  assert.equal(beheer.status, 403, 'het beheer-token keurt niet goed');

  const zonderRecht = await api('/api/bedrijf/keur', Object.assign({ soort: 'contract', id: c.id, recht: 'geld.goedkeuren' }, FI));
  assert.equal(zonderRecht.status, 403, 'Fien heeft "geld" maar niet "geld.goedkeuren"');

  /* Dana is directie en draagt BEIDE vereiste rechten. Zij mag er één afvinken
     en daarna niet de tweede: anders is "vier ogen" één paar. */
  const eerste = await api('/api/bedrijf/keur', Object.assign({ soort: 'contract', id: c.id, recht: 'recht' }, DI));
  assert.equal(eerste.status, 200);
  const tweede = await api('/api/bedrijf/keur', Object.assign({ soort: 'contract', id: c.id, recht: 'geld.goedkeuren' }, DI));
  assert.equal(tweede.status, 409, 'dezelfde mens keurt niet twee keer goed');
  assert.match(tweede.body.error, /in zijn eentje/i);

  const k = (await api('/api/bedrijf/keuring', Object.assign({ soort: 'contract', id: c.id }, JU))).body;
  assert.equal(k.status, 'wacht op goedkeuring', 'en het contract wacht dus nog');
  assert.deepEqual(k.ontbreekt, ['geld.goedkeuren']);
});

test('5. met de vereiste goedkeuringen gaat hij wel actief', async () => {
  const c = (await api('/api/bedrijf/contract/zet', Object.assign({ titel: 'Beveiliging',
    wederpartij: 'Nachtwacht', soort: 'leverancier', waarde: 90000 }, JU))).body.contract;
  await teken(c.id, 'wij', 'Joris', JU);
  await teken(c.id, 'wederpartij', 'Nachtwacht BV', JU);

  await api('/api/bedrijf/keur', Object.assign({ soort: 'contract', id: c.id, recht: 'recht' }, JU));
  const laatste = await api('/api/bedrijf/keur', Object.assign({ soort: 'contract', id: c.id, recht: 'geld.goedkeuren' }, DI));
  assert.equal(laatste.body.status, 'actief', 'twee verschillende mensen, twee rechten, rond');
  assert.match(laatste.body.let, /staat op actief/i);
});

test('6. het bedrag ophogen is de uitweg, en die is dicht', async () => {
  const c = (await api('/api/bedrijf/contract/zet', Object.assign({ titel: 'Schoonmaak',
    wederpartij: 'Helder', soort: 'leverancier', waarde: 60000 }, JU))).body.contract;
  await teken(c.id, 'wij', 'Joris', JU);
  await teken(c.id, 'wederpartij', 'Helder BV', JU);
  await api('/api/bedrijf/keur', Object.assign({ soort: 'contract', id: c.id, recht: 'recht' }, JU));
  const rond = await api('/api/bedrijf/keur', Object.assign({ soort: 'contract', id: c.id, recht: 'geld.goedkeuren' }, DI));
  assert.equal(rond.body.status, 'actief');

  const op = await api('/api/bedrijf/contract/zet', Object.assign({ contractId: c.id, titel: 'Schoonmaak',
    wederpartij: 'Helder', soort: 'leverancier', waarde: 5000000 }, JU));
  assert.equal(op.status, 409, 'een ondertekende afspraak mag niet worden overschreven');
  assert.equal(op.body.code, 'CONTRACT_VASTGELEGD');

  const k = (await api('/api/bedrijf/keuring', Object.assign({ soort: 'contract', id: c.id }, JU))).body;
  assert.equal(k.status, 'actief', 'de oorspronkelijke afspraak blijft bestaan');
  assert.equal(k.goedkeuringen.length, 2, 'haar goedkeuringen blijven bij het oude bedrag');
  assert.equal(k.vervallen.length, 0);
  assert.ok(k.goedkeuringen.every(g => g.bijEuro === 60000));
  const nieuw = await api('/api/bedrijf/contract/zet', Object.assign({ titel: 'Nieuwe schoonmaakafspraak',
    wederpartij: 'Helder', soort: 'leverancier', waarde: 5000000 }, JU));
  assert.equal(nieuw.status, 200);
  assert.notEqual(nieuw.body.contract.id, c.id);
  assert.equal(nieuw.body.contract.status, 'concept');
  assert.deepEqual(nieuw.body.contract.handtekeningen, []);
});

test('een gewijzigde prestatie bij hetzelfde bedrag erft geen conceptgoedkeuring', async () => {
  const invoer = { ...JU, titel: 'Onderhoud', wederpartij: 'Onderhoudspartner',
    soort: 'leverancier', waarde: 60000, verplichtingen: ['Maandelijks onderhoud'] };
  const c = (await api('/api/bedrijf/contract/zet', invoer)).body.contract;
  assert.equal((await api('/api/bedrijf/keur', { ...JU, soort: 'contract', id: c.id, recht: 'recht' })).status, 200);
  assert.equal((await api('/api/bedrijf/keur', { ...DI, soort: 'contract', id: c.id, recht: 'geld.goedkeuren' })).status, 200);
  const gelijk = await api('/api/bedrijf/contract/zet', { ...invoer, contractId: c.id });
  assert.equal(gelijk.status, 200);
  assert.equal(gelijk.body.contract.goedkeuringen.length, 2, 'de bestaande goedkeuringen blijven gevuld');
  assert.ok(gelijk.body.contract.goedkeuringen.every(g => !g.vervallen));
  const gewijzigd = await api('/api/bedrijf/contract/zet', { ...invoer, contractId: c.id,
    verplichtingen: ['Eenmalig onderhoud'] });
  assert.equal(gewijzigd.status, 200);
  assert.match(gewijzigd.body.let, /opnieuw beoordelen/);
  assert.equal(gewijzigd.body.contract.goedkeuringen.length, 2, 'de vervallen goedkeuringen blijven traceerbaar');
  assert.ok(gewijzigd.body.contract.goedkeuringen.every(g => g.vervallen));
  await teken(c.id, 'wij', 'Joris', JU);
  const beide = await teken(c.id, 'wederpartij', 'Partner', JU);
  assert.equal(beide.body.contract.status, 'wacht op goedkeuring');
  const k = (await api('/api/bedrijf/keuring', { ...JU, soort: 'contract', id: c.id })).body;
  assert.equal(k.goedkeuringen.length, 0);
  assert.equal(k.vervallen.length, 2);
  assert.equal((await api('/api/bedrijf/keur', { ...JU, soort: 'contract', id: c.id, recht: 'recht' })).status, 200);
  const rond = await api('/api/bedrijf/keur', { ...DI, soort: 'contract', id: c.id, recht: 'geld.goedkeuren' });
  assert.equal(rond.body.status, 'actief');
});

test('7. goedkeuren kan alleen waar een regel erom vraagt', async () => {
  const c = (await api('/api/bedrijf/contract/zet', Object.assign({ titel: 'Koffie',
    wederpartij: 'Bonenhuis', soort: 'leverancier', waarde: 900 }, JU))).body.contract;
  const uit = await api('/api/bedrijf/keur', Object.assign({ soort: 'contract', id: c.id, recht: 'recht' }, JU));
  assert.equal(uit.status, 409, 'onder de drempel vraagt geen regel om een goedkeuring');
  assert.match(uit.body.let, /alleen de twee handtekeningen/i);
});

/* HET TWEEDE AANGRIJPINGSPUNT. De laag was pas iets waard als hij niet één
   trucje voor contracten is: een besluit wordt niet vastgehouden maar
   GEWEIGERD, en dat verschil staat in het register zelf. */
test('8. een besluitregel weigert het sluiten van de stemronde', async () => {
  const r = await api('/api/bedrijf/regel/zet', { werkruimte: W, beheerToken: B, soort: 'besluit',
    besluitSoort: 'investering', eist: ['geld.goedkeuren'] });
  assert.equal(r.status, 200);
  assert.match(r.body.afgedwongen, /sluiten van de stemronde/i, 'en hij noemt hoe hij tegenhoudt');

  const b = (await api('/api/bedrijf/besluit/maak', Object.assign({ titel: 'Tweede vestiging',
    onderbouwing: 'De huidige hal zit vol.', soort: 'investering' }, JU))).body.besluit;
  await api('/api/bedrijf/besluit/stemronde', Object.assign({ besluitId: b.id }, JU));
  await api('/api/bedrijf/besluit/stem', Object.assign({ besluitId: b.id, stem: 'voor' }, JU));

  const dicht = await api('/api/bedrijf/besluit/sluit', Object.assign({ besluitId: b.id, evalueerOp: '2027-06-01' }, JU));
  assert.equal(dicht.status, 409, 'zonder de CFO gaat dit besluit niet dicht');
  assert.deepEqual(dicht.body.ontbreekt, ['geld.goedkeuren']);

  /* En een besluit van een ANDERE soort valt er niet onder: de voorwaarde van
     een besluitregel is de soort, niet het bestaan van een regel. */
  const ander = (await api('/api/bedrijf/besluit/maak', Object.assign({ titel: 'Nieuw logo',
    onderbouwing: 'Het oude is van 2012.', soort: 'product' }, JU))).body.besluit;
  await api('/api/bedrijf/besluit/stemronde', Object.assign({ besluitId: ander.id }, JU));
  await api('/api/bedrijf/besluit/stem', Object.assign({ besluitId: ander.id, stem: 'voor' }, JU));
  const los = await api('/api/bedrijf/besluit/sluit', Object.assign({ besluitId: ander.id, evalueerOp: '2027-06-01' }, JU));
  assert.equal(los.body.besluit.status, 'aangenomen', 'een productbesluit gaat gewoon dicht');

  // Met de goedkeuring erbij gaat de eerste alsnog dicht.
  await api('/api/bedrijf/keur', Object.assign({ soort: 'besluit', id: b.id, recht: 'geld.goedkeuren' }, DI));
  const alsnog = await api('/api/bedrijf/besluit/sluit', Object.assign({ besluitId: b.id, evalueerOp: '2027-06-01' }, JU));
  assert.equal(alsnog.body.besluit.status, 'aangenomen', 'met de CFO erbij wel');
});

test('9. een regel draagt alleen de voorwaarde die zijn soort kent', async () => {
  const metBedrag = await api('/api/bedrijf/regel/zet', { werkruimte: W, beheerToken: B, soort: 'besluit',
    besluitSoort: 'prijs', boven: 1000, eist: ['geld.goedkeuren'] });
  assert.equal(metBedrag.status, 400, 'een besluitregel leest nergens een bedrag');

  const metSoort = await api('/api/bedrijf/regel/zet', { werkruimte: W, beheerToken: B, soort: 'contract',
    besluitSoort: 'prijs', boven: 1000, eist: ['recht'] });
  assert.equal(metSoort.status, 400, 'en een contractregel drempelt niet op een besluitsoort');
});

/* LAND EN AFDELING ALS VOORWAARDE. Dit is de enige plek in deze laag waar een
   regel op meer dan een bedrag drempelt. De gevaarlijke kant is een LEEG veld:
   als "niet ingevuld" leest als "past overal op", ligt een landregel stil over
   alle contracten heen. */
test('10. een landregel geldt alleen voor contracten met DAT land', async () => {
  const r = await api('/api/bedrijf/regel/zet', { werkruimte: W, beheerToken: B, soort: 'contract',
    boven: 1000, land: 'BE', eist: ['geld.goedkeuren'] });
  assert.equal(r.status, 200);
  assert.match(r.body.let, /valt er niet onder/i, 'het antwoord waarschuwt voor het lege veld');

  const be = (await api('/api/bedrijf/contract/zet', Object.assign({ titel: 'Belgisch vervoer',
    wederpartij: 'Ardennen BV', soort: 'leverancier', waarde: 5000, land: 'BE' }, JU))).body.contract;
  const nl = (await api('/api/bedrijf/contract/zet', Object.assign({ titel: 'Nederlands vervoer',
    wederpartij: 'Veluwe BV', soort: 'leverancier', waarde: 5000, land: 'NL' }, JU))).body.contract;
  const leeg = (await api('/api/bedrijf/contract/zet', Object.assign({ titel: 'Vervoer zonder land',
    wederpartij: 'Ergens BV', soort: 'leverancier', waarde: 5000 }, JU))).body.contract;

  const kBe = (await api('/api/bedrijf/keuring', Object.assign({ soort: 'contract', id: be.id }, JU))).body;
  assert.ok(kBe.eist.includes('geld.goedkeuren'), 'het Belgische contract valt onder de regel');

  const kNl = (await api('/api/bedrijf/keuring', Object.assign({ soort: 'contract', id: nl.id }, JU))).body;
  assert.ok(!kNl.eist.includes('geld.goedkeuren'), 'het Nederlandse niet');

  /* En het contract ZONDER land valt er ook niet onder -- maar dat wordt
     GEMELD, want anders lijkt "geen regel" op "er is geen regel". */
  const kLeeg = (await api('/api/bedrijf/keuring', Object.assign({ soort: 'contract', id: leeg.id }, JU))).body;
  assert.ok(!kLeeg.eist.includes('geld.goedkeuren'), 'zonder land geldt de landregel niet');
  assert.ok(kLeeg.nietVanToepassing.some(x => x.land === 'BE'),
    'en dat staat er, met de reden erbij');
  assert.match(kLeeg.nietVanToepassing[0].reden, /geen land/i);
});

test('11. land en afdeling bestaan alleen als voorwaarde op een contract', async () => {
  const uit = await api('/api/bedrijf/regel/zet', { werkruimte: W, beheerToken: B, soort: 'besluit',
    besluitSoort: 'prijs', land: 'BE', eist: ['geld.goedkeuren'] });
  assert.equal(uit.status, 400, 'een besluitregel leest een land nergens');
  assert.match(uit.body.error, /leest ze nergens/i);
});

test('12. ongeldige drempel verandert geen bestaande regel en wordt nooit een nulgrens', async () => {
  const maak = await api('/regel/zet', { werkruimte: W, beheerToken: B, soort: 'contract', boven: 500, eist: ['recht'] });
  assert.equal(maak.status, 200);
  const regelId = maak.body.regel.id;
  const voor = (await api('/regels', { werkruimte: W, beheerToken: B })).body;
  for (const boven of [null, '', ' ', 'onleesbaar', -1, true, [], {}, 'Infinity', 100000000]) {
    const r = await api('/regel/zet', { werkruimte: W, beheerToken: B, regelId, soort: 'contract', boven, eist: ['recht'] });
    assert.equal(r.status, 400, JSON.stringify(boven));
  }
  assert.deepEqual((await api('/regels', { werkruimte: W, beheerToken: B })).body, voor);
});

test('13. simulatie bewijst de cumulatieve drempels via de bestaande regelselector, zonder schrijven', async () => {
  const nieuw = (await api('/werkruimte/maak', { naam: 'Studio proef', land: 'NL' })).body;
  const auth = { werkruimte: nieuw.werkruimte, beheerToken: nieuw.beheerToken };
  for (const [boven, eist] of [[500, ['geld.goedkeuren']], [5000, ['recht']]])
    assert.equal((await api('/regel/zet', { ...auth, soort: 'contract', boven, eist })).status, 200);
  const voor = (await api('/regels', auth)).body;
  const proeven = [500, 500.01, 5000, 5000.01].map(waarde => ({ waarde }));
  const r = await api('/regels/simulatie', { ...auth, soort: 'contract', regelsVersie: voor.regelsVersie, proeven });
  assert.equal(r.status, 200);
  assert.equal(r.body.uitgevoerd, false);
  assert.deepEqual(r.body.proeven.map(p => [...p.eist].sort()), [[], ['geld.goedkeuren'], ['geld.goedkeuren'], ['geld.goedkeuren', 'recht']]);
  assert.deepEqual((await api('/regels', auth)).body, voor);
  const eerste = voor.regels[0];
  assert.equal((await api('/regel/zet', { ...auth, regelId: eerste.id, soort: 'contract', boven: 250, eist: eerste.eist })).status, 200);
  assert.equal((await api('/regels/simulatie', { ...auth, soort: 'contract', regelsVersie: voor.regelsVersie, proeven })).status, 409);
  assert.equal((await api('/regels/simulatie', { werkruimte: W, beheerToken: nieuw.beheerToken, soort: 'contract', proeven })).status, 403);
  assert.equal((await api('/regels/simulatie', { ...FI, soort: 'contract', proeven })).status, 403);
  for (const fout of [[], Array(21).fill({ waarde: 1 }), [{ waarde: 'tekst' }], [{ waarde: 1, eist: [] }]])
    assert.equal((await api('/regels/simulatie', { ...auth, soort: 'contract', proeven: fout })).status, 400);
});

test('14. simulatie en echte contractkeuring delen scope en eisen; uitgaven houden hun basiseis', async () => {
  const nieuw = (await api('/werkruimte/maak', { naam: 'Scope proef', land: 'NL' })).body;
  const auth = { werkruimte: nieuw.werkruimte, beheerToken: nieuw.beheerToken };
  const jurist = await lid(nieuw.werkruimte, nieuw.beheerToken, 'Scope jurist', ['jurist']);
  const regel = (await api('/regel/zet', { ...auth, soort: 'contract', boven: 500,
    land: 'BE', afdeling: 'Inkoop', eist: ['geld.goedkeuren'] })).body.regel;
  for (const scope of [{}, { land: 'NL', afdeling: 'Inkoop' }, { land: 'BE', afdeling: 'Inkoop' }]) {
    const sim = await api('/regels/simulatie', { ...auth, soort: 'contract', proeven: [{ waarde: 501, ...scope }] });
    assert.equal(sim.status, 200);
    const maak = await api('/contract/zet', { ...jurist, titel: 'Scopecontract', wederpartij: 'Proefpartij',
      soort: 'leverancier', waarde: 501, ...scope });
    assert.equal(maak.status, 200);
    const keuring = await api('/keuring', { ...jurist, soort: 'contract', id: maak.body.contract.id });
    assert.equal(keuring.status, 200);
    assert.deepEqual(sim.body.proeven[0].eist, keuring.body.eist);
    if (!scope.land) assert.deepEqual(sim.body.proeven[0].ontbrekendeVoorwaarden, [regel.id]);
  }
  const uitgave = await api('/regels/simulatie', { ...auth, soort: 'uitgave', proeven: [{ waarde: 0 }] });
  assert.deepEqual(uitgave.body.proeven[0].eist, ['geld.goedkeuren']);
  const wijzig = await api('/regel/zet', { ...auth, regelId: regel.id, soort: 'contract', boven: 501,
    land: 'NL', afdeling: 'Verkoop', eist: ['recht'] });
  assert.equal(wijzig.status, 200);
  assert.deepEqual(wijzig.body.regel.historie[0].was, { bovenCenten: 50000, besluitSoort: null,
    land: 'BE', afdeling: 'Inkoop', eist: ['geld.goedkeuren'] });
});

test('15. meegelezen regelversie beschermt wijzigen en verwijderen tegen verouderde invoer', async () => {
  const nieuw = (await api('/werkruimte/maak', { naam: 'Versie proef', land: 'NL' })).body;
  const auth = { werkruimte: nieuw.werkruimte, beheerToken: nieuw.beheerToken };
  const leeg = (await api('/regels', auth)).body;
  const maak = await api('/regel/zet', { ...auth, regelsVersie: leeg.regelsVersie,
    soort: 'contract', boven: 500, eist: ['recht'] });
  assert.equal(maak.status, 200);
  const voor = (await api('/regels', auth)).body;
  assert.equal((await api('/regel/zet', { ...auth, regelsVersie: leeg.regelsVersie,
    regelId: maak.body.regel.id, soort: 'contract', boven: 0, eist: ['recht'] })).status, 409);
  assert.equal((await api('/regel/weg', { ...auth, regelsVersie: leeg.regelsVersie,
    regelId: maak.body.regel.id, reden: 'Verouderd voorstel' })).status, 409);
  assert.deepEqual((await api('/regels', auth)).body, voor);
  const weg = await api('/regel/weg', { ...auth, regelsVersie: voor.regelsVersie,
    regelId: maak.body.regel.id, reden: 'Actuele beslissing' });
  assert.equal(weg.status, 200);
  assert.equal((await api('/regels', auth)).body.regels.length, 0);
});

test('16. een ontwerp wordt eerst vergeleken zonder opslag en daarna via de gewone regelroute gehandhaafd', async () => {
  const nieuw = (await api('/werkruimte/maak', { naam: 'Ontwerp proef', land: 'NL' })).body;
  const auth = { werkruimte: nieuw.werkruimte, beheerToken: nieuw.beheerToken };
  const jurist = await lid(nieuw.werkruimte, nieuw.beheerToken, 'Ontwerp jurist', ['jurist']);
  const voor = (await api('/regels', auth)).body;
  const voorstel = { soort: 'contract', boven: 500, eist: ['geld.goedkeuren'] };
  const proeven = [500, 500.01].map(waarde => ({ waarde }));
  const sim = await api('/regels/simulatie', { ...auth, soort: 'contract', regelsVersie: voor.regelsVersie, voorstel, proeven });
  assert.equal(sim.status, 200);
  assert.equal(sim.body.geactiveerd, false);
  assert.deepEqual(sim.body.huidigeProeven.map(x => x.eist), [[], []]);
  assert.deepEqual(sim.body.proeven.map(x => x.eist), [[], ['geld.goedkeuren']]);
  assert.deepEqual((await api('/regels', auth)).body, voor);
  const opgeslagen = await api('/regel/zet', { ...auth, ...voorstel, regelsVersie: voor.regelsVersie });
  assert.equal(opgeslagen.status, 200);
  for (let i = 0; i < proeven.length; i++) {
    const c = await api('/contract/zet', { ...jurist, titel: 'Ontwerpcontract', soort: 'leverancier',
      wederpartij: 'Proefpartij', waarde: proeven[i].waarde });
    assert.equal(c.status, 200);
    const keuring = await api('/keuring', { ...jurist, soort: 'contract', id: c.body.contract.id });
    assert.deepEqual(keuring.body.eist, sim.body.proeven[i].eist);
  }
  const huidig = (await api('/regels', auth)).body;
  const wijzig = await api('/regels/simulatie', { ...auth, soort: 'contract', regelsVersie: huidig.regelsVersie,
    voorstel: { ...voorstel, regelId: opgeslagen.body.regel.id, boven: 1000 }, proeven });
  assert.equal(wijzig.status, 200);
  assert.deepEqual(wijzig.body.proeven.map(x => x.eist), [[], []]);
  assert.deepEqual(wijzig.body.huidigeProeven.map(x => x.eist), [[], ['geld.goedkeuren']]);
  assert.deepEqual((await api('/regels', auth)).body, huidig);
  assert.equal((await api('/regels/simulatie', { ...auth, soort: 'contract', regelsVersie: voor.regelsVersie,
    voorstel, proeven })).status, 409);
});

test('17. ontwerpen eisen een actuele versie en weigeren extra uitvoeringsvelden en ongeldige regels', async () => {
  const auth = { werkruimte: W, beheerToken: B };
  const voor = (await api('/regels', auth)).body;
  const basis = { ...auth, soort: 'contract', regelsVersie: voor.regelsVersie, proeven: [{ waarde: 501 }] };
  const geldig = { soort: 'contract', boven: 500, eist: ['recht'] };
  const zonderVersie = { ...basis, voorstel: geldig }; delete zonderVersie.regelsVersie;
  assert.equal((await api('/regels/simulatie', zonderVersie)).status, 428);
  for (const voorstel of [null, [], { ...geldig, activeer: true }, { ...geldig, eist: [] },
    { ...geldig, boven: 'onbekend' }, { ...geldig, soort: 'constructor' }, { ...geldig, regelId: '__proto__' },
    { ...geldig, soort: 'uitgave' }]) {
    assert.equal((await api('/regels/simulatie', { ...basis, voorstel })).status, 400);
  }
  assert.equal((await api('/regels/simulatie', { ...basis, voorstel: { ...geldig, regelId: 'onbekend' } })).status, 404);
  for (const invoer of [{ ...geldig, soort: 'constructor' }, { ...geldig, regelId: '__proto__' }])
    assert.equal((await api('/regel/zet', { ...auth, ...invoer })).status, 400);
  assert.deepEqual((await api('/regels', auth)).body, voor);
});

test('18. publicatie gebruikt het persoonsgebonden opgeslagen plan, niet gewijzigde uitvoerinvoer', async () => {
  const nieuw = (await api('/werkruimte/maak', { naam: 'Publicatie proef', land: 'NL' })).body;
  const beheer = { werkruimte: nieuw.werkruimte, beheerToken: nieuw.beheerToken };
  const persoon = await lid(nieuw.werkruimte, nieuw.beheerToken, 'Beheerder op naam', ['directie']);
  const voor = (await api('/regels', beheer)).body;
  const invoer = { regelsVersie: voor.regelsVersie,
    regelVoorstel: { soort: 'contract', boven: 500, eist: ['geld.goedkeuren'] } };
  assert.equal((await api('/handeling/plan', { ...beheer, ...invoer })).status, 403);
  assert.equal((await api('/handeling/plan', { ...persoon, regelVoorstel: invoer.regelVoorstel })).status, 428);
  assert.equal((await api('/handeling/plan', { ...persoon, ...invoer, regelsVersie: 'verouderd' })).status, 409);
  assert.equal((await api('/handeling/plan', { ...persoon, ...invoer,
    regelVoorstel: { ...invoer.regelVoorstel, activeer: true } })).status, 400);
  const p = await api('/handeling/plan', { ...persoon, ...invoer });
  assert.equal(p.status, 200);
  assert.equal(p.body.plan.details.boven, 500);
  assert.deepEqual((await api('/regels', beheer)).body, voor);
  const plan = p.body.plan;
  const uit = await api('/handeling/doe', { ...persoon, planId: plan.id, bevestiging: plan.bevestiging,
    regelVoorstel: { soort: 'contract', boven: 0, eist: ['recht'] }, velden: { boven: 0 }, door: 'Vervalst' });
  assert.equal(uit.status, 200);
  assert.equal(uit.body.resultaat.bovenCenten, 50000);
  assert.deepEqual(uit.body.resultaat.eist, ['geld.goedkeuren']);
  assert.equal(uit.body.actiebon.handeling, 'regel.zet');
  assert.equal(uit.body.actiebon.gelukt, true);
  assert.equal(uit.body.actiebon.door, 'Beheerder op naam');
  assert.equal((await api('/handeling/doe', { ...persoon, planId: plan.id, bevestiging: plan.bevestiging })).status, 404);
});

test('19. een publicatieplan overleeft geen regelwijziging of ingetrokken beheerrecht', async () => {
  const nieuw = (await api('/werkruimte/maak', { naam: 'Publicatie conflict', land: 'NL' })).body;
  const beheer = { werkruimte: nieuw.werkruimte, beheerToken: nieuw.beheerToken };
  const l = (await api('/lid/aanmeld', { werkruimte: nieuw.werkruimte, naam: 'Tijdelijk beheer' })).body;
  await api('/lid/besluit', { ...beheer, lidId: l.lidId, akkoord: true });
  await api('/lid/rollen', { ...beheer, lidId: l.lidId, rollen: ['directie'] });
  const persoon = { werkruimte: nieuw.werkruimte, lidToken: l.lidToken };
  const ontwerp = { soort: 'uitgave', boven: 5000, eist: ['recht'] };
  const plannen = async () => {
    const r = (await api('/regels', beheer)).body;
    const p = await api('/handeling/plan', { ...persoon, regelsVersie: r.regelsVersie, regelVoorstel: ontwerp });
    assert.equal(p.status, 200);
    return p.body.plan;
  };
  const eerste = await plannen();
  await api('/regel/zet', { ...beheer, soort: 'contract', boven: 10, eist: ['recht'] });
  const voor = (await api('/regels', beheer)).body;
  const conflict = await api('/handeling/doe', { ...persoon, planId: eerste.id, bevestiging: eerste.bevestiging });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.actiebon.gelukt, false);
  assert.deepEqual((await api('/regels', beheer)).body, voor);
  const tweede = await plannen();
  await api('/lid/rollen', { ...beheer, lidId: l.lidId, rollen: ['projectleider'] });
  assert.equal((await api('/handeling/doe', { ...persoon, planId: tweede.id, bevestiging: tweede.bevestiging })).status, 403);
  assert.deepEqual((await api('/regels', beheer)).body, voor);
});

test('20. historisch herstel is een nieuwe bevestigde wijziging, geen terugspoelen van actieve contracten', async () => {
  const nieuw = (await api('/werkruimte/maak', { naam: 'Herstel proef', land: 'NL' })).body;
  const beheer = { werkruimte: nieuw.werkruimte, beheerToken: nieuw.beheerToken };
  const persoon = await lid(nieuw.werkruimte, nieuw.beheerToken, 'Herstelbeheerder', ['directie']);
  const eerste = await api('/regel/zet', { ...beheer, soort: 'contract', boven: 100, land: 'NL', afdeling: 'inkoop', eist: ['recht'] });
  assert.equal(eerste.status, 200);
  const regelId = eerste.body.regel.id;
  assert.equal((await api('/regel/zet', { ...beheer, regelId, soort: 'contract', boven: 1000, eist: ['geld.goedkeuren'] })).status, 200);
  const c = (await api('/contract/zet', { ...persoon, titel: 'Bestaande afspraak', wederpartij: 'Testbedrijf',
    soort: 'leverancier', waarde: 500, land: 'NL', afdeling: 'inkoop' })).body.contract;
  await teken(c.id, 'wij', 'Herstelbeheerder', persoon);
  assert.equal((await teken(c.id, 'wederpartij', 'Testbedrijf', persoon)).body.contract.status, 'actief');
  const contracten = (await api('/contracten', persoon)).body;
  const voor = (await api('/regels', beheer)).body;
  const regelVoorstel = { regelId, soort: 'contract', herstelIndex: 0 };
  const sim = await api('/regels/simulatie', { ...persoon, regelsVersie: voor.regelsVersie,
    soort: 'contract', voorstel: regelVoorstel, proeven: [{ waarde: 500, land: 'NL', afdeling: 'inkoop' }] });
  assert.equal(sim.status, 200);
  assert.deepEqual(sim.body.huidigeProeven[0].eist, []);
  assert.deepEqual(sim.body.proeven[0].eist, ['recht']);
  assert.equal((await api('/handeling/plan', { ...persoon, regelsVersie: voor.regelsVersie,
    regelVoorstel: { ...regelVoorstel, boven: 0 } })).status, 400);
  const p = await api('/handeling/plan', { ...persoon, regelsVersie: voor.regelsVersie, regelVoorstel });
  assert.equal(p.status, 200); assert.equal(p.body.plan.details.herstelIndex, 0);
  assert.match(p.body.plan.samenvatting, /Herstel uit historieversie 1/);
  assert.deepEqual((await api('/regels', beheer)).body, voor);
  const plan = p.body.plan;
  const uit = await api('/handeling/doe', { ...persoon, planId: plan.id, bevestiging: plan.bevestiging,
    velden: { boven: 0, herstelIndex: 99 } });
  assert.equal(uit.status, 200);
  const r = uit.body.resultaat;
  assert.equal(r.id, regelId); assert.equal(r.bovenCenten, 10000);
  assert.equal(r.land, 'NL'); assert.equal(r.afdeling, 'inkoop');
  assert.deepEqual(r.eist, ['recht']); assert.equal(r.historie.length, 2);
  assert.equal(r.historie[1].was.bovenCenten, 100000);
  assert.deepEqual((await api('/contracten', persoon)).body, contracten);
  assert.equal((await api('/handeling/doe', { ...persoon, planId: plan.id, bevestiging: plan.bevestiging })).status, 404);
});
