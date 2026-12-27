/* WELKE WERKRUIMTE SPREEKT VOOR WELKE ZAAK (server/bedrijf/zaakketen.js), en
   wat er gebeurt als een schakel breekt.

   Een koppeling is een aantekening van toen; bevoegdheid is van nu. Iemand
   vertrekt, verliest zijn rol of verkoopt zijn zaak, en niemand zet daarna met
   de hand iets los. Deze toets breekt daarom elke schakel een voor een en kijkt
   op ALLE deuren die langs de keten gaan: tickets lezen, op een ticket antwoorden,
   kansen, projecten, en de lijst werkruimtes die de balie gebruikt.

   De tegenproef staat steeds vooraan: met een hele keten geven dezelfde deuren
   wel iets terug. Een lege lijst zegt pas iets als hij niet altijd leeg is.

   Toets 9 gaat over de eerste schakel alleen: wie van de rekening van een entiteit
   betaalt (server/bedrijf/entiteitkoppeling.js), heeft geen onderneming nodig, wel
   een eigenaar die er nu werkt.

   Draai: node --test test/zaakketen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('./lib/werkruimteketen');
const KETEN = require('../server/bedrijf/zaakketen');

const NU = '2026-12-20T12:00:00.000Z';

/* Alle deuren tegelijk op een werkruimte met van elk een ding erin. */
function deuren({ ruimte, kern, tenants } = {}) {
  const w = K.ruimte('W1A2B3', Object.assign({
    tickets: { t1: { id: 't1', onderwerp: 'Lift', tekst: 'Stuk', melder: 'Rode Vos', prioriteit: 'hoog', status: 'open', reacties: [], eersteReactieAt: null, at: NU } },
    kansen: { k1: { id: 'k1', klant: 'Atelier', titel: 'Kassa', fase: 'offerte', at: NU, historie: [] } },
    projecten: { p1: { id: 'p1', naam: 'Uitrol', status: 'loopt', mijlpalen: [] } }, taken: {}
  }, ruimte));
  const ruimtes = { W1A2B3: w }, db = { data: { tenants: tenants || {}, werkruimtes: ruimtes } };
  let bewaard = 0;
  const sctx = { app: { post() {} }, db, kern: kern || K.kern(), save: () => { bewaard++; }, nu: () => NU, rid: () => 'r1',
    schoon: (v, n) => String(v == null ? '' : v).slice(0, n), werkPoort: () => null, log() {}, startBron() {}, zetWie: () => ({}),
    eigenVeld: (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined),
    voortgang: () => ({ taken: 0, klaar: 0, teLaat: 0 }), W: () => ruimtes, werkruimtesKijk: () => ruimtes };
  const service = require('../server/bedrijf/service')(sctx), werk = require('../server/bedrijf/zaakwerk')(sctx);
  const zoek = KETEN.zoekers(sctx.kern, db);
  return { w, db, zoek, bewaard: () => bewaard,
    alles: (zaak = 'ZAAK') => ({ tickets: service.zaakTickets(zaak).length, kansen: werk.zaakKansen(zaak).length,
      projecten: werk.zaakProjecten(zaak).length, codes: werk.zaakRuimtecodes(zaak) }),
    antwoord: () => service.zaakReactie('ZAAK', 'W1A2B3:t1', 'Komt goed.', 'Marta') };
}
const DICHT = { tickets: 0, kansen: 0, projecten: 0, codes: [] };
const OPEN = { tickets: 1, kansen: 1, projecten: 1, codes: ['W1A2B3'] };

function moetDicht(wat, opties) {
  const d = deuren(opties);
  assert.deepEqual(d.alles(), DICHT, wat);
  assert.match(d.antwoord().error, /hoort niet \(meer\)/, wat + ': antwoorden kan ook niet');
  assert.deepEqual(d.w.tickets.t1.reacties, [], wat);
  assert.equal(d.w.tickets.t1.eersteReactieAt, null, wat + ': de reactieklok loopt door');
  assert.equal(d.bewaard(), 0, wat);
}

test('0. tegenproef: met een hele keten geven alle deuren iets terug, en een antwoord landt', () => {
  const d = deuren();
  assert.deepEqual(d.alles(), OPEN);
  assert.deepEqual(d.alles('ANDERE'), DICHT, 'maar alleen voor de zaak die erbij hoort');
  for (const leeg of ['', null]) assert.deepEqual(d.alles(leeg), DICHT, 'zonder zaakcode niets');
  assert.deepEqual(KETEN.ruimtesVanZaak({ W1A2B3: d.w }, undefined, d.zoek), []);
  assert.equal(d.antwoord().ok, true);
  assert.equal(d.w.tickets.t1.reacties.length, 1);
});

test('1. de koppeling zelf: een vreemde eigenaar, een andere zaak of een ontbrekende schakel', () => {
  const met = (entiteiten, ondernemingen) => ({ kern: K.kern({ entiteiten, ondernemingen }) });
  const E = (over) => ({ E1: K.entiteit('E1', over) }), O = (over) => ({ O1: K.onderneming('O1', over) });
  moetDicht('de entiteit is van een ander', met(E({ eigenaar: 'user-8' }), O()));
  moetDicht('de onderneming is van een ander', met(E(), O({ eigenaar: 'user-8' })));
  moetDicht('de onderneming hoort bij een andere zaak', met(E(), O({ supplierCode: 'ANDERE' })));
  moetDicht('de onderneming heeft geen zaak', met(E(), O({ supplierCode: null })));
  moetDicht('de entiteit wijst geen onderneming aan', met(E({ onderneming: null }), O()));
  moetDicht('de onderneming bestaat niet meer', met(E(), {}));
  moetDicht('de entiteit bestaat niet meer', met({}, O()));
  moetDicht('niemand is eigenaar', met(E({ eigenaar: null }), O({ eigenaar: null })));
  moetDicht('de werkruimte hangt aan geen entiteit', { ruimte: { entiteitId: null } });
  for (const kern of [{}, { concernWerk: {} }, { ondernemingVind: () => null }]) moetDicht('de laag bestaat niet', { kern });
});

test('2. de eigenaar en de werkruimte: weg, uit dienst, geschorst, zonder rol of met een verlopen rol', () => {
  const lid = (over) => ({ ruimte: { leden: { L1: K.lid('L1', over) } } });
  moetDicht('hij staat er niet meer in', { ruimte: { leden: {} } });
  for (const status of ['uit dienst', 'wacht', 'afgewezen', undefined]) moetDicht('status ' + status, lid({ status }));
  moetDicht('zijn account is losgemaakt', lid({ rtgKey: null }));
  moetDicht('hij heeft geen rol meer', lid({ rollen: [] }));
  const at = K.BEGIN;
  moetDicht('zijn rol draagt het recht niet', lid({ rollen: [{ id: 'jurist', at }] }));
  moetDicht('zijn rol is verlopen', lid({ rollen: [{ id: 'directie', tot: '2020-01-01', at }] }));
  moetDicht('zijn rol begint nog', lid({ rollen: [{ id: 'directie', van: '2999-01-01', at }] }));
  moetDicht('hij staat er twee keer in: geen eenduidig lid', { ruimte: { leden: { L1: K.lid('L1'), L2: K.lid('L2', { status: 'uit dienst', rollen: [] }) } } });
  assert.deepEqual(deuren(lid({ rollen: [{ id: 'directie', van: '2020-01-01', tot: '2999-01-01', at }] })).alles(), OPEN, 'een rol die nu loopt telt wel');
});

test('3. de eigenaar en de zaak: hij moet er NU beheerder zijn', () => {
  const staf = (rij) => ({ kern: K.kern({ staf: { ZAAK: rij } }) });
  moetDicht('hij werkt er niet meer', staf({}));
  moetDicht('hij is gewoon medewerker', staf({ 7: { role: 'staff' } }));
  moetDicht('een ander is er beheerder', staf({ 8: { role: 'manager' } }));
  const zonder = K.kern(); delete zonder.accounts;
  moetDicht('het register ontbreekt', { kern: zonder });
  assert.equal(KETEN.beheertZaak(K.kern().accounts, 'ZAAK', 'gast-7'), false, 'een sleutel zonder account is niemand');
  assert.equal(KETEN.beheertZaak(K.kern().accounts, 'ZAAK', 'user-7'), true);
});

test('3b. zijn plek bij de zaak blijft staan als zijn account weg is: die plek alleen is niet genoeg', () => {
  /* "Verwijder mijn gegevens" en een intrekking door zijn organisatie raken het
     account en niet de regel in het personeelsregister. */
  const account = (rekeningen) => ({ kern: K.kern({ rekeningen }) });
  moetDicht('zijn account bestaat niet meer', account({ 8: { id: 8, actief: 1 } }));
  moetDicht('zijn account is uitgezet', account({ 7: { id: 7, actief: 0 } }));
  assert.deepEqual(deuren(account({ 7: { id: 7 } })).alles(), OPEN, 'een account van voor de kolom staat gewoon aan');
  for (const mist of ['getUserById', 'isActief']) {
    const kern = K.kern(); delete kern.accounts[mist];
    moetDicht('zonder ' + mist + ' is niet vast te stellen of het account er nog is', { kern });
  }
  const sync = require('../server/scim/user-sync'), echt = sync.geblokkeerd;
  sync.geblokkeerd = (key) => key === 'user-7';
  try { moetDicht('zijn organisatie trok het account in, en die intrekking loopt nog', {}); } finally { sync.geblokkeerd = echt; }
  assert.deepEqual(deuren().alles(), OPEN);
});

test('4. de keuze: standaard uit, en gebonden aan de zaak, de entiteit en het lid', () => {
  moetDicht('nooit aangezet, zoals elke koppeling die er al lag', { ruimte: { zaakLeest: undefined } });
  moetDicht('aangezet voor een andere zaak', { ruimte: { zaakLeest: K.keuze({ zaak: 'ANDERE' }) } });
  moetDicht('aangezet toen er een andere entiteit aan hing', { ruimte: { zaakLeest: K.keuze({ entiteit: 'E0' }) } });
  moetDicht('aangezet door een lid dat er nu niet meer voor instaat', { ruimte: { zaakLeest: K.keuze({ lid: 'L9' }) } });
  // twee zaken: de keuze voor de ene opent de andere niet, ook niet als de onderneming van zaak wisselt
  const verkast = K.kern({ ondernemingen: { O1: K.onderneming('O1', { supplierCode: 'ANDERE' }) }, staf: { ZAAK: { 7: { role: 'manager' } }, ANDERE: { 7: { role: 'manager' } } } });
  const d = deuren({ kern: verkast });
  assert.deepEqual(d.alles('ZAAK'), DICHT);
  assert.deepEqual(d.alles('ANDERE'), DICHT, 'de nieuwe zaak leest pas mee als iemand dat opnieuw kiest');
});

/* De keuze van K.keuze() viel op 1 december; alles begon op 1 november. Wie tussendoor
   weg was, heeft een begin van NA zijn keuze. Zonder deze regel zette degene die hem
   weer toeliet ook zijn keuze weer aan. */
const NA = '2026-12-10T09:00:00.000Z', VOOR = '2026-11-20T09:00:00.000Z';
const TERUG = [
  ['hij was uit dienst en is weer toegelaten', { toegelatenAt: NA }],
  ['zijn rol was weg en is teruggegeven', { rollen: [{ id: 'directie', at: NA }] }],
  ['zijn rol liep af en begon later opnieuw', { rollen: [{ id: 'directie', at: K.BEGIN, tot: '2026-12-05' }, { id: 'directie', at: K.BEGIN, van: '2026-12-10' }] }],
  ['van zijn rol is niet bekend sinds wanneer', { rollen: [{ id: 'directie' }] }]
];
const GEBLEVEN = [
  ['toegelaten voor de keuze', { toegelatenAt: VOOR }],
  ['een tweede rol met hetzelfde recht kwam er later bij', { rollen: [{ id: 'directie', at: K.BEGIN }, { id: 'directie', at: NA }] }],
  ['een rol erbij, een rol eraf', { rollen: [{ id: 'hr', at: NA }, { id: 'directie', at: VOOR, van: '2026-11-01', tot: '2999-01-01' }] }]
];

test('4b. wie wegging en terugkomt, kiest opnieuw: in de werkruimte en bij de zaak', () => {
  for (const [wat, over] of TERUG) moetDicht(wat, { ruimte: { leden: { L1: K.lid('L1', over) } } });
  for (const [wat, over] of GEBLEVEN) assert.deepEqual(deuren({ ruimte: { leden: { L1: K.lid('L1', over) } } }).alles(), OPEN, wat);
  const staf = (rij) => ({ kern: K.kern({ staf: { ZAAK: { 7: Object.assign({ role: 'manager' }, rij) } } }) });
  moetDicht('hij ging uit het team van de zaak en is er later weer bij gezet', staf({ created_at: NA }));
  moetDicht('sinds wanneer hij in het team zit is niet bekend', staf({ created_at: null }));
  assert.deepEqual(deuren(staf({ created_at: VOOR })).alles(), OPEN, 'hij stond er al voor zijn keuze');
  moetDicht('een keuze zonder moment', { ruimte: { zaakLeest: K.keuze({ at: undefined }) } });
});

test('5. de werkruimte zelf: gesloten tenant, dubbele tenant of Werk OS dicht', () => {
  const tenant = (over) => Object.assign({ org: 'T1', werkruimtes: ['W1A2B3'], actief: true, levensloop: { stand: 'actief' } }, over);
  assert.deepEqual(deuren({ tenants: { T1: tenant() } }).alles(), OPEN);
  assert.deepEqual(deuren({ tenants: { T1: tenant({ levensloop: { stand: 'opzegging' } }) } }).alles(), OPEN, 'tijdens de opzegtermijn werkt alles nog');
  for (const stand of ['bewaring', 'vernietigd']) moetDicht('de tenant staat op ' + stand, { tenants: { T1: tenant({ levensloop: { stand } }) } });
  moetDicht('de tenant is uitgezet', { tenants: { T1: tenant({ actief: false }) } });
  moetDicht('de werkruimte hangt aan twee tenants', { tenants: { T1: tenant(), T2: tenant({ org: 'T2' }) } });
  const { NODE_ENV, RTG_WERKOS_DICHT } = process.env;
  const zet = (naam, v) => { if (v === undefined) delete process.env[naam]; else process.env[naam] = v; };
  try {
    process.env.NODE_ENV = 'production'; process.env.RTG_WERKOS_DICHT = '1';
    /* Het besluit staat vast per processtart; een verse module leest de omgeving opnieuw. */
    for (const m of ['../server/config/werkos-vrijgave', '../server/bedrijf/zaakketen']) delete require.cache[require.resolve(m)];
    const vers = require('../server/bedrijf/zaakketen');
    assert.equal(vers.ruimteOpen({ data: { tenants: {} } }, { code: 'W1A2B3' }), false, 'Werk OS dicht: ook de zaak leest niets');
  } finally {
    zet('NODE_ENV', NODE_ENV); zet('RTG_WERKOS_DICHT', RTG_WERKOS_DICHT);
    for (const m of ['../server/config/werkos-vrijgave', '../server/bedrijf/zaakketen']) delete require.cache[require.resolve(m)];
  }
  assert.equal(KETEN.ruimteOpen({ data: { tenants: {} } }, { code: 'W1A2B3' }), true);
  assert.equal(KETEN.ruimteOpen(null, { code: 'W1A2B3' }), false);
  assert.equal(KETEN.ruimteOpen({ data: {} }, null), false);
});

test('6. NIET de contractkoppeling: onderneming.werkruimte geeft de zaak geen tickets', () => {
  /* Een jurist in loondienst koppelt de werkruimte van zijn WERKGEVER aan zijn eigen
     onderneming om de contracten te zien. Zijn eigen zaak leest daar niets mee. */
  const kern = K.kern({ entiteiten: {}, ondernemingen: { O1: K.onderneming('O1', { werkruimte: 'W1A2B3' }) } });
  moetDicht('alleen onderneming.werkruimte', { kern, ruimte: { entiteitId: null, leden: { L1: K.lid('L1', { rollen: [{ id: 'jurist' }] }) }, zaakLeest: undefined } });
});

test('7. het toegangsbeeld van de eigenaar vraagt minder dan het meelezen van de zaak, en niet minder dan zijn bevoegdheid', () => {
  const O = K.onderneming('O1');
  const beeld = (opties) => { const d = deuren(opties); return KETEN.ruimtesVanOnderneming({ W1A2B3: d.w }, O, d.zoek).map((w) => w.code); };
  assert.deepEqual(beeld(), ['W1A2B3']);
  assert.deepEqual(beeld({ ruimte: { zaakLeest: undefined } }), ['W1A2B3'], 'zonder de keuze ziet de EIGENAAR nog wel wie erbij kan');
  assert.deepEqual(beeld({ kern: K.kern({ staf: {} }) }), ['W1A2B3'], 'daarvoor hoeft hij geen beheerder van de zaak te zijn');
  assert.deepEqual(beeld({ ruimte: { leden: { L1: K.lid('L1', { status: 'uit dienst' }) } } }), [], 'maar wel lid');
  assert.deepEqual(beeld({ ruimte: { entiteitId: null } }), []);
  const d = deuren();
  assert.deepEqual(KETEN.ruimtesVanOnderneming({ W1A2B3: d.w }, null, d.zoek), []);
  assert.deepEqual(KETEN.ruimtesVanOnderneming({ W1A2B3: d.w }, { id: 'O9', eigenaar: K.LID }, d.zoek), []);
});

test('8. sleutels: de werkruimte staat ervoor, en een halve sleutel wijst niets aan', () => {
  assert.equal(KETEN.sleutel({ code: 'W1A2B3' }, 't1'), 'W1A2B3:t1');
  assert.deepEqual(KETEN.ontleed('W1A2B3:t1'), { werkruimte: 'W1A2B3', id: 't1' });
  assert.deepEqual(KETEN.ontleed('W1A2B3:a:b'), { werkruimte: 'W1A2B3', id: 'a:b' }, 'de eerste dubbele punt scheidt');
  for (const raar of ['', ':', 'W1A2B3:', ':t1', 't1', null, undefined]) assert.equal(KETEN.ontleed(raar), null, String(raar));
});

test('9. betalen van de rekening van de entiteit vraagt alleen de eerste schakel, en vraagt die elke keer opnieuw', () => {
  /* server/bedrijf/entiteitkoppeling.js. Er hoort geen onderneming of zaak bij: wat
     telt is dat de eigenaar van de entiteit hier NU werkt en erover gaat. */
  const IBAN = 'NL00RTGB0000000001';
  const weg = ({ ruimte, kern = K.kern(), lid, tenants, rekening = () => ({ iban: IBAN }) } = {}) => {
    const w = K.ruimte('W1A2B3', Object.assign({ betaalwijze: 'entiteit', betaalKeuze: K.keuze() }, ruimte));
    const sctx = { kern: Object.assign({ entiteitRekening: rekening }, kern), db: { data: { tenants: tenants || {} } }, save() {}, log() {}, nu: () => NU,
      werkruimtesKijk: () => ({ W1A2B3: w }), eigenVeld: () => undefined };
    return require('../server/bedrijf/entiteitkoppeling')(sctx).entiteitWeg(w, lid);
  };
  assert.deepEqual(weg({ lid: K.lid('L1') }), { wijze: 'entiteit', gekozen: 'entiteit', reden: null, iban: IBAN });
  for (const lid of [undefined, { id: null, naam: 'beheer' }, K.lid('L2', { rtgKey: 'user-8' })])
    assert.deepEqual(weg({ lid }), { wijze: 'entiteit', gekozen: 'entiteit', reden: null }, 'het IBAN leest alleen de eigenaar');
  assert.equal(weg({ kern: K.kern({ entiteiten: { E1: K.entiteit('E1', { onderneming: null }) }, ondernemingen: {}, staf: {} }) }).wijze, 'entiteit', 'zonder onderneming en zonder zaak mag het ook');

  const lid = (over) => ({ ruimte: { leden: { L1: K.lid('L1', over) } } });
  const zonderAccounts = K.kern(); delete zonderAccounts.accounts;
  for (const [wat, opzet] of [
    ['de werkruimte hangt nergens aan', { ruimte: { entiteitId: null } }],
    ['de entiteit bestaat niet meer', { kern: K.kern({ entiteiten: {} }) }],
    ['de entiteit heeft geen eigenaar', { kern: K.kern({ entiteiten: { E1: K.entiteit('E1', { eigenaar: null }) } }) }],
    ['de entiteit kwam bij een ander', { kern: K.kern({ entiteiten: { E1: K.entiteit('E1', { eigenaar: 'user-8' }) } }) }],
    ['de eigenaar is uit dienst', lid({ status: 'uit dienst' })],
    ['hij heeft geen rol meer', lid({ rollen: [] })],
    ['zijn rol draagt het recht niet', lid({ rollen: [{ id: 'financieel' }] })],
    ['zijn rol is verlopen', lid({ rollen: [{ id: 'directie', tot: '2020-01-01' }] })],
    ['hij staat er twee keer in', { ruimte: { leden: { L1: K.lid('L1'), L2: K.lid('L2') } } }],
    ['zijn account staat uit', { kern: K.kern({ rekeningen: { 7: { id: 7, actief: 0 } } }) }],
    ['zijn account bestaat niet meer', { kern: K.kern({ rekeningen: {} }) }],
    ['de accounts zijn niet te vragen', { kern: zonderAccounts }],
    ['de concernlaag bestaat niet', { kern: { accounts: K.kern().accounts } }],
    ['de tenant is in bewaring', { tenants: { T1: { org: 'T1', werkruimtes: ['W1A2B3'], actief: true, levensloop: { stand: 'bewaring' } } } }],
    ['de entiteit heeft geen rekening', { rekening: () => null }],
    ['de bank is niet te vragen', { rekening: null }]
  ]) {
    const r = weg(Object.assign({ lid: K.lid('L1') }, opzet));
    assert.deepEqual([r.wijze, r.gekozen, r.iban], ['extern', 'entiteit', undefined], wat);
    assert.match(r.reden, /wordt buiten RTG betaald\.$/, wat + ': met de reden erbij');
  }

  /* De keuze zelf: van DEZE eigenaar, voor DEZE entiteit, en hij bleef sindsdien. */
  for (const [wat, opzet] of [
    ['een keuze van voor 22 december zegt niet wie haar maakte', { ruimte: { betaalKeuze: undefined } }],
    ['zij gold voor een andere entiteit', { ruimte: { betaalKeuze: K.keuze({ entiteit: 'E0' }) } }],
    ['een ander lid koos', { ruimte: { betaalKeuze: K.keuze({ lid: 'L9' }) } }],
    ['zij draagt geen moment', { ruimte: { betaalKeuze: K.keuze({ at: null }) } }],
    ...TERUG.map(([wat, over]) => [wat, lid(over)])
  ]) {
    const r = weg(Object.assign({ lid: K.lid('L1') }, opzet));
    assert.deepEqual([r.wijze, r.gekozen, r.iban], ['extern', 'entiteit', undefined], wat);
    assert.match(r.reden, /moet \(opnieuw\) kiezen .* wordt buiten RTG betaald\.$/, wat + ': en wat eraan te doen is');
  }
  for (const [wat, over] of GEBLEVEN) assert.equal(weg(lid(over)).wijze, 'entiteit', wat);
});
