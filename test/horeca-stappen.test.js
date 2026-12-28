/* RTG Horeca: BEREIDINGSSTAPPEN -- een gerecht is zelden één handeling.

   De keten in HORECA.md loopt bestelling -> gang -> gerecht ->
   BEREIDINGSSTAPPEN -> station, en die ene schakel was er niet. Een regel droeg
   één station en één norm, dus rekende de cadans één startmoment terug. Voor een
   tournedos die drie minuten koud gemarineerd wordt, acht minuten grilt en drie
   minuten saus krijgt, is dat één moment voor drie plekken -- en dan begint de
   grill te vroeg of de sauzier te laat.

   Wat hier vastligt:

   1. DE NORM IS DE SOM VAN DE STAPPEN, en er staat geen tweede getal naast. Een
      eigen bereidingstijd naast stappen zou uiteenlopen zodra iemand er één
      aanpast.
   2. GEEN STAPPEN VERANDERT NIETS. Verreweg de meeste gerechten zijn één
      handeling; wie niets invult houdt exact het oude gedrag.
   3. DE STAPPEN LOPEN NA ELKAAR EN NIET PARALLEL. Aannemen dat twee stappen
      tegelijk gaan, maakt de belofte aan de gast korter dan hij is.
   4. ELKE STAP DRAAGT ZIJN EIGEN STARTMOMENT, teruggerekend vanaf de pas. De
      eerste stap begint precies waar het gerecht zonder stappen ook zou zijn
      begonnen -- de som is immers de norm.
   5. WISSEN IS TERUGVALLEN EN GEEN NUL. "Geen stappen" mag nooit "nul minuten"
      betekenen.
   6. EEN HALVE STAP IS GEEN STAP. Zonder station of zonder minuten valt hij weg
      in plaats van als nul mee te tellen.

   Draai: node --experimental-sqlite --test test/horeca-stappen.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer } = require('./helper');

let BASE, child, tokM, tokV;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-stappen-'));
const api = (pad, body, token) => fetch(BASE + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {})
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const M = (pad, body) => api(pad, body, tokM);
const V = (pad, body) => api(pad, body, tokV);

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '' } }));
  const roster = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const mgr = roster.staff.find(x => x.role === 'manager') || roster.staff[0];
  const ander = roster.staff.find(x => x.id !== mgr.id);
  tokM = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: mgr.id, pin: '1234' })).body.token;
  tokV = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: ander.id, pin: '5678' })).body.token;
  assert.ok(tokM && tokV, 'manager en vloer zijn ingelogd');
});
test.after(() => {
  if (child) try { child.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

/* Een tafel met één gerecht, vrijgegeven, zodat de cadans hem ziet. */
async function opTafel(tafel, naam, station) {
  const r = (await M('/api/supplier/horeca/rekening/open', { kanaal: 'tafel', tafel, gasten: 1 })).body.rekening;
  await M('/api/supplier/horeca/rekening/regel', { rekeningId: r.id, naam, prijs: 30, aantal: 1, gang: 1, station });
  await M('/api/supplier/horeca/gang/vrij', { rekeningId: r.id, gang: 1 });
  return r.id;
}
const bord = async () => (await M('/api/supplier/horeca/keuken/bord', {})).body;
const opBord = async (naam) => (await bord()).bonnen.find(x => x.naam === naam);

test('1. de som van de stappen is de bereidingstijd', async () => {
  await opTafel('S1', 'Tournedos', 'warm');
  const zonder = (await M('/api/supplier/horeca/keuken/druk', {})).body;
  assert.ok(zonder.openMinuten >= 12, 'zonder stappen geldt de standaard van het station (14 voor warm)');

  const gezet = await M('/api/supplier/horeca/keuken/stappen', { naam: 'Tournedos', stappen: [
    { station: 'koud', minuten: 3, wat: 'marineren' },
    { station: 'grill', minuten: 8, wat: 'grillen' },
    { station: 'warm', minuten: 3, wat: 'saus afwerken' }
  ] });
  assert.equal(gezet.status, 200);
  assert.equal(gezet.body.minuten, 14, '3 + 8 + 3');
  assert.equal(gezet.body.stappen.length, 3);

  const met = (await M('/api/supplier/horeca/keuken/druk', {})).body;
  assert.equal(met.openMinuten, 14, 'de drukterem rekent met de som en niet met de stationstandaard');
});

test('2. een eigen bereidingstijd verliest van de stappen, en staat er niet naast', async () => {
  await M('/api/supplier/horeca/keuken/tijden', { tijden: { tournedos: 40 } });
  const met = (await M('/api/supplier/horeca/keuken/druk', {})).body;
  assert.equal(met.openMinuten, 14, 'de stappen winnen; er is maar een getal');

  await M('/api/supplier/horeca/keuken/stappen', { naam: 'Tournedos', stappen: [] });
  const na = (await M('/api/supplier/horeca/keuken/druk', {})).body;
  assert.equal(na.openMinuten, 40, 'na wissen valt hij terug op de eigen tijd van de zaak');

  await M('/api/supplier/horeca/keuken/tijden', { tijden: {} });
});

test('3. elke stap draagt zijn eigen startmoment, na elkaar', async () => {
  await M('/api/supplier/horeca/keuken/stappen', { naam: 'Tournedos', stappen: [
    { station: 'koud', minuten: 3, wat: 'marineren' },
    { station: 'grill', minuten: 8, wat: 'grillen' },
    { station: 'warm', minuten: 3, wat: 'saus afwerken' }
  ] });
  const rij = await opBord('Tournedos');
  assert.ok(rij, 'het gerecht staat op het keukenbord');
  assert.ok(Array.isArray(rij.stappen), 'met zijn stappen erbij');
  assert.equal(rij.stappen.length, 3);
  assert.deepEqual(rij.stations, ['koud', 'grill', 'warm'], 'en de stations in volgorde');

  const t = rij.stappen.map(s => Date.parse(s.startOm));
  assert.ok(t[1] > t[0] && t[2] > t[1], 'de stappen lopen na elkaar en niet tegelijk');
  assert.equal((t[1] - t[0]) / 60000, 3, 'de tweede begint precies na de eerste');
  assert.equal((t[2] - t[1]) / 60000, 8, 'en de derde na de tweede');
  assert.equal(Date.parse(rij.startOm), t[0],
    'het startmoment van de regel is dat van de eerste stap; de som is de norm');
  assert.equal(Date.parse(rij.stappen[2].klaarOm) - Date.parse(rij.startOm), 14 * 60000,
    'en het einde van de laatste stap is precies de norm later');
});

test('4. een gerecht zonder stappen verandert niet', async () => {
  await opTafel('S4', 'Gazpacho', 'koud');
  const rij = await opBord('Gazpacho');
  assert.ok(rij, 'hij staat op het bord');
  assert.equal(rij.stappen, null, 'zonder stappen staat er niets');
  assert.equal(rij.stations, null);
  assert.equal(rij.norm, 6, 'en de norm is nog steeds de standaard van het koude station');
});

test('5. een halve stap valt weg in plaats van als nul mee te tellen', async () => {
  const r = await M('/api/supplier/horeca/keuken/stappen', { naam: 'Zeebaars', stappen: [
    { station: 'grill', minuten: 7 },
    { station: '', minuten: 5 },          // geen station
    { station: 'warm', minuten: 0 },      // geen tijd
    { station: 'warm', minuten: 4, wat: 'afwerken' }
  ] });
  assert.equal(r.body.stappen.length, 2, 'twee echte stappen');
  assert.equal(r.body.minuten, 11, '7 + 4, en geen nullen ertussen');
});

test('6. stappen vastleggen is manager-werk', async () => {
  const nee = await V('/api/supplier/horeca/keuken/stappen', { naam: 'Zeebaars', stappen: [{ station: 'grill', minuten: 9 }] });
  assert.ok(nee.status === 403 || nee.status === 401, 'de vloer legt geen planning vast: ' + nee.status);
  const nog = await V('/api/supplier/horeca/keuken/stappen', { naam: 'Zeebaars' });
  assert.equal(nog.status, 200, 'lezen mag wel: een kok hoort te zien wat er staat');
  assert.equal(nog.body.stappen.length, 2, 'en er is niets veranderd');
});

/* ---------- Een stap stuurt het stationsbord ----------
   Tot 23 augustus 2026 stond een gerecht op het bord van het station van de
   REGEL. Een tournedos met een grill-stap stond dus op het warme bord, en de
   grill wist niet dat hij hem moest aanzetten -- precies de fout die de stappen
   moesten oplossen. */

const stationBord = async (station) => (await M('/api/supplier/horeca/keuken/bord', { station })).body;

test('7. een gerecht staat op het bord van ELK station dat eraan werkt', async () => {
  const b = (await M('/api/supplier/horeca/keuken/bord', {})).body;
  const alles = b.bonnen.find(x => x.naam === 'Tournedos');
  assert.ok(alles, 'hij staat op het bord van alles');

  for (const st of ['koud', 'grill', 'warm']) {
    const bord = await stationBord(st);
    assert.ok(bord.bonnen.find(x => x.naam === 'Tournedos'),
      'de tournedos staat op het bord van ' + st);
  }
  const vreemd = await stationBord('frituur');
  assert.equal(vreemd.bonnen.find(x => x.naam === 'Tournedos'), undefined,
    'en niet op een station waar hij niets te zoeken heeft');
});

test('8. elk station ziet ZIJN stap, met wat ervoor en erna komt', async () => {
  const grill = (await stationBord('grill')).bonnen.find(x => x.naam === 'Tournedos');
  assert.ok(grill.mijnStap, 'de grill ziet zijn eigen stap');
  assert.equal(grill.mijnStap.stap.wat, 'grillen');
  assert.equal(grill.mijnStap.stap.minuten, 8, 'acht minuten, niet de veertien van het hele gerecht');
  assert.equal(grill.mijnStap.nummer, 2);
  assert.equal(grill.mijnStap.totaal, 3);
  assert.equal(grill.mijnStap.vorige, 'koud', 'hij weet waar het vandaan komt');
  assert.equal(grill.mijnStap.volgende, 'warm', 'en waar het heen gaat');
  assert.equal(grill.mijnStap.laatste, false);

  const koud = (await stationBord('koud')).bonnen.find(x => x.naam === 'Tournedos');
  assert.equal(koud.mijnStap.vorige, null, 'het eerste station begint');
  assert.equal(koud.mijnStap.stap.minuten, 3);
});

test('9. alleen het LAATSTE station mag de stand zetten', async () => {
  /* Zou de grill "klaar" mogen melden terwijl de saus nog moet, dan staat er
     een bord bij de pas dat niet af is. */
  const warm = (await stationBord('warm')).bonnen.find(x => x.naam === 'Tournedos');
  const grill = (await stationBord('grill')).bonnen.find(x => x.naam === 'Tournedos');
  const koud = (await stationBord('koud')).bonnen.find(x => x.naam === 'Tournedos');

  assert.equal(warm.eigenaarStation, 'warm', 'het laatste station is de eigenaar');
  assert.equal(warm.magZetten, true);
  assert.equal(grill.magZetten, false, 'de grill kijkt mee en zet niet');
  assert.equal(koud.magZetten, false);
});

test('10. de minuten van een stap tellen bij het station van die stap', async () => {
  const druk = (await M('/api/supplier/horeca/keuken/druk', {})).body;
  assert.equal(druk.perStation.grill, 8, 'de grill draagt acht minuten van de tournedos');
  assert.equal(druk.perStation.koud, 3 + 6, 'koud draagt drie van de tournedos plus de gazpacho');
  assert.equal(druk.perStation.warm, 3, 'en het warme station de drie van de saus');
  assert.equal(druk.openMinuten, 20, 'de som blijft 14 + 6, alleen anders verdeeld');
});

test('11. zonder stappen verandert er niets aan de borden', async () => {
  const koud = (await stationBord('koud')).bonnen.find(x => x.naam === 'Gazpacho');
  assert.ok(koud, 'de gazpacho staat op het koude bord, want daar staat zijn regel');
  assert.equal(koud.mijnStap, null, 'zonder stappen is er geen eigen stap');
  assert.equal(koud.magZetten, true, 'en het station van de regel mag gewoon zetten');
  const grill = (await stationBord('grill')).bonnen.find(x => x.naam === 'Gazpacho');
  assert.equal(grill, undefined, 'en hij staat nergens anders');
});

test('12. een gerecht of station met een bijzondere naam telt gewoon mee', async () => {
  /* Een zaak kiest haar eigen namen. Deze ene naam kent elk object al, en dan
     rekende de keuken met iets dat geen getal is: geen minuten, geen bord. */
  await opTafel('S12', 'Constructor', 'constructor');
  const rij = await opBord('Constructor');
  assert.ok(rij, 'het bord gaat open en het gerecht staat erop');
  assert.equal(rij.norm, 12, 'zonder eigen tijd geldt de gewone norm voor een onbekend station');
  const b = await bord();
  assert.equal(b.perStation.constructor, 1, 'het station staat er met een gerecht bij');
  const druk = (await M('/api/supplier/horeca/keuken/druk', {})).body;
  assert.equal(druk.perStation.constructor, 12);
  assert.equal(druk.openMinuten, Object.values(druk.perStation).reduce((t, x) => t + x, 0));
  assert.ok(Number.isFinite(druk.verwachteWachttijd), 'de wachttijd is een getal');
});
