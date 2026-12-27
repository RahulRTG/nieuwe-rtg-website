/* RTG Horeca: VENUE EDGE -- de bestelling die zonder lijn is opgenomen.

   De kassa had zijn offline-rij al; de zaal en de PDA niet, en daar zat een
   echte reden onder: een kassabon is EEN verzoek, een rekening leeft over
   tientallen aanroepen. Opnieuw versturen lost daar niets op.

   De uitweg is niet alles offline maken maar KIEZEN. Van alles wat een
   bediening doet is het OPNEMEN het enige waarbij een netwerkstoring de
   bestelling werkelijk kwijtmaakt; een gang vrijgeven zonder keuken is zinloos,
   en een verzoek komt niet binnen als de telefoon van de gast ook offline is.

   Wat hier vastligt aan de serverkant:

   1. EEN OPGENOMEN BESTELLING KOMT BINNEN ALS "BESTELD", niet als
      "uitgegeven". De keuken moet hem nog maken. Zou hij als geserveerd
      binnenkomen, dan staat er een bord "geserveerd" dat niemand heeft gemaakt.
   2. DE ALLERGIE, DE GANG, HET STATION EN DE STOEL REIZEN MEE. Zonder die
      velden is dit een offline-vangnet dat een gast in gevaar brengt.
   3. ER WORDT NIETS VRIJGEGEVEN. De zaal beslist zelf wanneer de keuken eraan
      begint -- tussen het opnemen en het terugkeren van de lijn kan er van
      alles veranderd zijn.
   4. EEN OPGENOMEN BESTELLING IS NOOIT BETAALD. Een verkochte bardoos mag zijn
      betaling meebrengen; een bestelling waar de gast nog op wacht niet.
   5. DEZELFDE clientId IS DEZELFDE BESTELLING. Twee keer versturen geeft een
      rekening, en de tweede keer wordt GETELD -- stil overslaan zou betekenen
      dat een toestel denkt te hebben opgenomen wat er niet staat.
   6. DE OUDE SOORT VERANDERT NIET. Een verkochte bardoos gedraagt zich precies
      zoals hij zich altijd gedroeg.
   7. EEN OFFLINE RONDE BIJ EEN OPEN TAFEL BLIJFT OP DIE REKENING. Herhalen
      verdubbelt niets; de bar en keuken wachten op expliciete vrijgave.

   Draai: node --experimental-sqlite --test test/horeca-edge.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer } = require('./helper');

let BASE, child, tok;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-edge-'));
const api = (pad, body, token) => fetch(BASE + pad, {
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

const rekVanTafel = async (tafel) => {
  const lijst = (await H('/api/supplier/horeca/rekeningen', { status: 'open' })).body.rekeningen || [];
  const kort = lijst.find(x => x.tafel === tafel);
  return kort ? (await H('/api/supplier/horeca/rekening', { rekeningId: kort.id })).body.rekening : null;
};

const OPGENOMEN = {
  clientId: 'edge-1', soort: 'opgenomen', kanaal: 'tafel', tafel: 'EDGE-1', gasten: 3,
  regels: [
    { naam: 'Tournedos', centen: 3450, aantal: 2, gang: 2, station: 'grill', allergie: 'noten', stoel: 'bij het raam' },
    { naam: 'Gazpacho', centen: 1600, aantal: 1, gang: 1, station: 'koud' }
  ]
};

test('1. een opgenomen bestelling komt binnen als "besteld"', async () => {
  const r = await H('/api/supplier/horeca/offline/sync', { bonnen: [OPGENOMEN] });
  assert.equal(r.status, 200);
  assert.equal(r.body.nieuw, 1);

  const rek = await rekVanTafel('EDGE-1');
  assert.ok(rek, 'de rekening staat er');
  assert.equal(rek.gasten, 3, 'met het aantal gasten');
  assert.equal(rek.regels.length, 2);
  for (const regel of rek.regels) {
    assert.equal(regel.stand, 'besteld', regel.naam + ' moet nog gemaakt worden');
  }
});

test('2. allergie, gang, station en stoel reizen mee', async () => {
  const rek = await rekVanTafel('EDGE-1');
  const t = rek.regels.find(x => x.naam === 'Tournedos');
  assert.equal(t.allergie, 'noten', 'de allergie is het veld dat hier het meest toe doet');
  assert.equal(t.gang, 2);
  assert.equal(t.station, 'grill');
  assert.equal(t.stoel, 'bij het raam');
  assert.equal(t.aantal, 2);
  assert.equal(t.centen, 3450);
});

test('3. er wordt niets vrijgegeven: de keuken ziet hem nog niet', async () => {
  const rek = await rekVanTafel('EDGE-1');
  for (const regel of rek.regels) assert.ok(!regel.vrijAt, regel.naam + ' is niet vrijgegeven');

  const bord = (await H('/api/supplier/horeca/keuken/bord', {})).body.bonnen || [];
  assert.equal(bord.find(x => x.tafel === 'EDGE-1'), undefined,
    'de keuken ziet hem pas als de zaal hem doorstuurt');

  // en de zaal kan hem gewoon doorsturen als zij dat wil
  await H('/api/supplier/horeca/gang/vrij', { rekeningId: rek.id, gang: 1 });
  const na = (await H('/api/supplier/horeca/keuken/bord', {})).body.bonnen || [];
  assert.ok(na.find(x => x.tafel === 'EDGE-1'), 'na de tik van de zaal wel');
});

test('4. een opgenomen bestelling is nooit betaald', async () => {
  await H('/api/supplier/horeca/offline/sync', { bonnen: [Object.assign({}, OPGENOMEN,
    { clientId: 'edge-2', tafel: 'EDGE-2', betaald: true, wijze: 'contant' })] });
  const rek = await rekVanTafel('EDGE-2');
  assert.ok(rek, 'hij staat er');
  assert.equal(rek.status, 'open', 'en hij staat open');
  assert.equal(rek.betalingen.length, 0, 'een gast die nog moet eten, heeft nog niet betaald');
});

test('5. dezelfde clientId is dezelfde bestelling, en dat wordt geteld', async () => {
  const voor = (await H('/api/supplier/horeca/rekeningen', { status: 'open' })).body.rekeningen.length;
  const r = await H('/api/supplier/horeca/offline/sync', { bonnen: [OPGENOMEN] });
  assert.equal(r.body.nieuw, 0, 'geen tweede rekening');
  assert.equal(r.body.dubbel, 1, 'en de herhaling wordt geteld, niet stil overgeslagen');
  const na = (await H('/api/supplier/horeca/rekeningen', { status: 'open' })).body.rekeningen.length;
  assert.equal(na, voor, 'er kwam niets bij');
});

test('6. een verkochte bardoos gedraagt zich precies zoals altijd', async () => {
  await H('/api/supplier/horeca/offline/sync', { bonnen: [{ clientId: 'edge-bar', kanaal: 'bar', tafel: 'EDGE-BAR',
    betaald: true, wijze: 'contant',
    regels: [{ naam: 'Gin-tonic', centen: 1200, aantal: 2, gang: 3, station: 'bar', allergie: 'kinine' }] }] });
  const rek = await rekVanTafel('EDGE-BAR') || (await H('/api/supplier/horeca/rekeningen', { status: 'betaald' })).body.rekeningen
    .find(x => x.tafel === 'EDGE-BAR');
  const vol = (await H('/api/supplier/horeca/rekening', { rekeningId: rek.id })).body.rekening;
  assert.equal(vol.status, 'betaald', 'aan de bar is al betaald');
  assert.equal(vol.regels[0].stand, 'uitgegeven', 'en er valt niets meer te maken');
  assert.equal(vol.regels[0].gang, 0, 'gang, station en allergie horen niet op een bon die niemand meer leest');
  assert.equal(vol.regels[0].station, null);
  assert.equal(vol.regels[0].allergie, null);
});

test('7. twee offline drankjes blijven eenmaal op de bestaande tafelrekening tot vrijgave', async () => {
  const doe = async (pad, body) => {
    const r = await H(pad, body);
    assert.equal(r.status, 200, pad + ': ' + JSON.stringify(r.body));
    return r.body;
  };
  const tafel = 'EDGE-BESTAAND';
  const geopend = await doe('/api/supplier/horeca/rekening/open', { kanaal: 'tafel', tafel, gasten: 6 });
  const rekeningId = geopend.rekening.id;
  const bestaand = await doe('/api/supplier/horeca/rekening/regel', {
    rekeningId, naam: 'Voorgerecht', centen: 1000, aantal: 1, gang: 2, station: 'koud'
  });
  const ronde = {
    clientId: 'edge-bestaand-ronde-1', rekeningId, soort: 'opgenomen', kanaal: 'tafel', tafel, gasten: 6,
    regels: [
      { naam: 'Tonic', centen: 400, aantal: 1, gang: 1, station: 'bar' },
      { naam: 'Espresso', centen: 300, aantal: 1, gang: 1, station: 'koffie' }
    ]
  };

  const ontvangen = await doe('/api/supplier/horeca/offline/sync', { bonnen: [ronde] });
  assert.equal(ontvangen.nieuw, 1);
  assert.equal(ontvangen.dubbel, 0);
  assert.equal(ontvangen.overgeslagen, 0);
  const lijst = await doe('/api/supplier/horeca/rekeningen', { status: 'open' });
  assert.deepEqual(lijst.rekeningen.filter(r => r.tafel === tafel).map(r => r.id), [rekeningId],
    'de offline ronde opent geen tweede rekening voor dezelfde tafel');
  assert.equal(ontvangen.bonnen.length, 1);
  assert.equal(ontvangen.bonnen[0].id, rekeningId, 'de ontvangst verwijst naar de bestaande rekening');

  const rekening = (await doe('/api/supplier/horeca/rekening', { rekeningId })).rekening;
  assert.equal(rekening.gasten, 6);
  assert.equal(rekening.status, 'open');
  assert.equal(rekening.betalingen.length, 0);
  assert.equal(rekening.regels.length, 3, 'het voorgerecht en beide drankjes blijven bewaard');
  assert.deepEqual(rekening.regels.find(r => r.id === bestaand.regel.id), bestaand.regel);
  const drankjes = rekening.regels.filter(r => r.id !== bestaand.regel.id);
  assert.deepEqual(drankjes.map(({ naam, centen, aantal, gang, station }) =>
    ({ naam, centen, aantal, gang, station })), ronde.regels);
  const drankIds = drankjes.map(r => r.id).sort();
  assert.equal(new Set(drankIds).size, 2, 'de drankjes zijn twee afzonderlijke regels');
  for (const regel of drankjes) {
    assert.equal(regel.stand, 'besteld');
    assert.ok(!regel.vrijAt, 'een offline opname geeft niets vrij');
  }

  const herhaald = await doe('/api/supplier/horeca/offline/sync', { bonnen: [ronde] });
  assert.equal(herhaald.nieuw, 0);
  assert.equal(herhaald.dubbel, 1);
  assert.equal(herhaald.overgeslagen, 0);
  const naHerhaling = (await doe('/api/supplier/horeca/rekening', { rekeningId })).rekening;
  assert.deepEqual(naHerhaling.regels, rekening.regels, 'herhaling behoudt regelidentiteit, aantallen en toestand');
  const naLijst = await doe('/api/supplier/horeca/rekeningen', { status: 'open' });
  assert.deepEqual(naLijst.rekeningen.filter(r => r.tafel === tafel).map(r => r.id), [rekeningId]);
  const barVoor = await doe('/api/supplier/horeca/bar', {});
  const keukenVoor = await doe('/api/supplier/horeca/keuken/bord', {});
  assert.deepEqual(barVoor.golven.filter(g => g.tafel === tafel), [], 'de bar wacht op de zaal');
  assert.deepEqual(keukenVoor.bonnen.filter(b => b.tafel === tafel), [], 'de keuken wacht op de zaal');

  const vrijgave = await doe('/api/supplier/horeca/gang/vrij', { rekeningId, gang: 1 });
  assert.equal(vrijgave.vrijgegeven, 2, 'alleen de twee drankjes worden vrijgegeven');
  assert.ok(!vrijgave.rekening.regels.find(r => r.id === bestaand.regel.id).vrijAt,
    'de andere gang blijft wachten');
  const barNa = (await doe('/api/supplier/horeca/bar', {})).golven.filter(g => g.tafel === tafel);
  assert.equal(barNa.length, 1, 'beide drankjes vormen precies één ronde');
  assert.equal(barNa[0].rekeningId, rekeningId);
  assert.deepEqual(barNa[0].regels.map(r => r.regelId).sort(), drankIds);
  assert.equal(barNa[0].regels.reduce((n, r) => n + r.aantal, 0), 2);
  const keukenNa = (await doe('/api/supplier/horeca/keuken/bord', {})).bonnen.filter(b => b.tafel === tafel);
  assert.deepEqual(keukenNa.map(b => b.regelId).sort(), drankIds);
  for (const bon of keukenNa) {
    assert.equal(bon.rekeningId, rekeningId);
    assert.ok(bon.vrijAt, 'het keukenbord toont dezelfde expliciet vrijgegeven regels');
  }
});

test('8. meerdere rondes bewaren tafelhistorie en hun oorspronkelijke ontvangst na betalen', async () => {
  const doe = async (pad, body) => {
    const r = await H('/api/supplier/horeca/' + pad, body);
    assert.equal(r.status, 200, pad + ': ' + JSON.stringify(r.body));
    return r.body;
  };
  const open = await doe('rekening/open', { kanaal: 'tafel', tafel: 'EDGE-RONDES', gasten: 6 });
  const rekeningId = open.rekening.id;
  await doe('fooi', { rekeningId, centen: 100 });
  const verplaatst = (await doe('rekening/verplaats', { rekeningId, naarTafel: 'EDGE-VERPLAATST' })).rekening;
  const ronde = n => ({ clientId: 'edge-rondes-' + n, rekeningId, soort: 'opgenomen',
    tafel: 'EDGE-RONDES', gasten: 99, at: '2026-08-04T12:00:00.000Z',
    regels: [{ naam: 'Ronde ' + n, centen: n * 100, aantal: 1, gang: n, station: 'bar' }] });
  const eerste = await doe('offline/sync', { bonnen: [ronde(1)] });
  const volgende = await doe('offline/sync', { bonnen: [ronde(2), ronde(3)] });
  assert.equal(volgende.nieuw, 2);
  const rekening = (await doe('rekening', { rekeningId })).rekening;
  for (const veld of ['tafel', 'gasten', 'naam', 'geopendAt', 'verplaatsingen', 'fooiCenten', 'betalingen']) {
    assert.deepEqual(rekening[veld], verplaatst[veld], veld + ' blijft van de bestaande rekening');
  }
  assert.equal(rekening.regels.length, 3);
  assert.deepEqual(rekening.regels.map(r => r.at), Array(3).fill(ronde(1).at));
  assert.equal(new Set(rekening.regels.map(r => r.id)).size, 3);
  const betaald = (await doe('betaal', { rekeningId, wijze: 'contant' })).rekening;
  assert.equal(betaald.status, 'betaald');
  const herhaald = await doe('offline/sync', { bonnen: [ronde(1), ronde(2), ronde(3)] });
  assert.equal(herhaald.nieuw, 0); assert.equal(herhaald.dubbel, 3);
  assert.deepEqual(herhaald.bonnen, [...eerste.bonnen, ...volgende.bonnen].map(b => ({ ...b, herhaald: true })),
    'elke ronde geeft haar eigen oorspronkelijke bedrag en regel-ID’s terug');
  assert.deepEqual((await doe('rekening', { rekeningId })).rekening, betaald, 'herhaling wijzigt ook geen rekeningstempel');
  const nieuw = await H('/api/supplier/horeca/offline/sync', { bonnen: [ronde(4)] });
  assert.equal(nieuw.status, 409, 'een nieuwe ronde mag niet op de inmiddels gesloten rekening');
  assert.deepEqual((await doe('rekening', { rekeningId })).rekening, betaald);
});

/* De volgende tegenproeven gebruiken de echte route en horeca-eigenaar, met
   een plaatselijke opslag en reeds vastgestelde zaak/actor. Zij meten geen
   login, maar wel de volledige bronmutatie en save/log op een geweigerd pakket. */
const kopie = v => JSON.parse(JSON.stringify(v));
function offlineProef(data = {}) {
  const db = { data }, routes = new Map(), telling = { save: 0, log: 0 };
  const horeca = require('../server/kern/horeca')({ db, crypto: require('node:crypto') });
  require('../server/routes/supplier/horeca/offline')({
    app: { post(pad, ...handlers) { routes.set(pad, handlers.at(-1)); } }, horeca,
    schoon: require('../server/kern/util').schoon, supplierAuth() {}, sseToSupplier() {},
    save() { telling.save++; }, logActivity() { telling.log++; }
  });
  return { db, horeca, telling, sync(bonnen, code = 'A') {
    const uit = { status: 200 };
    const res = { status(s) { uit.status = s; return this; }, json(b) { uit.body = kopie(b); return this; } };
    routes.get('/api/supplier/horeca/offline/sync')({ body: { bonnen }, supplier: { code }, actor: { name: 'Zaal' } }, res);
    return uit;
  } };
}
const proefRekening = (id, status = 'open') => ({ id, status, kanaal: 'tafel', tafel: 'ZELFDE-TAFEL', gasten: 6,
  regels: [], kortingen: [], betalingen: [], fooiCenten: 0, geopendAt: '2026-12-20T09:00:00.000Z' });
const proefData = () => ({ horeca: {
  A: { rekeningen: { a: proefRekening('a'), dicht: proefRekening('dicht', 'betaald') }, instel: {}, wachtrij: [] },
  B: { rekeningen: { b: proefRekening('b') }, instel: {}, wachtrij: [] }
} });
const proefRonde = (clientId, rekeningId = 'a') => ({ clientId, rekeningId, soort: 'opgenomen',
  tafel: 'ZELFDE-TAFEL', regels: [{ naam: 'Water', centen: 300, aantal: 1, gang: 1, station: 'bar' }] });

test('9. onbekende, vreemde, gesloten of ongeldige rekening weigert het hele pakket zonder fallback', () => {
  for (const [rekeningId, status] of [['onbekend', 404], ['b', 404], ['dicht', 409],
    ['__proto__', 404], ['', 400], [null, 400]]) {
    const p = offlineProef(proefData()), voor = kopie(p.db.data);
    const uit = p.sync([proefRonde('geldig-eerst'), proefRonde('ongeldig-laatst', rekeningId)]);
    assert.equal(uit.status, status, String(rekeningId));
    assert.deepEqual(p.db.data, voor, 'ook de eerdere geldige ronde bleef ongeschreven');
    assert.deepEqual(p.telling, { save: 0, log: 0 });
  }
});

test('10. ontbrekende, onvolledige en verkeerde bronnen worden bij weigering niet aangemaakt of hersteld', () => {
  for (const data of [{}, { horeca: {} }, { horeca: [] }, { horeca: { A: {} } },
    { horeca: { A: { rekeningen: {}, instel: {}, wachtrij: null } } }]) {
    const p = offlineProef(data), voor = kopie(p.db.data);
    const uit = p.sync([proefRonde('mist-rekening')]);
    assert.ok([404, 409].includes(uit.status));
    assert.deepEqual(p.db.data, voor);
    assert.deepEqual(p.telling, { save: 0, log: 0 });
  }
  const p = offlineProef();
  const gelezen = p.horeca.Hlees('A', true);
  assert.deepEqual(gelezen, { rekeningen: {}, instel: {}, wachtrij: [] });
  assert.deepEqual(p.db.data, {});
  const bon = { ...proefRonde('nieuw-zonder-koppeling') }; delete bon.rekeningId;
  assert.equal(p.sync([bon]).status, 200, 'de gewone nieuwe offline bon blijft mogelijk');
  const echt = p.db.data.horeca.A;
  assert.strictEqual(p.horeca.Hlees('A', true), echt);
  assert.strictEqual(p.horeca.Hlees('A'), echt, 'bestaande schrijvers houden de opgeslagen identiteit');
  assert.equal(Object.keys(echt.rekeningen).length, 1);
});

test('11. dezelfde sleutel met gewijzigde inhoud of doel weigert ook eerder geplande nieuwe rondes', () => {
  const p = offlineProef(proefData()), origineel = proefRonde('inhoud-vast');
  assert.equal(p.sync([origineel]).status, 200);
  for (const verander of [b => { b.regels[0].aantal = 2; }, b => { b.regels[0].allergie = 'noten'; },
    b => { b.rekeningId = 'b'; }, b => { b.at = '2026-01-01'; }]) {
    const gewijzigd = kopie(origineel); verander(gewijzigd);
    const voor = kopie(p.db.data), telling = { ...p.telling };
    assert.equal(p.sync([proefRonde('nog-niet-opgeslagen'), gewijzigd]).status, 409);
    assert.deepEqual(p.db.data, voor); assert.deepEqual(p.telling, telling);
  }
  const q = offlineProef(proefData()), voor = kopie(q.db.data), anders = kopie(origineel);
  anders.regels[0].centen = 500;
  assert.equal(q.sync([origineel, anders]).status, 409, 'conflict binnen hetzelfde eerste pakket');
  assert.deepEqual(q.db.data, voor); assert.deepEqual(q.telling, { save: 0, log: 0 });
});

test('12. gelijke rondes binnen één pakket en na herladen houden één ontvangst en dezelfde regels', () => {
  const p = offlineProef(proefData()), ronde = proefRonde('__proto__');
  const eerste = p.sync([ronde, ronde]);
  assert.equal(eerste.status, 200); assert.equal(eerste.body.nieuw, 1); assert.equal(eerste.body.dubbel, 1);
  assert.equal(p.db.data.horeca.A.rekeningen.a.regels.length, 1);
  assert.equal(p.db.data.horeca.A.rekeningen.a.offlineOntvangsten.length, 1);
  const bewaard = kopie(p.db.data), q = offlineProef(kopie(bewaard));
  const weer = q.sync([ronde]);
  assert.deepEqual(weer.body.bonnen, [{ ...eerste.body.bonnen[0], herhaald: true }]);
  assert.deepEqual(q.db.data, bewaard); assert.deepEqual(q.telling, { save: 0, log: 0 });
  const ander = q.sync([{ ...ronde, rekeningId: 'b' }], 'B');
  assert.equal(ander.status, 200); assert.equal(ander.body.nieuw, 1, 'clientId is alleen binnen de eigen zaak uniek');
  assert.equal(ander.body.bonnen[0].id, 'b');
});

test('13. ontvangst blijft geldig als splitsing de oorspronkelijke regels heeft verplaatst', () => {
  const p = offlineProef(proefData()), ronde = proefRonde('voor-splitsing');
  const ontvangen = p.sync([ronde]);
  const r = p.db.data.horeca.A.rekeningen.a;
  p.db.data.horeca.A.rekeningen.deel = { ...proefRekening('deel'), regels: r.regels };
  r.status = 'gesplitst'; r.regels = []; r.gesplitstIn = ['deel'];
  const voor = kopie(p.db.data), telling = { ...p.telling };
  const weer = p.sync([ronde]);
  assert.equal(weer.status, 200); assert.equal(weer.body.dubbel, 1);
  assert.deepEqual(weer.body.bonnen, ontvangen.body.bonnen.map(b => ({ ...b, herhaald: true })));
  assert.deepEqual(p.db.data, voor); assert.deepEqual(p.telling, telling);
});

test('14. historische sleutels zonder inhoudsbewijs geven geen bewezen herhaling of nieuwe koppeling', () => {
  const data = proefData(); data.horeca.A.rekeningen.a.clientId = 'historisch';
  const p = offlineProef(data), voor = kopie(data), bon = { ...proefRonde('historisch') }; delete bon.rekeningId;
  const uit = p.sync([bon]);
  assert.equal(uit.status, 200); assert.equal(uit.body.dubbel, 1);
  assert.equal(uit.body.bonnen[0].inhoudBewezen, false);
  assert.equal(p.sync([proefRonde('historisch')]).status, 409);
  assert.deepEqual(p.db.data, voor); assert.deepEqual(p.telling, { save: 0, log: 0 });
});

test('15. beschadigde ronde, expliciet verkochte koppeling en pakket boven limiet schrijven niets', () => {
  const pakketten = [[proefRonde('geldig'), { ...proefRonde('leeg'), regels: [] }],
    [proefRonde('geldig'), { ...proefRonde('verkocht'), soort: 'verkocht' }],
    Array.from({ length: 201 }, (_, n) => proefRonde('teveel-' + n))];
  for (const bonnen of pakketten) {
    const p = offlineProef(proefData()), voor = kopie(p.db.data);
    assert.equal(p.sync(bonnen).status, 400);
    assert.deepEqual(p.db.data, voor); assert.deepEqual(p.telling, { save: 0, log: 0 });
  }
});

const proefBetaaldeBon = clientId => ({ clientId, soort: 'verkocht', betaald: true, wijze: 'contant',
  fooiCenten: 50, regels: [{ naam: 'Water', centen: 300, aantal: 2 }] });

test('Offlinebron: betaalde bon bindt ontvangst en betaling aan de zaak uit de servercontext', () => {
  const p = offlineProef(proefData()), bon = proefBetaaldeBon('betaald-met-bron');
  bon.zaak = 'B'; bon.bron = { soort: 'horeca-offline', zaak: 'B', rekeningId: 'b', betalingId: 'vreemd' };
  const uit = p.sync([bon]);
  assert.equal(uit.status, 200); assert.equal(uit.body.nieuw, 1);
  const antwoord = uit.body.bonnen[0], r = p.db.data.horeca.A.rekeningen[antwoord.id];
  assert.equal(r.betalingen.length, 1); assert.equal(r.offlineOntvangsten.length, 1);
  const betaling = r.betalingen[0], ontvangst = r.offlineOntvangsten[0];
  const bron = { soort: 'horeca-offline', id: bon.clientId, zaak: 'A', rekeningId: r.id, betalingId: betaling.id };
  assert.deepEqual(antwoord.bron, bron); assert.deepEqual(ontvangst.bron, bron);
  assert.deepEqual(ontvangst.antwoord.bron, bron); assert.deepEqual(betaling.bron, bron);
  assert.notStrictEqual(ontvangst.bron, betaling.bron);
  assert.notStrictEqual(ontvangst.bron, ontvangst.antwoord.bron);
  assert.equal(betaling.centen, 650); assert.equal(antwoord.centen, 650);
  assert.equal(betaling.offline, true); assert.equal(betaling.wijze, 'contant');
  assert.equal(r.clientId, bon.clientId); assert.equal(r.status, 'betaald');
  assert.deepEqual(p.db.data.horeca.B, proefData().horeca.B, 'clientinvoer kiest geen andere zaak');
});

test('Offlinebron: dubbele ontvangst en herladen bewaren de oorspronkelijke betaling na correctie en teruggave', async () => {
  const p = offlineProef(proefData()), bon = proefBetaaldeBon('betaald-eenmaal');
  const eerste = p.sync([bon, bon]);
  assert.equal(eerste.status, 200); assert.equal(eerste.body.nieuw, 1); assert.equal(eerste.body.dubbel, 1);
  const antwoord = eerste.body.bonnen[0]; assert.ok(antwoord.bron);
  const q = offlineProef(kopie(p.db.data)), r = q.db.data.horeca.A.rekeningen[antwoord.id];
  const origineel = kopie(r.betalingen[0]);
  const correctie = require('../server/kern/horeca/correctie')({ horeca: q.horeca });
  const herstel = correctie.corrigeer(r, { regelId: r.regels[0].id, grond: 'vergissing', reden: 'Dubbel aangeslagen', door: 'Zaal' });
  assert.equal(herstel.ok, true);
  const teruggave = require('../server/kern/horeca/teruggave')({ horeca: q.horeca, nu: q.horeca.nu, id: q.horeca.id });
  const terug = await teruggave.uitvoeren(r, { correctieId: r.correcties[0].id, betalingId: origineel.id,
    reden: 'Contant teruggegeven', door: 'Zaal', zaak: 'A', idem: 'herstel-eenmaal' });
  assert.equal(terug.ok, true); assert.equal(terug.terugbetaling.stand, 'uitgevoerd');
  assert.notEqual(q.horeca.totaal(r).teBetalen, antwoord.centen);
  const voor = kopie(q.db.data), weer = q.sync([bon, bon]);
  assert.equal(weer.status, 200); assert.equal(weer.body.nieuw, 0); assert.equal(weer.body.dubbel, 2);
  assert.deepEqual(weer.body.bonnen, [1, 2].map(() => ({ ...antwoord, herhaald: true })));
  assert.equal(r.offlineOntvangsten.length, 1); assert.deepEqual(r.betalingen, [origineel]);
  assert.deepEqual(q.db.data, voor); assert.deepEqual(q.telling, { save: 0, log: 0 });
});

test('Offlinebron: gewijzigde inhoud, gebroken betaalbinding en vreemde zaak weigeren zonder gedeeltelijke opslag', () => {
  const p = offlineProef(proefData()), bon = proefBetaaldeBon('betaald-vast');
  const eerste = p.sync([bon]); assert.equal(eerste.status, 200);
  const antwoord = eerste.body.bonnen[0]; assert.ok(antwoord.bron);
  for (const verander of [b => { b.regels[0].centen++; }, b => { b.wijze = 'pin'; }]) {
    const anders = kopie(bon); verander(anders);
    const voor = kopie(p.db.data), telling = { ...p.telling };
    assert.equal(p.sync([proefRonde('nog-onopgeslagen'), anders]).status, 409);
    assert.deepEqual(p.db.data, voor); assert.deepEqual(p.telling, telling);
  }
  for (const beschadig of [r => { r.offlineOntvangsten[0].bron.zaak = 'B'; },
    r => { delete r.offlineOntvangsten[0].bron; },
    r => { r.offlineOntvangsten[0].antwoord.bron.rekeningId = 'a'; },
    r => { r.betalingen[0].bron.id = 'ander-clientId'; },
    r => { r.betalingen[0].centen++; }, r => { r.betalingen[0].wijze = 'pin'; },
    r => { r.betalingen.push(kopie(r.betalingen[0])); }, r => { r.betalingen = []; }]) {
    const q = offlineProef(kopie(p.db.data)); beschadig(q.db.data.horeca.A.rekeningen[antwoord.id]);
    const voor = kopie(q.db.data);
    assert.equal(q.sync([proefRonde('nog-onopgeslagen'), bon]).status, 409);
    assert.deepEqual(q.db.data, voor); assert.deepEqual(q.telling, { save: 0, log: 0 });
  }
  const vreemd = offlineProef(kopie(p.db.data));
  vreemd.db.data.horeca.B.rekeningen[antwoord.id] = kopie(vreemd.db.data.horeca.A.rekeningen[antwoord.id]);
  const voor = kopie(vreemd.db.data);
  assert.equal(vreemd.sync([bon], 'B').status, 409);
  assert.deepEqual(vreemd.db.data, voor); assert.deepEqual(vreemd.telling, { save: 0, log: 0 });
  const ander = p.sync([bon], 'B'); assert.equal(ander.status, 200);
  assert.equal(ander.body.bonnen[0].bron.zaak, 'B', 'dezelfde clientsleutel mag een eigen ontvangst in een andere zaak hebben');
  for (const code of ['', null, 42, '__proto__']) {
    const q = offlineProef(), leeg = kopie(q.db.data);
    assert.equal(q.sync([bon], code).status, 409);
    assert.deepEqual(q.db.data, leeg); assert.deepEqual(q.telling, { save: 0, log: 0 });
  }
});

test('Offlinebron: historische ontvangst blijft bronloos en een gewone opgenomen ronde krijgt geen betaling', () => {
  const p = offlineProef(proefData()), bon = proefBetaaldeBon('historisch-betaald');
  const eerste = p.sync([bon]); assert.equal(eerste.status, 200);
  const r = p.db.data.horeca.A.rekeningen[eerste.body.bonnen[0].id], ontvangst = r.offlineOntvangsten[0];
  delete ontvangst.bron; delete ontvangst.antwoord.bron; delete r.betalingen[0].bron;
  const q = offlineProef(kopie(p.db.data)), voor = kopie(q.db.data), weer = q.sync([bon]);
  assert.equal(weer.status, 200); assert.equal(weer.body.dubbel, 1);
  assert.equal(Object.hasOwn(weer.body.bonnen[0], 'bron'), false, 'geen achterafbewijs voor oude ontvangsten');
  assert.deepEqual(q.db.data, voor); assert.deepEqual(q.telling, { save: 0, log: 0 });
  const ronde = proefRonde('gewoon-opgenomen'), nieuw = q.sync([ronde]);
  assert.equal(nieuw.status, 200);
  const bron = { soort: 'horeca-offline', id: ronde.clientId, zaak: 'A', rekeningId: 'a', betalingId: null };
  assert.deepEqual(nieuw.body.bonnen[0].bron, bron);
  assert.deepEqual(q.db.data.horeca.A.rekeningen.a.offlineOntvangsten[0].bron, bron);
  assert.deepEqual(q.db.data.horeca.A.rekeningen.a.betalingen, []);
  assert.equal(q.db.data.horeca.A.rekeningen.a.regels[0].stand, 'besteld');
});
