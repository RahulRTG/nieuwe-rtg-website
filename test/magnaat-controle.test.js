/* Het RTG Controleregister: ieder gevonden codepunt heeft dezelfde veilige
   schakelaar, taakmotor en bestuursaudit, terwijl ontbrekend bronbewijs en
   ontbrekende echte gameplay zichtbaar rood blijven. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const path = require('path');
const functies = require('../server/functies');
const maakScanner = require('../server/kern/magnaat-capabilities');
const maakControle = require('../server/kern/magnaat-controle');

const root = path.join(__dirname, '..');

function omgeving() {
  const wereld = {};
  const graph = maakScanner({ root, functies }).scan();
  let saves = 0;
  let tijd = 1700000000000;
  const controle = maakControle({
    wereldState: () => wereld, getGraph: () => graph, crypto,
    save: () => { saves += 1; }, nu: () => ++tijd
  });
  return { wereld, graph, controle, saves: () => saves };
}

const boardroom = { key: 'user-eigenaar', boardroom: true, rol: 'Boardroom-regisseur' };
const serviceMedewerker = { key: 'user-service', kantoorId: 'klantenservice', rol: 'Klantenservice-medewerker' };
const serviceCoordinator = { key: 'user-coordinator', kantoorId: 'klantenservice', rol: 'Klantenservice-coördinator' };
const serviceTrainee = { key: 'user-trainee', kantoorId: 'klantenservice', rol: 'Trainee' };

test('korte samenvatting leest een begrensde actuele stand, ook bij duizenden punten', () => {
  const kantoren = [{ id: 'klantenservice', naam: 'Klantenservice' }, { id: 'intern', naam: 'Intern' }];
  const graph = { kantoren, controlepunten: Array.from({ length: 10000 }, (_, i) => ({
    id: 'punt-' + i, soort: 'api', sleutel: 'route-' + i, kantoor: kantoren[i % 2],
    rol: 'Klantenservice-medewerker', risico: 'groen', functieIds: []
  })) };
  const wereld = {}; let reads = 0;
  const controle = maakControle({ wereldState: () => { reads++; return wereld; }, getGraph: () => graph, crypto });
  const s = controle._state();
  s.taken = [
    { id: 'eigen', puntId: 'punt-0', toegewezenRol: serviceMedewerker.rol, status: 'open' },
    { id: 'ander-kantoor', puntId: 'punt-1', toegewezenRol: serviceMedewerker.rol, status: 'open' },
    { id: 'andere-rol', puntId: 'punt-2', toegewezenRol: 'Andere medewerker', status: 'open' }
  ];
  reads = 0;
  let r = controle.korteSamenvatting(serviceMedewerker);
  assert.equal(r.totaal, 5000); assert.equal(r.takenOpen, 1);
  assert.ok(reads <= 2, 'samenvatting herleest de wereld ' + reads + ' keer');
  // Geen cache over verzoeken: een herindeling en een afgeronde taak tellen direct mee.
  s.overrides['punt-1'] = { kantoorId: 'klantenservice', status: 'aandacht' };
  s.taken[0].status = 'klaar';
  reads = 0;
  r = controle.korteSamenvatting(serviceMedewerker);
  assert.equal(r.totaal, 5001); assert.equal(r.aandacht, 1); assert.equal(r.takenOpen, 1);
  assert.ok(reads <= 2, 'ook de volgende stand blijft begrensd');
  const alles = controle.korteSamenvatting(boardroom);
  assert.equal(alles.totaal, 10000); assert.equal(alles.takenOpen, 2);
});

/* Het spelersoverzicht (POST /api/member/magnaat/overzicht) vraagt bij elk
   openen deze samenvatting. Om te weten welke punten van het eigen kantoor
   zijn, werd ELK punt van het huis volledig gekopieerd, met zijn kantoor erin:
   ruim achtduizend kopieen om er een veld van te lezen, 20 ms in een adem op de
   lus (De Beproeving, 17 december 2026). Het kantoor wordt nu gelezen zonder
   kopie; alleen de eigen punten worden nog een keer gekopieerd, voor hun stand.

   Zakt als: de selectie weer per punt puntMetOverride() roept (dan telt de
   proef alle achtduizend punten erbij), een herindeling niet meer meetelt, of een
   override zonder bestaand kantoor het punt uit zijn eigen kantoor haalt. */
test('de korte samenvatting van een kantoor kopieert alleen de punten van dat kantoor', () => {
  const kantoren = [{ id: 'klantenservice', naam: 'Klantenservice' }, { id: 'intern', naam: 'Intern' }];
  let gekopieerd = 0;
  const graph = { kantoren, controlepunten: Array.from({ length: 8000 }, (_, i) => new Proxy({
    id: 'punt-' + i, soort: 'api', sleutel: 'route-' + i, kantoor: kantoren[i % 4 ? 1 : 0],
    rol: 'Klantenservice-medewerker', risico: 'groen', functieIds: []
  }, { ownKeys(doel) { gekopieerd++; return Reflect.ownKeys(doel); } })) };
  const wereld = {};
  const controle = maakControle({ wereldState: () => wereld, getGraph: () => graph, crypto });
  const s = controle._state();
  s.overrides['punt-1'] = { kantoorId: 'klantenservice', status: 'aandacht' };   // heringedeeld: erbij
  s.overrides['punt-2'] = { kantoorId: 'klantenservice' };                       // heringedeeld: erbij
  s.overrides['punt-4'] = { kantoorId: 'intern' };                               // heringedeeld: eraf
  s.overrides['punt-8'] = { kantoorId: 'bestaat-niet' };                         // onbekend kantoor: blijft waar de scan hem zette
  s.overrides['punt-12'] = { status: 'onderhoud' };                              // override zonder kantoor: blijft
  gekopieerd = 0;
  const r = controle.korteSamenvatting(serviceMedewerker);
  assert.deepEqual([r.totaal, r.aandacht, r.onderhoud, r.operationeel], [2001, 1, 1, 1999],
    'tweeduizend eigen punten, twee erbij en een eraf; de standen van de overrides tellen mee');
  assert.equal(gekopieerd, 2001, 'elk eigen punt een keer gekopieerd en geen enkel punt van een ander kantoor');
  /* De boardroom ziet alles en kopieert dus alles; dat is het werk zelf. */
  gekopieerd = 0;
  assert.equal(controle.korteSamenvatting(boardroom).totaal, 8000);
  assert.equal(gekopieerd, 8000);
});

test('meerdere dekkingsgaten leveren taken op met hun actuele punt en kantoor', () => {
  const { controle, graph } = omgeving();
  let r;
  assert.doesNotThrow(() => { r = controle.planGaten(boardroom, { limiet: 3 }); });
  assert.equal(r.ok, true);
  assert.equal(r.aangemaakt, 3, 'de planner moet meerdere taken tegelijk kunnen teruggeven');
  assert.equal(new Set(r.taken.map(t => t.id)).size, 3);
  for (const taak of r.taken) {
    const punt = graph.controlepunten.find(p => p.id === taak.puntId);
    assert.equal(taak.punt.naam, punt.naam);
    assert.equal(taak.kantoor.id, punt.kantoor.id);
  }
  const eerste = r.taken[0];
  const nieuwKantoor = graph.kantoren.find(k => k.id !== eerste.kantoor.id);
  assert.equal(controle.zet(boardroom, eerste.puntId, { kantoorId: nieuwKantoor.id }).ok, true);
  const herlezen = controle.overzicht(boardroom).taken.find(t => t.id === eerste.id);
  assert.equal(herlezen.kantoor.id, nieuwKantoor.id, 'een latere lezing gebruikt de actuele stand');
});

for (const wijziging of [{ aan: false, status: 'ongeldig' }, { status: 'aandacht', teststatus: 'ongeldig' }]) {
  test('een afgewezen samengestelde wijziging laat bestaande overrides intact: ' + JSON.stringify(wijziging), () => {
    const { controle, graph, saves } = omgeving();
    const punt = graph.controlepunten[0];
    assert.equal(controle.zet(boardroom, punt.id, { status: 'operationeel' }).ok, true);
    const voor = structuredClone(controle._state()), aantal = saves();
    const r = controle.zet(boardroom, punt.id, wijziging);
    assert.equal(r.status, 400);
    assert.deepEqual(controle._state(), voor, 'ook zonder save mag een afgewezen wijziging geen geheugenstand veranderen');
    assert.equal(saves(), aantal);
  });
}

test('letterlijk iedere API, scherm, functievlag en procesfamilie heeft één controlepunt', () => {
  const { graph, controle } = omgeving();
  const d = controle.overzicht(boardroom, { limiet: 10 });
  assert.equal(d.dekking.api, graph.endpoints.length);
  assert.equal(d.dekking.schermen, graph.apps.length);
  assert.equal(d.dekking.functies, functies.FUNCTIES.length);
  assert.equal(d.dekking.werkprocessen, graph.workflows.length);
  assert.equal(d.dekking.totaal, graph.endpoints.length + graph.apps.length + functies.FUNCTIES.length + graph.workflows.length);
  assert.equal(d.dekking.gekoppeld < d.dekking.totaal, true,
    'gevonden is niet hetzelfde als volledig gekoppeld');
  assert.ok(d.dekking.percentage > 0 && d.dekking.percentage < 100);
  assert.ok(d.dekking.totaal >= 2500);
  assert.equal(new Set(graph.controlepunten.map(p => p.id)).size, graph.controlepunten.length);
});

test('ieder soort codepunt deelt aantoonbaar de trainingsschakelaar, taakmotor en bestuursaudit', () => {
  const { graph, controle } = omgeving();
  for (const soort of ['api', 'scherm', 'functie', 'werkproces']) {
    const punt = graph.controlepunten.find(p => p.soort === soort);
    assert.ok(punt, soort + ' ontbreekt in de scan');
    assert.equal(punt.dekking.waarden.schakelaar, true);
    assert.equal(punt.dekking.waarden.taak, true);
    assert.equal(punt.dekking.waarden.proef, true);
    assert.equal(punt.dekking.waarden.audit, true);
    assert.equal(punt.signalen.controleproef, true);
    assert.equal(punt.signalen.bestuursaudit, true);

    const gezet = controle.zet(boardroom, punt.id, { aan: false });
    assert.equal(gezet.ok, true);
    assert.equal(controle.beschikbaar(soort, punt.sleutel), false);
    const taak = controle.taakMaak(boardroom, punt.id, { titel: 'Bewijs ' + soort });
    assert.equal(taak.ok, true);
  }
  const log = controle._state().audit;
  assert.equal(log.filter(x => x.actie === 'controlepunt-gewijzigd').length, 4);
  assert.equal(log.filter(x => x.actie === 'testtaak-gemaakt').length, 4);
  assert.ok(log.every(x => x.actor === boardroom.key));
});

test('een kantoor ziet alleen zijn eigen punten en een medewerker kan niet schakelen', () => {
  const { controle } = omgeving();
  const d = controle.overzicht(serviceMedewerker, { limiet: 100 });
  assert.ok(d.samenvatting.totaal > 0);
  assert.ok(d.punten.every(p => p.kantoor.id === 'klantenservice'));
  assert.ok(d.punten.every(p => p.rechten.magZien));
  const fout = controle.zet(serviceMedewerker, d.punten[0].id, { aan: false });
  assert.equal(fout.status, 403);
  const trainee = controle.overzicht(serviceTrainee, { limiet: 10 });
  assert.ok(trainee.punten.every(p => !p.rechten.magUitvoeren));
});

test('een coördinator beheert groen en geel in het eigen kantoor maar nooit rode punten', () => {
  const { graph, controle } = omgeving();
  const groen = graph.controlepunten.find(p => p.kantoor.id === 'klantenservice' && p.risico !== 'rood');
  const uit = controle.zet(serviceCoordinator, groen.id, { aan: false });
  assert.equal(uit.ok, true);
  assert.equal(uit.punt.aan, false);
  assert.equal(uit.punt.status, 'gestopt');
  assert.equal(uit.punt.productieGewijzigd, false);
  const rood = graph.controlepunten.find(p => p.risico === 'rood');
  const verkeerdeCoordinator = { key: 'coordinator-rood', kantoorId: rood.kantoor.id, rol: rood.kantoor.naam + '-coördinator' };
  const geweigerd = controle.zet(verkeerdeCoordinator, rood.id, { status: 'onderhoud' });
  assert.equal(geweigerd.status, 403);
});

test('de boardroom kan rode punten bedienen en de verantwoordelijke ruimte herstellen', () => {
  const { graph, controle } = omgeving();
  const punt = graph.controlepunten.find(p => p.risico === 'rood' && p.kantoor.id !== 'intern');
  const oudKantoor = punt.kantoor.id;
  const r = controle.zet(boardroom, punt.id, { kantoorId: 'intern', rol: 'Intern & IT-coördinator', status: 'aandacht' });
  assert.equal(r.ok, true);
  assert.equal(r.punt.kantoor.id, 'intern');
  assert.equal(r.punt.rol, 'Intern & IT-coördinator');
  assert.equal(r.punt.status, 'aandacht');
  assert.equal(r.punt.productieGewijzigd, false);
  const oudOverzicht = controle.overzicht({ key: 'oud', kantoorId: oudKantoor, rol: punt.kantoor.naam + '-coördinator' }, { limiet: 100 });
  const nieuwOverzicht = controle.overzicht({ key: 'nieuw', kantoorId: 'intern', rol: 'Intern & IT-coördinator' }, { limiet: 100 });
  assert.equal(oudOverzicht.punten.some(p => p.id === punt.id), false);
  assert.equal(nieuwOverzicht.punten.some(p => p.id === punt.id), true);
});

test('coördinatoren maken taken en alleen de toegewezen kantoorrol rondt ze met bewijs af', () => {
  const { graph, controle } = omgeving();
  const punt = graph.controlepunten.find(p => p.kantoor.id === 'klantenservice' && p.risico !== 'rood');
  const gemaakt = controle.taakMaak(serviceCoordinator, punt.id, {
    toegewezenRol: 'Klantenservice-medewerker', prioriteit: 'hoog',
    titel: 'Controleer deze servicefunctie'
  });
  assert.equal(gemaakt.ok, true);
  assert.equal(gemaakt.taak.status, 'open');
  const ander = controle.taakZet({ key: 'hr', kantoorId: 'hr', rol: 'HR-medewerker' }, gemaakt.taak.id, 'klaar', 'Alles is goed getest.');
  assert.equal(ander.status, 403);
  const zonderBewijs = controle.taakZet(serviceMedewerker, gemaakt.taak.id, 'klaar', 'kort');
  assert.equal(zonderBewijs.status, 400);
  const klaar = controle.taakZet(serviceMedewerker, gemaakt.taak.id, 'klaar', 'Werking, grensgeval en overdracht zijn in de trainingskopie getest.');
  assert.equal(klaar.ok, true);
  assert.equal(klaar.taak.status, 'klaar');
  assert.equal(klaar.punt.teststatus, 'geslaagd');
  const eigen = controle.overzicht(serviceMedewerker, { limiet: 10 });
  assert.equal(eigen.taken.some(t => t.id === gemaakt.taak.id), true);
});

test('filters en paginering houden duizenden knoppen beheersbaar', () => {
  const { controle } = omgeving();
  const bank = controle.overzicht(boardroom, { kantoorId: 'bank', soort: 'api', zoek: 'rekening', pagina: 1, limiet: 10 });
  assert.equal(bank.punten.length <= 10, true);
  assert.ok(bank.punten.every(p => p.kantoor.id === 'bank' && p.soort === 'api'));
  assert.ok(bank.punten.every(p => [p.naam, p.route, p.sleutel, p.bestand, p.rol].join(' ').toLowerCase().includes('rekening')));
  assert.ok(bank.paginering.totaal >= bank.punten.length);
});

test('een medewerker test veilig de echte bedrading van een eigen ingeschakeld codepunt', () => {
  const { graph, controle } = omgeving();
  const punt = graph.controlepunten.find(p => p.kantoor.id === 'klantenservice' && p.soort === 'api' && p.risico !== 'rood');
  const getest = controle.zelftest(serviceMedewerker, punt.id);
  assert.equal(getest.ok, true);
  assert.equal(getest.geslaagd, true);
  assert.ok(getest.controles.length >= 5);
  assert.match(getest.bewijs, /productie is niet aangeroepen/i);
  assert.equal(getest.punt.teststatus, 'geslaagd');
  controle.zet(serviceCoordinator, punt.id, { aan: false });
  assert.equal(controle.zelftest(serviceMedewerker, punt.id).status, 423);
  const anderPunt = graph.controlepunten.find(p => p.kantoor.id === 'klantenservice' && p.id !== punt.id);
  assert.equal(controle.zelftest(serviceTrainee, anderPunt.id).status, 403);
});

test('de veilige zelftest slaagt voor ieder automatisch gevonden codepunt', () => {
  const { graph, controle } = omgeving();
  for (const punt of graph.controlepunten) {
    const resultaat = controle.zelftest(boardroom, punt.id);
    assert.equal(resultaat.geslaagd, true, punt.naam + ' moet volledig bedraad zijn');
  }
});
