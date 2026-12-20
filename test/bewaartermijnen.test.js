/* BEWAARTERMIJNEN -- houden we niet langer dan mag, en niet korter dan moet?

   Twee kanten die allebei fout kunnen gaan, en die elkaars tegenpool zijn:

     te LANG bewaren  -> overtreding van opslagbeperking (AVG art. 5 lid 1 e)
     te KORT bewaren  -> overtreding van de fiscale bewaarplicht (7 jaar)

   Een opruimtaak die alleen op het eerste let, wist vrolijk je administratie
   weg. Daarom staat de tweede test hieronder er net zo hard in als de eerste.

   Draai los: node --test test/bewaartermijnen.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const bt = require('../server/bewaartermijnen');

const DAG = 86400000;
const geleden = (dagen) => new Date(Date.now() - dagen * DAG).toISOString();

function verseDb() {
  return {
    data: {
      // facturen: een van vorige maand, een van acht jaar terug
      invoices: [{ id: 'vers', date: geleden(30) }, { id: 'oud', date: geleden(8 * 365) }],
      // beveiligingslogboek: een van vandaag, een van twee jaar terug
      securityLog: [{ at: geleden(1), kanaal: 'inlog' }, { at: geleden(730), kanaal: 'inlog' }],
      // meldingen per lid: een verse, een van een jaar terug
      notifications: { 'user-7': [{ at: geleden(2), title: 'vers' }, { at: geleden(365), title: 'oud' }] },
      // sollicitaties per vacature
      applications: { 'vac-1': [{ at: geleden(10), key: 'user-7' }, { at: geleden(500), key: 'user-9' }] }
    }
  };
}

test('het rapport telt wat over de termijn is, en verandert niets', () => {
  const db = verseDb();
  const voor = JSON.stringify(db.data);
  const r = bt.rapport(db);

  assert.equal(JSON.stringify(db.data), voor, 'een rapport hoort niets aan te raken');
  const per = Object.fromEntries(r.regels.map(x => [x.tak, x]));
  assert.equal(per.securityLog.verlopen, 1, 'de logregel van twee jaar terug is over de termijn van een jaar');
  assert.equal(per.securityLog.totaal, 2);
  assert.equal(per.notifications.verlopen, 1, 'de melding van een jaar terug is over de 180 dagen');
  assert.equal(per.applications.verlopen, 1, 'de sollicitatie van 500 dagen terug is over het jaar');
  assert.ok(r.verlopenTotaal >= 3);
});

test('zonder bevestiging wordt er NIETS gewist -- dat is de standaard', () => {
  const db = verseDb();
  const voor = JSON.stringify(db.data);
  const r = bt.veeg(db);                       // geen { echt: true }

  assert.equal(r.echt, false);
  assert.ok(r.totaal >= 3, 'hij vertelt wel wat er zou gebeuren');
  assert.equal(JSON.stringify(db.data), voor, 'maar er is geen byte veranderd');
});

test('met bevestiging gaat weg wat over zijn termijn is, en alleen dat', () => {
  const db = verseDb();
  const r = bt.veeg(db, { echt: true });

  assert.equal(r.echt, true);
  assert.equal(db.data.securityLog.length, 1, 'de oude logregel is weg');
  assert.equal(db.data.securityLog[0].at, db.data.securityLog[0].at, 'de verse blijft');
  assert.equal(db.data.notifications['user-7'].length, 1, 'de oude melding is weg');
  assert.equal(db.data.notifications['user-7'][0].title, 'vers');
  assert.equal(db.data.applications['vac-1'].length, 1, 'de oude sollicitatie is weg');
  assert.equal(db.data.applications['vac-1'][0].key, 'user-7', 'de verse blijft');
});

test('een factuur binnen de fiscale bewaarplicht mag NIET weg', () => {
  /* Dit is de test die de andere kant bewaakt. Zeven jaar administratie
     bewaren is geen keuze maar een plicht (art. 52 AWR); een opruimtaak die
     hem te vroeg wist, maakt een nieuwe overtreding terwijl hij er een
     oplost. */
  const db = { data: { invoices: [
    { id: 'drie-jaar', date: geleden(3 * 365) },
    { id: 'zes-jaar', date: geleden(6 * 365) },
    { id: 'acht-jaar', date: geleden(8 * 365) }
  ] } };
  bt.veeg(db, { echt: true });

  const over = db.data.invoices.map(f => f.id);
  assert.ok(over.includes('drie-jaar'), 'een factuur van drie jaar blijft');
  assert.ok(over.includes('zes-jaar'), 'en die van zes jaar ook -- de plicht loopt tot zeven');
  assert.ok(!over.includes('acht-jaar'), 'pas na zeven jaar mag hij weg');
});

test('items zonder bruikbare datum blijven staan', () => {
  /* Geen datum betekent "ik weet niet hoe oud dit is". Dan is weggooien een
     gok, en bij onomkeerbare acties gok je niet. */
  const db = { data: { securityLog: [{ kanaal: 'zonder datum' }, { at: 'onzin' }, { at: geleden(730) }] } };
  bt.veeg(db, { echt: true });
  assert.equal(db.data.securityLog.length, 2, 'alleen de regel met een echte, oude datum ging weg');
});

test('elke termijn heeft een grond en een uitleg', () => {
  /* Een bewaartermijn zonder reden is een willekeurig getal. Als iemand vraagt
     "waarom een jaar?" hoort daar een antwoord op te staan, niet een schouderophalen. */
  for (const r of bt.BELEID) {
    assert.ok(r.dagen > 0, r.tak + ' heeft een termijn');
    /* Vier gronden, en de lijst is met opzet gesloten: wie er een verzint,
       kan elke termijn goedpraten. 'contract' is er op 23 augustus 2026
       bijgekomen voor de werkruimtes van klanten -- die bewaren wij niet omdat
       de wet het eist en niet omdat wij ze nodig hebben, maar omdat de
       klantovereenkomst een uitlooptijd geeft waarin de klant zijn uitvoer nog
       kan ophalen. Dat is een andere reden met een ander eindpunt, en hem
       onder 'nodig' schuiven zou dat verschil wegpoetsen. */
    assert.ok(['wettelijk', 'audit', 'nodig', 'contract'].includes(r.grond), r.tak + ' heeft een geldige grond');
    assert.ok(r.waarom && r.waarom.length > 15, r.tak + ' legt uit waarom');
    assert.ok(r.label, r.tak + ' heeft een leesbare naam');
  }
  // de wettelijke termijnen zijn niet korter dan zeven jaar
  for (const r of bt.BELEID.filter(x => x.grond === 'wettelijk'))
    assert.ok(r.dagen >= 7 * 365, r.tak + ' respecteert de fiscale bewaarplicht');
});

test('de gatenlijst noemt takken zonder termijn', () => {
  /* Het eerlijke deel: een beleid dat doet alsof het compleet is terwijl het
     de helft overslaat, is misleidender dan geen beleid. */
  const db = { data: { securityLog: [{ at: geleden(1) }], eigenNieuweTak: [1, 2, 3], leegDing: [] } };
  const gaten = bt.zonderBeleid(db).map(g => g.tak);
  assert.ok(gaten.includes('eigenNieuweTak'), 'een tak met data en zonder termijn wordt genoemd');
  assert.ok(!gaten.includes('securityLog'), 'een tak mét termijn niet');
  assert.ok(!gaten.includes('leegDing'), 'een lege tak is geen gat');
});

test('een lege of rare database laat niets omvallen', () => {
  for (const db of [null, {}, { data: null }, { data: {} }, { data: { invoices: 'geen lijst' } }]) {
    assert.ok(bt.rapport(db).regels.length > 0);
    assert.equal(bt.veeg(db, { echt: true }).totaal, 0);
    assert.ok(Array.isArray(bt.zonderBeleid(db)));
  }
});

/* ---------------------------------------------------------------------------
   DE GATENLIJST TEGEN DE ECHTE DATABASE, en niet tegen een nagemaakte.

   Waarom deze toets er is: hij had een echte fout moeten vangen en deed dat
   niet. Toen de gesprekken van de leden naar de communicatiekern verhuisden
   (db.data.memberChats -> commGesprekken + commBerichten), bleef het
   bewaarbeleid wijzen naar de tak die leeg achterbleef. Gevolg: de oude tak had
   een termijn en niets om te verlopen, en de NIEUWE tak -- waar sindsdien alle
   gesprekken in staan -- had er geen. Persoonlijke berichten werden vanaf dat
   moment voor altijd bewaard, en niets werd er rood van.

   De toets die er stond keek naar een verzonnen database met een verzonnen tak.
   Die kan zoiets per definitie niet zien: hij toetst de motor, niet de dekking.
   Deze kijkt naar de takken die de kern ECHT maakt en eist dat elk daarvan in
   het beleid staat. Wie er morgen een voorraad bij zet, komt hier langs. */
const { maakComm } = require('../server/kern/comm');
const cryptoNode = require('crypto');

test('elke tak die de communicatiekern maakt, heeft een bewaartermijn', () => {
  /* We laten de kern zelf zijn takken aanmaken in plaats van ze hier op te
     schrijven: een lijst die je met de hand bijhoudt loopt achter, en dan
     toetst hij precies wat hij hoort te bewaken niet meer. */
  const db = { data: {} };
  const comm = maakComm({ db, save() {}, crypto: cryptoNode, codenaamVan: (k) => k });
  const g = comm.tussen('a', 'b');
  comm.bericht({ gesprekId: g.id, van: 'a', tekst: 'hallo' });
  comm.lees('b', g.id);
  comm.vlag('a', g.id, 'vast', true);

  /* De kluis staat er altijd bij als bekend, benoemd gat (zie zonderBeleid):
     het ledendossier van een echt account staat versleuteld buiten db.data en
     wacht op een besluit over zijn termijn. Dat is geen tak van deze kern, dus
     hij hoort hier niet mee te tellen -- maar hem eruit filteren op naam is wel
     iets wat je moet ZIEN staan, anders verdwijnt er ooit stilletjes een echt
     gat in dezelfde filter. */
  const gaten = bt.zonderBeleid(db).map((x) => x.tak).filter((t) => !t.startsWith('kluis:'));
  assert.deepEqual(gaten, [],
    'deze takken van de communicatiekern hebben geen bewaartermijn: ' + gaten.join(', '));
});

test('een gesprek dat twee jaar stil is, verloopt met zijn berichten mee', () => {
  const lang = geleden(3 * 365);
  const db = { data: {
    commGesprekken: [
      { id: 'oud', deelnemers: ['a', 'b'], laatst: lang },
      { id: 'nu', deelnemers: ['a', 'b'], laatst: geleden(1) }
    ],
    commBerichten: {
      oud: [{ at: lang, tekst: 'lang geleden' }],
      nu: [{ at: geleden(1), tekst: 'gisteren' }]
    }
  } };
  bt.veeg(db, { echt: true });
  assert.deepEqual(db.data.commGesprekken.map((x) => x.id), ['nu'],
    'het oude gesprek staat er nog');
  assert.equal(db.data.commBerichten.oud.length, 0, 'de oude berichten staan er nog');
  assert.equal(db.data.commBerichten.nu.length, 1, 'een gesprek van gisteren is meegeveegd');
});

test('een tak met EIGEN REGIE wordt geteld en nooit geveegd', () => {
  /* DIT IS DE GEVAARLIJKSTE REGEL VAN DIT BESTAND, en hij bestaat om een fout
     die makkelijk te maken was. De werkruimtes van klanten stonden nergens in
     het beleid en dus in de gatenlijst. Ze er met een gewone termijn bij zetten
     lijkt de oplossing, maar hun datumveld is een AANMAAKmoment: `dagen: 90` op
     `at` laat de veger elke klant wissen die langer dan negentig dagen bestaat.
     De klok hoort pas bij de opzegging te beginnen, kan onder een
     bewaringsplicht stilstaan en eindigt met een bewijs -- dat is een
     levensloop (kern/tenant/levensloop.js) en geen termijn. */
  const db = { data: {
    werkruimtes: {
      W1: { code: 'W1', naam: 'Al drie jaar klant', at: geleden(3 * 365) },
      W2: { code: 'W2', naam: 'Nieuw', at: geleden(2) }
    },
    tenants: { 'O-A': { org: 'O-A', naam: 'Klant', bij: geleden(3 * 365) } }
  } };

  const r = bt.rapport(db);
  const w = r.regels.find(x => x.tak === 'werkruimtes');
  assert.ok(w, 'de tak staat in het beleid en dus niet meer in de gatenlijst');
  assert.equal(w.totaal, 2, 'hij wordt geteld');
  assert.equal(w.verlopen, null, 'maar er is niets "verlopen" -- die datum is geen verloopmoment');
  assert.match(w.eigenRegie, /levensloop/, 'en het rapport wijst aan waar de klok dan wel woont');

  const gaten = bt.zonderBeleid(db).map(x => x.tak);
  assert.ok(!gaten.includes('werkruimtes'), 'werkruimtes staat niet meer in de gatenlijst');
  assert.ok(!gaten.includes('tenants'), 'en tenants ook niet');

  const veeg = bt.veeg(db, { echt: true });
  assert.ok(db.data.werkruimtes.W1, 'de klant van drie jaar staat er NA de veeg gewoon nog');
  assert.ok(db.data.tenants['O-A'], 'en zijn tenant ook');
  assert.ok(!veeg.gedaan.some(g => g.tak === 'werkruimtes' || g.tak === 'tenants'),
    'de veger meldt ze niet eens: hij komt er niet langs');
});

/* HET RAPPORT ZET NIETS TERUG, OOK GEEN KOPIE. perItem() schreef na het tellen
   altijd `data[tak] = houd` terug. Op SQLite zijn securityLog en handelingLog
   levende auditprojecties; het rapport ruilde ze in voor gewone lijsten. Dan
   las securityLogKeten() een stilstaand beeld, en had een tweede verbinding
   een rij toegevoegd die het handelingsspoor al had gelezen, dan gooide de
   volgende eigen inlogregel "Auditprojectie is verouderd": een inlog die niet
   meer in het log kon. Hier die volgorde, met een ander proces als tweede
   verbinding. De
   ketenlezer ververst een al gelezen lijst bewust niet zelf (zie
   test/securitylog-rijopslag.test.js); de volgende eigen schrijfactie neemt de
   rij van buiten over, en vanaf dan ziet de ketenlezer hem zonder poll. */
test('het rapport laat de levende auditprojecties staan: een rij van een tweede verbinding wordt zonder poll opgenomen', t => {
  const p = require('./lib/audit-rijen-fixture')(t, { securityLog: [] });
  const inlog = require('../server/kern/identiteit/inlogherkomst').maakInlogspoor({ db: p.db, save: p.save, schoon: v => v });
  const h = p.handeling();
  for (const wie of ['a', 'b']) { inlog.logInlog('wachtwoord', true, wie, { ip: '1' }); h.noteer({ wie, methode: 'POST', pad: '/p', status: 200 }); }
  const sec = p.db.data.securityLog, han = p.db.data.handelingLog;

  const r = bt.rapport(p.db);
  assert.equal(r.regels.find(x => x.tak === 'securityLog').totaal, 2, 'het rapport telt wel');
  assert.equal(p.db.data.securityLog, sec, 'securityLog is na het rapport hetzelfde object');
  assert.equal(p.db.data.handelingLog, han, 'handelingLog is na het rapport hetzelfde object');

  const kind = p.kind(`const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();
    require('./server/kern/identiteit/inlogherkomst').maakInlogspoor({db:p.db,save:p.save,schoon:v=>v}).logInlog('test',true,'extern',{ip:'2'});
    require('./server/lib/handelingsspoor')({db:p.db,save:p.save}).noteer({wie:'extern',methode:'POST',pad:'/x',status:200});`);
  assert.equal(kind.status, 0, kind.stderr);
  assert.deepEqual(p.lees('securityLog').map(x => x.wie), ['extern', 'b', 'a'], 'de tweede verbinding schreef in SQL');
  /* Het kantoor kijkt naar het handelingsspoor; dat leest de rij van buiten al.
     Met de kopie van het rapport gooide de inlogregel hierna "verouderd". */
  assert.equal(h.ketenstand().regels, 3);

  inlog.logInlog('wachtwoord', true, 'lokaal', { ip: '1' });
  h.noteer({ wie: 'lokaal', methode: 'POST', pad: '/q', status: 200 });
  const k = inlog.securityLogKeten();
  assert.equal(k.ok, true); assert.equal(k.geteld, 4, 'de ketenlezer ziet de rij van buiten, zonder poll');
  assert.equal(k.top, p.lees('securityLog')[0].hash, 'en zijn kop is die van SQL');
  assert.deepEqual([...p.db.data.securityLog].map(x => x.wie), ['lokaal', 'extern', 'b', 'a']);
  assert.deepEqual([...p.db.data.handelingLog].map(x => x.wie), ['lokaal', 'extern', 'b', 'a']);
  assert.equal(h.ketenstand().ok, true);
  p.db.data.ander.waarde++;
  p.save();
  assert.deepEqual(p.lees('handelingLog').map(x => x.wie), ['lokaal', 'extern', 'b', 'a']);
});

/* ALLEEN WAT IETS VERLOOR, GAAT TERUG, in beide vormen. perItem() zette elke
   lijst terug, ook als er niets uit ging; op SQLite is een lijst soms een
   levende auditprojectie en de teruggezette kopie een kale lijst (zie de
   toets hieronder). Rapport en veeg zonder bevestiging laten dus elke lijst
   hetzelfde object, en de echte veeg vervangt alleen een lijst waar iets uit
   ging. Met `leegWeg` verdwijnt een sleutel alleen als zijn lijst leegliep;
   een lijst die al leeg was, blijft staan zoals hij stond. */
test('alleen een lijst waar iets uit ging wordt teruggezet, als lijst en als kaart van lijsten', () => {
  const db = verseDb(), dag = d => geleden(d).slice(0, 10);
  db.data.handelingLog = [{ at: geleden(3) }];
  db.data.notifications['user-8'] = [{ at: geleden(2), title: 'alleen vers' }];
  db.data.laatstActief = { weg: [{ dag: dag(500) }], blijft: [{ dag: dag(3) }], leeg: [] };
  const n = db.data.notifications, a = db.data.laatstActief;
  const lijsten = () => ({ invoices: db.data.invoices, securityLog: db.data.securityLog, handelingLog: db.data.handelingLog,
    notifications: db.data.notifications, 'user-7': n['user-7'], 'user-8': n['user-8'], 'vac-1': db.data.applications['vac-1'],
    laatstActief: db.data.laatstActief, weg: a.weg, blijft: a.blijft, leeg: a.leeg });
  const voor = lijsten();
  for (const [wat, doe] of [['rapport', () => bt.rapport(db)], ['veeg zonder bevestiging', () => bt.veeg(db)]]) {
    doe();
    for (const [naam, l] of Object.entries(lijsten())) assert.equal(l, voor[naam], wat + ': ' + naam + ' is hetzelfde object');
  }
  bt.veeg(db, { echt: true });
  const na = lijsten();
  for (const naam of ['handelingLog', 'notifications', 'user-8', 'laatstActief', 'blijft', 'leeg'])
    assert.equal(na[naam], voor[naam], 'echte veeg: ' + naam + ' verloor niets en is hetzelfde object');
  for (const naam of ['invoices', 'securityLog', 'user-7', 'vac-1'])
    assert.notEqual(na[naam], voor[naam], 'echte veeg: ' + naam + ' verloor iets en is vervangen');
  assert.deepEqual(Object.keys(a), ['blijft', 'leeg'], 'de leeggelopen sleutel is weg, de al lege staat er nog');
});

/* DE ECHTE VEEG LAAT DE AUDITPROJECTIES STAAN ALS DAAR NIETS VERLOOPT.
   perItem() ruilde securityLog en handelingLog bij elke ronde in voor kale
   kopieen, ook als er daar niets uit ging. Bereikbaar was dat via de proef,
   of via een echte ronde die niets wiste en de kopie liet staan tot een
   latere save (de route roept save() alleen aan als er iets weg is). Schreef
   een tweede verbinding intussen een rij en las het kantoor die, dan gooide
   die latere save "Auditprojectie is verouderd". Deze toets laat rapport,
   proef en een echte ronde langsgaan (die wist een oude melding, geen
   auditregel) en zet de tweede verbinding pas daarna: elk van de drie liet
   zo'n kopie achter, en dan zakt de save. */
test('de echte veeg laat de levende auditprojecties staan als daar niets verloopt, en de save erna slaagt', t => {
  const vers = { at: geleden(2), title: 'vers' };
  const p = require('./lib/audit-rijen-fixture')(t, { securityLog: [], notifications: { oud: [{ at: geleden(400) }], vers: [vers] } });
  const inlog = require('../server/kern/identiteit/inlogherkomst').maakInlogspoor({ db: p.db, save: p.save, schoon: v => v });
  const h = p.handeling();
  for (const wie of ['a', 'b']) { inlog.logInlog('wachtwoord', true, wie, { ip: '1' }); h.noteer({ wie, methode: 'POST', pad: '/p', status: 200 }); }
  const d = p.db.data, zelf = () => [d.securityLog, d.handelingLog, d.notifications, d.notifications.oud, d.notifications.vers];
  const voor = zelf();
  for (const [wat, doe] of [['rapport', () => bt.rapport(p.db)], ['proef', () => bt.veeg(p.db)], ['echt', () => bt.veeg(p.db, { echt: true })]]) {
    const r = doe();
    if (wat !== 'rapport') assert.deepEqual(r.gedaan.map(g => [g.tak, g.aantal]), [['notifications', 1]], wat + ': alleen de oude melding is over haar termijn');
    const na = zelf(), blijft = wat === 'echt' ? 3 : 5;
    for (let i = 0; i < blijft; i++) assert.equal(na[i], voor[i], wat + ': lijst ' + i + ' is hetzelfde object');
  }
  assert.deepEqual(d.notifications.oud, [], 'de echte veeg wiste de oude melding');
  assert.equal(d.notifications.vers, voor[4], 'de verse lijst is hetzelfde object');

  const kind = p.kind(`const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();
    require('./server/kern/identiteit/inlogherkomst').maakInlogspoor({db:p.db,save:p.save,schoon:v=>v}).logInlog('test',true,'extern',{ip:'2'});
    require('./server/lib/handelingsspoor')({db:p.db,save:p.save}).noteer({wie:'extern',methode:'POST',pad:'/x',status:200});`);
  assert.equal(kind.status, 0, kind.stderr);
  assert.equal(h.ketenstand().regels, 3, 'het kantoor leest de rij van buiten');
  p.save();
  assert.deepEqual(p.lees('securityLog').map(x => x.wie), ['extern', 'b', 'a']);
  assert.deepEqual(p.lees('handelingLog').map(x => x.wie), ['extern', 'b', 'a']);
  assert.deepEqual(p.lees('notifications'), { oud: [], vers: [vers] }, 'en de veeg zelf staat in SQL');
});

/* DE ECHTE VEEG SNOEIT DE AUDITJOURNALEN VIA DE JOURNAALPOORT
   (server/bewaarjournaal.js). Hier verloopt er in beide journalen wel iets.
   De veeg zette een kale lijst in hun plaats; had een tweede verbinding er
   sindsdien een rij bij gezet, dan gooide de save "Auditprojectie is
   verouderd", en daarna elke save en notitie ook, ook na een poll. Hier de
   volgorde van de route, door de route zelf (die geeft de poort mee): de
   tweede verbinding noteert, dan de echte veeg met zijn save, dan nog een
   save, een notitie in elk journaal, een poll en nog een save. De route
   meldt de geslaagde veeg een keer, met het totaal, en pas na zijn save; de
   proef ervoor roept geen save aan en meldt niets. */
const maakInlog = p => require('../server/kern/identiteit/inlogherkomst').maakInlogspoor({ db: p.db, save: p.save, schoon: v => v });
const extern = p => p.kind(`const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();
    require('./server/kern/identiteit/inlogherkomst').maakInlogspoor({db:p.db,save:p.save,schoon:v=>v}).logInlog('test',true,'extern',{ip:'2'});
    require('./server/lib/handelingsspoor')({db:p.db,save:p.save}).noteer({wie:'extern',methode:'POST',pad:'/x',status:200});`);
const tellingen = l => Object.fromEntries(l.map(g => [g.tak, g.aantal]));
/* De veegroute van het techniekbord, met de passkeypoort als stub; `extra`
   vervangt onderdelen van de context (een save, de beveiliging). */
function veegroute(p, extra = {}) {
  const routes = {}, door = (req, res, next) => next();
  require('../server/routes/techniek/bewaren')({ app: { post: (pad, ...h) => { routes[pad] = h.at(-1); } }, db: p.db, save: p.save,
    techAuth: door, eigenaarAlleen: door, zwaar: { eis: async () => ({}) }, sessieSleutel: () => 's', ...extra });
  return async body => {
    let uit;
    await routes['/api/techniek/bewaren/veeg']({ body, techUser: { id: 'eigenaar' } }, { json: x => { uit = x; } });
    return uit;
  };
}
test('de echte veeg snoeit de verlopen staart van de auditjournalen via de journaalpoort, en saves, notitie en poll erna slagen', async t => {
  const keten = require('../server/lib/keten'), anker = require('../server/lib/keten-anker');
  const { BEWARING } = require('../server/lib/ankerjournalen');
  const oud = keten.schakel({ at: geleden(400), wie: 'oud' }, null, 1);
  const p = require('./lib/audit-rijen-fixture')(t, { securityLog: [oud], handelingLog: [oud], notifications: { x: [{ at: geleden(400) }] } });
  const volgorde = [], meldingen = [], { log } = require('../server/log');
  const warn = t.mock.method(log, 'warn', naam => { volgorde.push('log ' + naam); });
  const save = Object.assign(() => { volgorde.push('save'); p.save(); }, { audit: p.save.audit });
  const beveilig = { meld: (soort, ernst, tekst) => { volgorde.push('meld ' + soort); meldingen.push([soort, ernst, tekst]); } };
  const inlog = maakInlog(p), h = p.handeling(), veeg = veegroute(p, { save, beveilig });
  for (const wie of ['a', 'b']) { inlog.logInlog('wachtwoord', true, wie, { ip: '1' }); h.noteer({ wie, methode: 'POST', pad: '/p', status: 200 }); }
  const punt = { securityLog: anker.verankerPunt(p.lees('securityLog')), handelingLog: anker.verankerPunt(p.lees('handelingLog')) };
  const kind = extern(p);
  assert.equal(kind.status, 0, kind.stderr);
  assert.deepEqual(p.lees('handelingLog').map(x => x.wie), ['extern', 'b', 'a', 'oud'], 'de tweede verbinding schreef, dit proces las het nog niet');

  /* Elke stap apart: zakt er een, dan staat in de melding welke er daarna
     ook nog gooiden (vroeger: alle saves en notities, ook na de poll). */
  const fouten = [];
  const stap = async (naam, doe) => { try { await doe(); } catch (e) { fouten.push(naam + ': ' + e.message); } };
  let r, proef;
  await stap('proef', async () => { proef = await veeg({}); });
  assert.deepEqual([proef.echt, tellingen(proef.gedaan), volgorde], [false, { securityLog: 1, handelingLog: 1, notifications: 1 }, []],
    'de proef noemt wat weg zou gaan, zonder save en zonder melding');
  await stap('veeg met save', async () => { r = await veeg({ bevestig: 'WIS' }); });
  await stap('nog een save', () => { p.db.data.ander.waarde++; p.save(); });
  await stap('inlogregel', () => inlog.logInlog('wachtwoord', true, 'lokaal', { ip: '1' }));
  await stap('handeling', () => h.noteer({ wie: 'lokaal', methode: 'POST', pad: '/q', status: 200 }));
  await stap('poll', () => require('../server/db/sqlite').auditMotor().poll());
  await stap('save na de poll', () => { p.db.data.ander.waarde++; p.save(); });
  assert.deepEqual(fouten, [], 'geen stap gooit');
  assert.deepEqual(tellingen(r.gedaan), { securityLog: 1, handelingLog: 1, notifications: 1 });
  assert.deepEqual(meldingen, [['bewaartermijnen-geveegd', 'waarschuwing', '3 item(s) verwijderd omdat ze over hun bewaartermijn waren.']]);
  assert.deepEqual(warn.mock.calls.map(c => [c.arguments[0], c.arguments[1].totaal]), [['bewaartermijnen-geveegd', 3]]);
  assert.deepEqual(volgorde, ['save', 'log bewaartermijnen-geveegd', 'meld bewaartermijnen-geveegd'], 'de melding komt na de save van de route');

  assert.deepEqual(p.lees('ander'), { waarde: 3 }, 'beide saves landden');
  assert.deepEqual(p.lees('notifications'), { x: [] }, 'en de veeg van de gewone tak ook');
  for (const naam of ['securityLog', 'handelingLog']) {
    const na = p.lees(naam);
    assert.deepEqual(na.map(x => x.wie), ['lokaal', 'extern', 'b', 'a'], naam + ': de oude regel is weg, de rij van buiten staat er');
    assert.deepEqual([...p.db.data[naam]].map(x => x.wie), ['lokaal', 'extern', 'b', 'a'], naam + ' in het proces');
    const v = keten.verifieer(na);
    assert.equal(v.ok, true, naam + ': de keten is heel'); assert.equal(v.afgekapt, true, naam + ': en afgekapt aan de staart');
    assert.equal(anker.verifieerTegenAnker(na, punt[naam], BEWARING[naam]).ok, true, naam + ': het anker van voor de veeg klopt');
  }
  assert.equal(h.ketenstand().ok, true); assert.equal(inlog.securityLogKeten().ok, true);
  assert.deepEqual(r.overgeslagen, [], 'met de poort is niets overgeslagen');
});

/* ALLEEN DE VERLOPEN OUDSTE STAART, en zonder staart geen rewrite. Een klok
   die terugliep zet een verlopen regel boven een verse; die blijft staan,
   anders brak de keten midden in het spoor. Het rapport blijft hem tellen,
   de proef noemt wat de echte ronde doet. Ook een regel zonder datum stopt
   de telling: daaronder gaat de verlopen staart weg, de regel zelf en de
   verlopen regel erboven blijven staan. Staat hij daarna onderaan, dan is er
   geen staart meer en geen rewrite. */
test('de journaalveeg neemt alleen de verlopen oudste staart, en zonder staart herschrijft hij niets', t => {
  const keten = require('../server/lib/keten');
  const p = require('./lib/audit-rijen-fixture')(t);
  let klok = 0;
  const h = require('../server/lib/handelingsspoor')({ db: p.db, save: p.save, nu: () => Date.now() - klok * DAG });
  for (const [wie, dagen] of [['oud1', 500], ['oud2', 400], ['vers', 2], ['terug', 450], ['nu', 0]]) {
    klok = dagen; h.noteer({ wie, methode: 'POST', pad: '/p', status: 200 });
  }
  const versie = () => p.conn.prepare("SELECT versie FROM audit_meta WHERE naam='handelingLog'").get().versie;
  assert.equal(bt.rapport(p.db).regels.find(x => x.tak === 'handelingLog').verlopen, 3, 'het rapport telt alle drie');
  assert.deepEqual(tellingen(bt.veeg(p.db, { audit: p.save.audit }).gedaan), { handelingLog: 2 }, 'de proef noemt de staart');
  const voor = versie();
  const echt = bt.veeg(p.db, { echt: true, audit: p.save.audit }), na = p.lees('handelingLog');
  assert.equal(keten.verifieer(na).ok, true, 'de keten is niet gebroken');
  assert.deepEqual(na.map(x => x.wie), ['nu', 'terug', 'vers'], 'de verlopen regel boven een verse blijft');
  assert.deepEqual(tellingen(echt.gedaan), { handelingLog: 2 });
  assert.equal(versie(), voor + 1, 'een rewrite');
  assert.deepEqual(bt.veeg(p.db, { echt: true, audit: p.save.audit }).gedaan, [], 'nu verloopt de staart niet meer');
  assert.equal(versie(), voor + 1, 'en dan herschrijft hij niets');

  // een tweede levend journaal, met een regel zonder datum tussen verlopen regels (oudste eerst)
  const sec = p.save.audit.open('securityLog');
  for (const rij of [{ at: geleden(500), wie: 'oud1' }, { wie: 'zonder' }, { at: geleden(400), wie: 'oud2' }, { at: geleden(1), wie: 'vers' }])
    sec.append(() => rij);
  const secVersie = () => p.conn.prepare("SELECT versie FROM audit_meta WHERE naam='securityLog'").get().versie;
  assert.deepEqual([...p.db.data.securityLog].map(x => x.wie), ['vers', 'oud2', 'zonder', 'oud1'], 'securityLog is een levend journaal');
  assert.equal(bt.rapport(p.db).regels.find(x => x.tak === 'securityLog').verlopen, 2, 'het rapport telt beide verlopen regels');
  assert.deepEqual(tellingen(bt.veeg(p.db, { echt: true, audit: p.save.audit }).gedaan), { securityLog: 1 }, 'de regel zonder datum stopt de telling');
  assert.deepEqual(p.lees('securityLog').map(x => x.wie), ['vers', 'oud2', 'zonder'], 'alleen oud1 is weg');
  const secVoor = secVersie();
  assert.deepEqual(bt.veeg(p.db, { echt: true, audit: p.save.audit }).gedaan, [], 'met de datumloze regel onderaan is er geen staart');
  assert.deepEqual(p.lees('securityLog').map(x => x.wie), ['vers', 'oud2', 'zonder'], 'en blijft alles staan');
  assert.equal(secVersie(), secVoor, 'zonder rewrite');
});

/* ZONDER POORT BLIJFT HET JOURNAAL STAAN. Een echte veeg die de journaalpoort
   niet krijgt, raakt een levend journaal niet aan en noemt het; de save erna
   slaagt, ook met een rij van een tweede verbinding. */
test('zonder journaalpoort laat de echte veeg een levend auditjournaal staan en noemt hij het', t => {
  const oud = { at: geleden(400), wie: 'oud' };
  const p = require('./lib/audit-rijen-fixture')(t, { securityLog: [], handelingLog: [oud] });
  const h = p.handeling();
  h.noteer({ wie: 'a', methode: 'POST', pad: '/p', status: 200 });
  const voor = p.db.data.handelingLog;
  const kind = extern(p);
  assert.equal(kind.status, 0, kind.stderr);
  const r = bt.veeg(p.db, { echt: true });
  assert.deepEqual(r.overgeslagen.map(g => [g.tak, g.aantal, g.reden]), [['handelingLog', 1, 'journaalpoort']]);
  assert.equal(r.totaal, 0);
  assert.equal(p.db.data.handelingLog, voor, 'het journaal is hetzelfde object');
  assert.equal(h.ketenstand().regels, 3, 'het kantoor leest de rij van buiten');
  p.save();
  assert.deepEqual(p.lees('handelingLog').map(x => x.wie), ['extern', 'a', 'oud'], 'niets gewist');

  /* Een poort die niets vastlegt (een proces dat niet mag schrijven) telt
     ook zo: dezelfde reden, niets onder gedaan, en de rijen blijven staan. */
  const versie = () => p.conn.prepare("SELECT versie FROM audit_meta WHERE naam='handelingLog'").get().versie, v = versie();
  p.db.writable = false;
  let r2;
  try { r2 = bt.veeg(p.db, { echt: true, audit: p.save.audit }); } finally { p.db.writable = true; }
  assert.deepEqual(r2.overgeslagen.map(g => [g.tak, g.aantal, g.reden]), [['handelingLog', 1, 'journaalpoort']], 'niet vastgelegd is overgeslagen');
  assert.deepEqual([r2.gedaan, r2.totaal], [[], 0]);
  assert.deepEqual(p.lees('handelingLog').map(x => x.wie), ['extern', 'a', 'oud'], 'nog steeds niets gewist');
  assert.equal(versie(), v, 'en geen rewrite');
});

/* DE TWEE JOURNALEN IN EEN TRANSACTIE. Zakt de rewrite van het tweede, dan
   blijft ook het eerste ongesnoeid. Hier zakt hij op een rij die buiten dit
   proces onleesbaar is gemaakt en die de rewrite in de transactie leest. */
test('de journaalveeg snoeit beide journalen in een transactie: zakt de tweede, dan blijft de eerste staan', t => {
  const keten = require('../server/lib/keten');
  const oud = keten.schakel({ at: geleden(400), wie: 'oud' }, null, 1);
  const p = require('./lib/audit-rijen-fixture')(t, { securityLog: [oud], handelingLog: [oud] });
  maakInlog(p).logInlog('wachtwoord', true, 'a', { ip: '1' });
  p.handeling().noteer({ wie: 'a', methode: 'POST', pad: '/p', status: 200 });
  const kind = extern(p);
  assert.equal(kind.status, 0, kind.stderr);
  p.conn.prepare("UPDATE audit_rij SET waarde='{kapot' WHERE naam='handelingLog' AND nr=(SELECT MAX(nr) FROM audit_rij WHERE naam='handelingLog')").run();
  assert.throws(() => bt.veeg(p.db, { echt: true, audit: p.save.audit }), SyntaxError, 'de onleesbare rij laat de transactie zakken');
  assert.deepEqual(p.lees('securityLog').map(x => x.wie), ['extern', 'a', 'oud'], 'securityLog is niet gesnoeid');
});

/* EEN VEROUDERD PROCES VEEGT NA EEN ANDER. Een tweede proces veegde de
   staart al; dit proces ziet in zijn projectie nog de oude regel en telt hem
   als verlopen. De rewrite telt opnieuw, op de rijen in zijn transactie,
   vindt daar geen verlopen staart en haalt niets weg: met de telling uit het
   geheugen ging hier een verse regel mee. */
test('een verouderd proces dat na een ander veegt, telt de staart opnieuw in zijn transactie en wist geen verse regel', t => {
  const keten = require('../server/lib/keten');
  const oud = keten.schakel({ at: geleden(400), wie: 'oud' }, null, 1);
  const p = require('./lib/audit-rijen-fixture')(t, { handelingLog: [oud] });
  const h = p.handeling();
  for (const wie of ['a', 'b']) h.noteer({ wie, methode: 'POST', pad: '/p', status: 200 });
  const kind = p.kind(`const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();
    const r=require('./server/bewaartermijnen').veeg(p.db,{echt:true,audit:p.save.audit});console.log(JSON.stringify(r.gedaan));`);
  assert.equal(kind.status, 0, kind.stderr);
  assert.deepEqual(tellingen(JSON.parse(kind.stdout)), { handelingLog: 1 }, 'het andere proces snoeide oud');
  assert.deepEqual(p.lees('handelingLog').map(x => x.wie), ['b', 'a']);
  assert.deepEqual([...p.db.data.handelingLog].map(x => x.wie), ['b', 'a', 'oud'], 'dit proces ziet nog de oude regel');
  const r = bt.veeg(p.db, { echt: true, audit: p.save.audit });
  assert.deepEqual([r.gedaan, r.overgeslagen], [[], []], 'in de transactie is er geen verlopen staart');
  assert.deepEqual(p.lees('handelingLog').map(x => x.wie), ['b', 'a'], 'geen verse regel gewist');
  assert.equal(h.ketenstand().ok, true);
});

/* TWEE TRANSACTIES IN DE VEEGROUTE (de kop van server/bewaarjournaal.js). De
   journalen legt veeg() zelf vast, de andere takken de save van de route.
   Gooit die save, dan meldt de route de veeg toch (log en beveiliging) en
   geeft hij de fout door; in SQL staan de journalen gesnoeid en de meldingen
   niet. Een vers proces (een herstart) vindt die daar nog verlopen en veegt
   ze; hier heeft dit proces ze al uit het geheugen, zodat een volgende ronde
   hier niets vindt en de volgende volle save ze vastlegt. */
test('gooit de save van de veegroute, dan komt de melding toch, en maakt een vers proces of de volgende save de halve veeg af', async t => {
  const keten = require('../server/lib/keten');
  const oud = keten.schakel({ at: geleden(400), wie: 'oud' }, null, 1), verlopen = { at: geleden(400) }, vers = { at: geleden(1) };
  const p = require('./lib/audit-rijen-fixture')(t, { handelingLog: [oud], notifications: { x: [verlopen], y: [vers] } });
  p.handeling().noteer({ wie: 'a', methode: 'POST', pad: '/p', status: 200 });
  const meldingen = [], { log } = require('../server/log'), warn = t.mock.method(log, 'warn', () => {});
  const save = Object.assign(() => { throw new Error('schijf vol (gesimuleerd)'); }, { audit: p.save.audit });
  const veeg = veegroute(p, { save, beveilig: { meld: (soort, ernst, tekst) => meldingen.push([soort, ernst, tekst]) } });
  await assert.rejects(veeg({ bevestig: 'WIS' }), /schijf vol/, 'de route geeft de fout van de save door');
  assert.deepEqual(meldingen, [['bewaartermijnen-geveegd', 'waarschuwing', '2 item(s) verwijderd omdat ze over hun bewaartermijn waren.']]);
  assert.deepEqual(warn.mock.calls.map(c => [c.arguments[0], c.arguments[1].totaal]), [['bewaartermijnen-geveegd', 2]]);
  assert.deepEqual(p.lees('handelingLog').map(x => x.wie), ['a'], 'het journaal is in zijn eigen transactie gesnoeid');
  assert.deepEqual(p.lees('notifications'), { x: [verlopen], y: [vers] }, 'de meldingen niet');
  assert.deepEqual(p.db.data.notifications.x, [], 'in het geheugen wel');

  const kind = p.kind(`const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();
    console.log(JSON.stringify(require('./server/bewaartermijnen').veeg(p.db,{echt:true,audit:p.save.audit}).gedaan));`);
  assert.equal(kind.status, 0, kind.stderr);
  assert.deepEqual(tellingen(JSON.parse(kind.stdout)), { notifications: 1 }, 'een vers proces vindt de melding in SQL nog verlopen en veegt hem');
  assert.deepEqual(bt.veeg(p.db, { echt: true, audit: p.save.audit }).gedaan, [], 'een volgende ronde hier vindt niets meer');
  p.save();
  assert.deepEqual(p.lees('notifications'), { x: [], y: [vers] }, 'de volgende volle save legt de veeg vast');
  assert.deepEqual(p.lees('handelingLog').map(x => x.wie), ['a']);
});

/* GOOIT VEEG() ZELF NA DE JOURNAALBATCH, dan staat de snoei van het journaal
   al vast. De route meldt dan wat de poort vastlegde (`vastgelegd`, de kop
   van server/bewaarjournaal.js), zegt dat er mogelijk meer uit andere takken
   ging, en geeft de fout door. Hier gooit een item in notifications waarvan
   de datum bij het lezen gooit: een `at` zonder prototype, of een `at` die
   zelf een object is, met een getter voor Symbol.toPrimitive die ERBIJ hangt
   aan Object.prototype, alleen tijdens de route. (Een `at` die daar ERBIJ
   hangt, leest de veeg niet: zie de toets daarvoor hieronder.) De verlopen
   sollicitatie ging er in het geheugen al uit en telt niet mee. Met een
   beveiliging die zelf niet bewaart, staat hij nog in SQL tot de volgende
   volle save; met de echte beveiliging (server/beveiliging.js) legt de save
   in haar meld() hem meteen vast, samen met de melding.
   Zakt de batch zelf, of is er geen verlopen journaalstaart, dan legde de
   poort niets vast en komt er geen melding. De telling: met twee levende
   journalen telt de melding beide snoeien; in een verouderd proces, waar
   een ander proces de staart al snoeide, telt ze wat de rewrite in de
   transactie weghaalde (niets), niet wat het geheugen nog verlopen zag. */
test('gooit veeg() na de journaalbatch, dan meldt de route wat de poort vastlegde en geeft hij de fout door', async t => {
  const keten = require('../server/lib/keten');
  const oud = keten.schakel({ at: geleden(400), wie: 'oud' }, null, 1), sol = { at: geleden(400) };
  const getter = () => Object.defineProperty(Object.prototype, Symbol.toPrimitive, { configurable: true,
    get() { if (Object.hasOwn(this, 'als')) throw new Error('getter op Object.prototype[Symbol.toPrimitive]'); } });
  const melding = n => ['bewaartermijnen-geveegd', 'waarschuwing',
    n + ' item(s) verwijderd omdat ze over hun bewaartermijn waren. De veeg brak af; mogelijk ging er meer weg uit andere takken.'];
  for (const [geval, journaal, item, fout, gemeld] of [
    ['een datum zonder prototype', [oud], { at: Object.create(null) }, /primitive/, 1],
    ['een getter op Object.prototype', [oud], { at: { als: 'object' } }, /getter op Object\.prototype\[Symbol\.toPrimitive\]/, 1],
    ['geen verlopen journaalstaart', [], { at: Object.create(null) }, /primitive/, 0],
    ['de batch zakt', [oud], { at: Object.create(null) }, /batch zakt/, 0],
    ['de echte beveiliging', [oud], { at: Object.create(null) }, /primitive/, 1],
    ['twee journalen', [oud], { at: Object.create(null) }, /primitive/, 2],
    ['verouderd proces', [oud], { at: Object.create(null) }, /primitive/, 0]]) {
    await t.test(geval, async st => {
      const twee = geval === 'twee journalen', echt = geval === 'de echte beveiliging';
      const p = require('./lib/audit-rijen-fixture')(st, { handelingLog: journaal, applications: { v: [sol] }, notifications: { x: [item] },
        ...(twee ? { securityLog: [oud] } : {}) });
      p.handeling().noteer({ wie: 'a', methode: 'POST', pad: '/p', status: 200 });
      if (twee) maakInlog(p).logInlog('wachtwoord', true, 'a', { ip: '1' });
      if (geval === 'verouderd proces') {
        const kind = p.kind(`const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();
          console.log(JSON.stringify(require('./server/bewaartermijnen').veeg(p.db,{echt:true,audit:p.save.audit}).gedaan));`);
        assert.equal(kind.status, 0, kind.stderr);
        assert.equal(tellingen(JSON.parse(kind.stdout)).handelingLog, 1, 'het andere proces snoeide de staart');
        assert.deepEqual([...p.db.data.handelingLog].map(x => x.wie), ['a', 'oud'], 'dit proces ziet hem nog');
      }
      const voor = p.lees('handelingLog').map(x => x.wie), meldingen = [], { log } = require('../server/log');
      const warn = st.mock.method(log, 'warn', () => {});
      const audit = geval !== 'de batch zakt' ? p.save.audit
        : { open: n => p.save.audit.open(n), batch: f => p.save.audit.batch(() => { f(); throw new Error('batch zakt'); }) };
      const beveilig = echt ? require('../server/beveiliging')({ db: p.db, save: p.save })
        : { meld: (soort, ernst, tekst) => meldingen.push([soort, ernst, tekst]) };
      const veeg = veegroute(p, { save: Object.assign(() => p.save(), { audit }), beveilig });
      if (geval === 'een getter op Object.prototype') getter();
      try { await assert.rejects(veeg({ bevestig: 'WIS' }), fout, 'de route geeft de fout door'); }
      finally { delete Object.prototype[Symbol.toPrimitive]; }
      if (echt) {
        const sql = (p.lees('techniek').beveiliging || []).map(m => [m.type, m.ernst, m.tekst]);
        assert.deepEqual(sql, [melding(1)], 'de echte beveiliging bewaarde de melding');
        meldingen.push(...sql);
      }
      assert.deepEqual(meldingen, gemeld ? [melding(gemeld)] : []);
      assert.deepEqual(warn.mock.calls.map(c => [c.arguments[0], c.arguments[1].totaal]), gemeld ? [['bewaartermijnen-geveegd', gemeld]] : []);
      assert.deepEqual(p.lees('handelingLog').map(x => x.wie), gemeld ? ['a'] : voor, gemeld ? 'de snoei staat vast' : 'er is niets gesnoeid');
      if (twee) assert.deepEqual(p.lees('securityLog').map(x => x.wie), ['a'], 'ook securityLog is gesnoeid');
      if (echt) assert.deepEqual(p.lees('applications'), { v: [] }, 'de save van de melding legde ook de sollicitatie vast');
      else assert.deepEqual(p.lees('applications'), { v: [sol] }, 'de sollicitatie staat nog in SQL');
      if (geval === 'de batch zakt') { assert.deepEqual(p.db.data.applications, { v: [sol] }, 'veeg() gooide voor de andere takken'); return; }
      assert.deepEqual(p.db.data.applications, { v: [] }, 'in het geheugen is de sollicitatie weg');
      p.save();
      assert.deepEqual(p.lees('applications'), { v: [] }, 'de volgende volle save legt dat vast');
    });
  }
});

/* EEN REWRITE ZONDER GEHEEL AANTAL, ook in een proces dat wel mag schrijven:
   geeft de poort een leeg resultaat terug, dan telt het journaal als
   overgeslagen met de reden 'journaalpoort', en komt er niets in
   `vastgelegd`. */
test('een rewrite zonder geheel aantal telt als overgeslagen en komt niet in vastgelegd', () => {
  const { journalen } = require('../server/bewaarjournaal');
  const lijst = [{ at: geleden(1) }, { at: geleden(400) }];
  lijst[Symbol.for('rtg.db.nietVolgen')] = true;
  const audit = { open: () => ({ rewrite: () => ({}) }), batch: f => f() }, vastgelegd = { aantal: 0 };
  const uit = journalen({ data: { handelingLog: lijst }, beleid: bt.BELEID, nu: Date.now(), echt: true, audit, vastgelegd });
  assert.deepEqual([...uit.values()].map(g => [g.tak, g.aantal, g.reden]), [['handelingLog', 1, 'journaalpoort']]);
  const r = bt.veeg({ data: { handelingLog: lijst } }, { echt: true, audit, vastgelegd });
  assert.deepEqual(r.overgeslagen.map(g => [g.tak, g.aantal, g.reden]), [['handelingLog', 1, 'journaalpoort']]);
  assert.deepEqual([r.gedaan, r.totaal, vastgelegd.aantal], [[], 0, 0]);
  assert.equal(lijst.length, 2, 'de lijst zelf is niet aangeraakt');
});

/* DE GRENS VAN DE JOURNAALVEEG, op journalen() zelf, met een nagemaakte poort
   die de snoei op een kopie van de lijst uitvoert. Een regel precies op de
   grens is niet over zijn termijn (net als in de andere takken van veeg():
   alleen `t < grens` is verlopen). De rewrite in de transactie rekent met
   dezelfde grens als de telling ervoor, niet met een klok die intussen
   verder liep: hier ligt `nu` een dag terug, en een regel die nu wel
   verlopen is maar op `nu` niet, blijft staan. En krijgt de snoei geen
   lijst, dan haalt hij niets weg en telt hij niets. */
test('de journaalveeg rekent in de transactie met dezelfde grens, en een regel precies op de grens blijft', () => {
  const { journalen } = require('../server/bewaarjournaal');
  const nu = Date.now() - DAG, grens = nu - 365 * DAG;
  const lijst = [{ at: grens + DAG / 2, wie: 'later verlopen' }, { at: grens, wie: 'op de grens' }, { at: grens - 1, wie: 'verlopen' }];
  lijst[Symbol.for('rtg.db.nietVolgen')] = true;
  const veeg = invoer => {
    const na = {}, vastgelegd = { aantal: 0 };
    const audit = { open: () => ({ rewrite: snoei => { na.lijst = invoer && [...invoer]; return snoei(na.lijst); } }), batch: f => f() };
    const uit = journalen({ data: { handelingLog: lijst }, beleid: bt.BELEID, nu, echt: true, audit, vastgelegd });
    return { gedaan: [...uit.values()].map(g => [g.tak, g.aantal, g.reden]), vastgelegd: vastgelegd.aantal, na: na.lijst && na.lijst.map(x => x.wie) };
  };
  assert.deepEqual(veeg(lijst), { gedaan: [['handelingLog', 1, undefined]], vastgelegd: 1, na: ['later verlopen', 'op de grens'] },
    'alleen de regel voor de grens gaat weg, met de grens van `nu`');
  assert.deepEqual(veeg(undefined), { gedaan: [['handelingLog', 0, undefined]], vastgelegd: 0, na: undefined }, 'zonder lijst snoeit en telt de rewrite niets');
  assert.equal(lijst.length, 3, 'de lijst zelf is niet aangeraakt');
});

/* WAT ERBIJ HANGT AAN OBJECT.PROTOTYPE, tijdens de veegroute (de kop van
   server/bewaarjournaal.js). Met een accessor `reden` daar (een getter, en
   een setter die niets doet) telt een geslaagde journaalsnoei niet als
   overgeslagen: de regels van journalen() hebben geen prototype. De route
   meldt de snoei, schrijft log.warn en doet zijn save, precies zoals
   zonder accessor. */
test('een reden die ERBIJ hangt aan Object.prototype verbergt geen journaalsnoei', async t => {
  for (const geval of ['een accessor op Object.prototype.reden', 'zonder accessor']) {
    await t.test(geval, async st => {
      const keten = require('../server/lib/keten');
      const p = require('./lib/audit-rijen-fixture')(st, { handelingLog: [keten.schakel({ at: geleden(400), wie: 'oud' }, null, 1)] });
      p.handeling().noteer({ wie: 'a', methode: 'POST', pad: '/p', status: 200 });
      const meldingen = [], { log } = require('../server/log'), warn = st.mock.method(log, 'warn', () => {});
      let saves = 0;
      const veeg = veegroute(p, { save: Object.assign(() => { saves++; p.save(); }, { audit: p.save.audit }),
        beveilig: { meld: (soort, ernst, tekst) => meldingen.push(tekst) } });
      if (geval !== 'zonder accessor') Object.defineProperty(Object.prototype, 'reden', { configurable: true, get: () => 'x', set() {} });
      let r;
      try { r = await veeg({ bevestig: 'WIS' }); } finally { delete Object.prototype.reden; }
      assert.deepEqual([r.totaal, tellingen(r.gedaan), r.overgeslagen], [1, { handelingLog: 1 }, []]);
      assert.deepEqual(meldingen, ['1 item(s) verwijderd omdat ze over hun bewaartermijn waren.']);
      assert.deepEqual([warn.mock.calls.length, saves], [1, 1], 'een log.warn en de save van de route');
      assert.deepEqual(p.lees('handelingLog').map(x => x.wie), ['a'], 'de snoei staat vast');
    });
  }
});

/* Een datum telt alleen als eigen veld van het item (datumVan in
   server/bewaarjournaal.js). Een getter `at` die ERBIJ hangt aan
   Object.prototype en een oude datum geeft, maakt een item zonder datum
   niet verlopen: niet in het rapport, niet in een levend journaal (daar
   stopt de regel zonder datum de telling nog steeds) en niet in een andere
   tak. Een item met een eigen oude datum gaat wel weg. */
test('een datum die ERBIJ hangt aan Object.prototype maakt een item zonder datum niet verlopen', async t => {
  const p = require('./lib/audit-rijen-fixture')(t, { notifications: { x: [{ title: 'zonder datum' }] }, applications: { v: [{ at: geleden(400) }] } });
  const sec = p.save.audit.open('securityLog');
  for (const rij of [{ wie: 'zonder' }, { at: geleden(1), wie: 'vers' }]) sec.append(() => rij);
  const meldingen = [], { log } = require('../server/log');
  t.mock.method(log, 'warn', () => {});
  const veeg = veegroute(p, { save: Object.assign(() => p.save(), { audit: p.save.audit }),
    beveilig: { meld: (soort, ernst, tekst) => meldingen.push(tekst) } });
  Object.defineProperty(Object.prototype, 'at', { configurable: true, get: () => geleden(400) });
  let rapport, r;
  try { rapport = bt.rapport(p.db); r = await veeg({ bevestig: 'WIS' }); } finally { delete Object.prototype.at; }
  assert.deepEqual(Object.fromEntries(rapport.regels.filter(x => x.verlopen).map(x => [x.tak, x.verlopen])), { applications: 1 },
    'het rapport telt alleen het item met een eigen oude datum');
  assert.deepEqual([tellingen(r.gedaan), r.overgeslagen], [{ applications: 1 }, []]);
  assert.deepEqual(p.lees('securityLog').map(x => x.wie), ['vers', 'zonder'], 'de journaalregel zonder datum blijft staan');
  assert.deepEqual(p.lees('notifications'), { x: [{ title: 'zonder datum' }] }, 'het item zonder datum blijft staan');
  assert.deepEqual(p.lees('applications'), { v: [] }, 'het item met een eigen oude datum is weg');
  assert.deepEqual(meldingen, ['1 item(s) verwijderd omdat ze over hun bewaartermijn waren.']);
});

/* `bevestig` telt alleen als eigen veld van de body (server/routes/techniek/
   bewaren.js). Een 'WIS' die ERBIJ hangt aan Object.prototype, als gewoon
   veld of als getter, maakt bij een eigen body {} van een proef geen echte
   ronde: de bewaarveeg wist niets, vraagt geen passkey en meldt niets, en
   de gezinnenveeg krijgt echt: false. Met een eigen 'WIS' is het wel de
   echte ronde. */
test('een bevestiging die ERBIJ hangt aan Object.prototype maakt van een proef geen echte ronde', async t => {
  const sol = { at: geleden(400) }, p = require('./lib/audit-rijen-fixture')(t, { applications: { v: [sol] } });
  const routes = {}, door = (req, res, next) => next(), meldingen = [], eisen = [], gezinnen = [];
  require('../server/routes/techniek/bewaren')({ app: { post: (pad, ...h) => { routes[pad] = h.at(-1); } }, db: p.db,
    save: p.save, techAuth: door, eigenaarAlleen: door, sessieSleutel: () => 's',
    zwaar: { eis: async (u, actie) => { eisen.push(actie); return {}; } },
    beveilig: { meld: (soort) => meldingen.push(soort) },
    kern: { rtf: { gezinBewaren: { veeg: ({ echt }) => { gezinnen.push(echt); return { echt, gewist: 0 }; } } } } });
  const roep = async (pad, body) => { let uit; await routes[pad]({ body, techUser: { id: 'eigenaar' } }, { json: x => { uit = x; } }); return uit; };
  for (const [vorm, d] of [['getter', { get: () => 'WIS' }], ['gewoon veld', { value: 'WIS', writable: true }]]) {
    Object.defineProperty(Object.prototype, 'bevestig', { configurable: true, ...d });
    let proef;
    try { proef = await roep('/api/techniek/bewaren/veeg', {}); await roep('/api/techniek/bewaren/gezinnen', {}); }
    finally { delete Object.prototype.bevestig; }
    assert.equal(proef.echt, false, vorm);
    assert.match(proef.uitleg, /PROEF/);
    assert.deepEqual([eisen, meldingen, gezinnen.splice(0)], [[], [], [false]], vorm + ': geen passkey, geen melding, en de gezinnen als proef');
    assert.deepEqual([p.lees('applications'), p.db.data.applications], [{ v: [sol] }, { v: [sol] }], vorm + ': niets gewist');
  }
  assert.equal((await roep('/api/techniek/bewaren/veeg', { bevestig: 'WIS' })).echt, true, 'een eigen WIS is de echte ronde');
  assert.deepEqual([eisen, meldingen, p.lees('applications')], [['eigenaar-bewaarveeg'], ['bewaartermijnen-geveegd'], { v: [] }]);
});

/* Ook `body` telt alleen als eigen veld van het verzoek (server/routes/
   techniek/bewaren.js), en de bytes van het lichaam alleen als eigen veld
   van het verzoek (leesBody in server/web/body.js). Elk geval gaat door
   web.json(), over HTTP/1. Een POST zonder lichaam laat req.body ongezet;
   dat is een proef, ook met een body die als gewoon veld ERBIJ hangt aan
   Object.prototype, zoals een vervuiling met
   {"__proto__":{"body":{"bevestig":"WIS"}}}. Een body null is een proef,
   zonder TypeError. Een proef met lichaam {} blijft een proef als er bytes
   met 'WIS' als gewoon veld ERBIJ hangen op
   Object.prototype._rtgProxyBody. Een proef met lichaam {} blijft ook een
   proef als er een accessor op body ERBIJ hangt die een body met 'WIS'
   teruggeeft, met een setter die slikt of zonder setter: web.json() zet
   het lichaam als eigen veld, zonder te gooien. Telkens: geen passkey,
   geen melding, de gezinnen als proef, niets gewist.
   Een eigen lichaam met 'WIS' is de echte ronde. */
test('een verzoek zonder eigen body, of met lichaamsbytes die ERBIJ hangen, blijft een proef', async t => {
  const { EventEmitter } = require('node:events'), web = require('../server/web/body');
  const verzoek = lichaam => Object.assign(new EventEmitter(), { method: 'POST', httpVersionMajor: 1, techUser: { id: 'eigenaar' },
    headers: lichaam == null ? {} : { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(lichaam)) } });
  const proefWIS = Buffer.from('{"bevestig":"WIS"}');
  for (const [geval, lichaam, erbij] of [
    ['zonder lichaam', null, null],
    ['body null', null, null],
    ['een body ERBIJ', null, ['body', { bevestig: 'WIS' }]],
    ['lichaamsbytes ERBIJ', '{}', ['_rtgProxyBody', proefWIS]],
    ['een body-accessor ERBIJ die de toewijzing slikt', '{}', ['body', { bevestig: 'WIS' }, { set() {} }]],
    ['een body-getter ERBIJ zonder setter', '{}', ['body', { bevestig: 'WIS' }, {}]],
    ['een eigen WIS', '{"bevestig":"WIS"}', null]]) {
    await t.test(geval, async st => {
      const sol = { at: geleden(400) }, p = require('./lib/audit-rijen-fixture')(st, { applications: { v: [sol] } });
      const routes = {}, door = (req, res, next) => next(), meldingen = [], eisen = [], gezinnen = [];
      require('../server/routes/techniek/bewaren')({ app: { post: (pad, ...h) => { routes[pad] = h.at(-1); } }, db: p.db,
        save: p.save, techAuth: door, eigenaarAlleen: door, sessieSleutel: () => 's',
        zwaar: { eis: async (u, actie) => { eisen.push(actie); return {}; } },
        beveilig: { meld: (soort) => meldingen.push(soort) },
        kern: { rtf: { gezinBewaren: { veeg: ({ echt }) => { gezinnen.push(echt); return { echt, gewist: 0 }; } } } } });
      const roep = async pad => {
        const req = verzoek(lichaam);
        await new Promise((ok, nee) => {
          web.json({ limit: '8mb' })(req, {}, e => (e ? nee(e) : ok()));
          if (lichaam != null) setImmediate(() => { req.emit('data', Buffer.from(lichaam)); req.emit('end'); });
        });
        if (geval === 'body null') req.body = null;
        let uit;
        await routes[pad](req, { json: x => { uit = x; } });
        return uit;
      };
      if (erbij && erbij[2]) Object.defineProperty(Object.prototype, erbij[0], { configurable: true, get: () => erbij[1], ...erbij[2] });
      else if (erbij) Object.prototype[erbij[0]] = erbij[1];   // een gewoon veld, zoals een vervuiling het neerzet
      let veeg;
      try { veeg = await roep('/api/techniek/bewaren/veeg'); await roep('/api/techniek/bewaren/gezinnen'); }
      finally { if (erbij) delete Object.prototype[erbij[0]]; }
      if (geval === 'een eigen WIS') {
        assert.equal(veeg.echt, true);
        assert.deepEqual([eisen, meldingen, gezinnen], [['eigenaar-bewaarveeg', 'eigenaar-bewaarveeg'], ['bewaartermijnen-geveegd'], [true]]);
        assert.deepEqual([p.lees('applications'), p.db.data.applications], [{ v: [] }, { v: [] }]);
        return;
      }
      assert.equal(veeg.echt, false);
      assert.match(veeg.uitleg, /PROEF/);
      assert.deepEqual([eisen, meldingen, gezinnen], [[], [], [false]], 'geen passkey, geen melding, en de gezinnen als proef');
      assert.deepEqual([p.lees('applications'), p.db.data.applications], [{ v: [sol] }, { v: [sol] }], 'niets gewist');
    });
  }
});

/* Een null-item in een tak (datumVan in server/bewaarjournaal.js): het
   heeft geen datum, dus het blijft staan, en rapport en veeg gooien niet. */
test('een null-item in een tak blijft staan, en rapport en veeg gooien niet', () => {
  const db = { data: { securityLog: [null, { at: geleden(730) }], notifications: { x: [null, { at: geleden(400) }] } } };
  const rapport = bt.rapport(db);
  assert.deepEqual(Object.fromEntries(rapport.regels.filter(x => x.verlopen).map(x => [x.tak, [x.totaal, x.verlopen]])),
    { securityLog: [2, 1], notifications: [2, 1] });
  assert.deepEqual(tellingen(bt.veeg(db, { echt: true }).gedaan), { securityLog: 1, notifications: 1 });
  assert.deepEqual(db.data, { securityLog: [null], notifications: { x: [null] } }, 'het null-item blijft staan');
});

/* Een EIGEN datum die zelf een object is, zet Date.parse om, en dat leest
   een getter voor Symbol.toPrimitive die ERBIJ hangt aan Object.prototype
   (de kop van server/bewaarjournaal.js). Geeft die een datum over de
   termijn, dan geldt het item als verlopen: het rapport telt het en een
   echte veeg wist het, in een lijst, in een kaart van lijsten en als
   oudste regel van een levend journaal (via de journaalpoort). Zonder die
   haak heeft zo'n item geen bruikbare datum en blijft het staan. */
test('een eigen datum die een object is, geldt als verlopen als een Symbol.toPrimitive die ERBIJ hangt een oude datum geeft', t => {
  const object = () => ({ at: { als: 'object' } }), vers = { at: geleden(1) };
  const db = () => ({ data: { securityLog: [vers, object()], notifications: { x: [object(), vers] } } });
  const zonder = db();
  assert.deepEqual(bt.veeg(zonder, { echt: true }).gedaan, [], 'zonder haak blijft het staan');
  const met = db();
  Object.defineProperty(Object.prototype, Symbol.toPrimitive, { configurable: true,
    get() { if (Object.hasOwn(this, 'als')) return () => geleden(400); } });
  let rapport, r;
  try { rapport = bt.rapport(met); r = bt.veeg(met, { echt: true }); } finally { delete Object.prototype[Symbol.toPrimitive]; }
  assert.deepEqual(Object.fromEntries(rapport.regels.filter(x => x.verlopen).map(x => [x.tak, x.verlopen])), { securityLog: 1, notifications: 1 });
  assert.deepEqual(tellingen(r.gedaan), { securityLog: 1, notifications: 1 });
  assert.deepEqual(met.data, { securityLog: [vers], notifications: { x: [vers] } }, 'de veeg wiste het');

  const p = require('./lib/audit-rijen-fixture')(t, {}), sec = p.save.audit.open('securityLog');
  for (const rij of [{ at: { als: 'object' }, wie: 'object' }, { at: geleden(1), wie: 'vers' }]) sec.append(() => rij);
  Object.defineProperty(Object.prototype, Symbol.toPrimitive, { configurable: true,
    get() { if (Object.hasOwn(this, 'als')) return () => geleden(400); } });
  try { r = bt.veeg(p.db, { echt: true, audit: p.save.audit }); } finally { delete Object.prototype[Symbol.toPrimitive]; }
  assert.deepEqual([tellingen(r.gedaan), r.overgeslagen], [{ securityLog: 1 }, []]);
  assert.deepEqual(p.lees('securityLog').map(x => x.wie), ['vers'], 'de poort snoeide de regel in SQL');
});
