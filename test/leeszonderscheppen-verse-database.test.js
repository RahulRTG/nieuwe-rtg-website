/* KIJKEN OP EEN VERSE DATABASE -- lezen zonder scheppen, deel twee.

   test/leeszonderscheppen.test.js bewaakt vooral het weigerpad: een 404 laat geen
   meubilair achter. Dit bestand bewaakt het pad dat WEL lukt. Op PostgreSQL
   weigert de responsepoort een geslaagd verzoek dat iets veranderde zonder
   save() (server/db/postgres-verzoeken.js), en dat is terecht: anders zegt het
   scherm "gelukt" over iets dat nergens staat. Een lege lijst of kaart laat de
   poort door (server/db/legebak.js), maar een lezer die bij zijn eerste blik een
   INGERICHTE standaard neerzette -- een stand, een datum, een schakelaar -- gaf
   op een lege database een 500 aan wie alleen keek. Gemeten op 28 december 2026.

   Elk blok eist twee dingen:
   1. de lezers veranderen niets wat de poort zou weigeren, en bewaren niets. De
      weging is die van de poort zelf en geen kopie ervan;
   2. TEGENPROEF: het schrijfpad landt nog in de echte opslag. Een lezer die op
      een los exemplaar werkt is goed; een schrijver die dat doet verliest werk
      en zegt toch "gelukt".

   De proef met een echte database en elke route: test/verse-database.pg.test.js.
   Draai los: node --test test/leeszonderscheppen-verse-database.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { zonderLegeBakken } = require('../server/db/legebak');

const schoon = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200);
function vers(data = {}) {
  let saves = 0;
  return { db: { data }, save: () => { saves++; }, saves: () => saves };
}
/* De collecties waar de responsepoort op zou weigeren, met wat er nu in staat. */
function geweigerd(voor, na) {
  const a = JSON.parse(voor), b = JSON.parse(na);
  const anders = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  return zonderLegeBakken(anders.map(k => ({ sleutel: k, basisBestaat: k in a, basisJson: JSON.stringify(a[k]),
    waardeBestaat: k in b, waardeJson: JSON.stringify(b[k]) }))).map(w => w.sleutel + ' = ' + String(w.waardeJson).slice(0, 200));
}
/* Elke lezer apart, zodat een rode regel zegt WIE er iets neerzette. */
function leestAlleen({ db, saves }, lezers) {
  for (const [wat, lees] of Object.entries(lezers)) {
    const voor = JSON.stringify(db.data), teller = saves();
    lees();
    assert.deepEqual(geweigerd(voor, JSON.stringify(db.data)), [], wat + ' verandert de opslag niet');
    assert.equal(saves(), teller, wat + ' bewaart niets');
  }
}
/* En de schrijver: hij verandert de echte opslag en bevestigt dat met save(). */
function schrijft({ db, saves }, wat, doe) {
  const voor = JSON.stringify(db.data), teller = saves();
  const uit = doe();
  assert.notEqual(JSON.stringify(db.data), voor, wat + ' landt in de opslag');
  assert.ok(saves() > teller, wat + ' wordt bewaard');
  return uit;
}

/* ------------------------------------------------- de organisatie en haar post */
test('organisatie: een reisaanvraag of uitvoer vraagt haar stand en haar pakket, en legt geen van beide vast', () => {
  const o = vers({ tenants: { 'O-A': { org: 'O-A', bij: '2026-12-01T00:00:00.000Z', werkruimtes: [], zaken: [] } } });
  const register = require('../server/kern/tenant/register')({ db: o.db, save: o.save, schoon, crypto });
  const loop = require('../server/kern/tenant/levensloop')({ db: o.db, save: o.save, schoon, register, uitgang: {} });
  const contract = require('../server/kern/tenant/contract')({ db: o.db, save: o.save, schoon });
  leestAlleen(o, { stand: () => assert.equal(loop.stand('O-A').stand, 'actief'),
    contract: () => assert.equal(contract.van('O-A').pakket, 'proef'),
    'mag er een werkruimte bij': () => assert.equal(contract.magWerkruimteErbij('O-A').ok, true) });
  schrijft(o, 'de opzegging', () => assert.equal(loop.zet('O-A', { naar: 'opzegging', reden: 'einde van de proef', door: 'Techniek' }).ok, true));
  assert.equal(o.db.data.tenants['O-A'].levensloop.stand, 'opzegging');
});

test('gedeeld postvak: een bericht openen maakt geen dossier, eraan werken wel', () => {
  const o = vers({ rtmail: { berichten: [{ id: 'm1', van: 'klant', naar: 'balie@rtg', onderwerp: 'Vraag', draad: 'd1', at: '2026-12-01T10:00:00.000Z' }] } });
  const team = { id: 'T1', naam: 'Balie', adres: 'balie@rtg', leden: [{ key: 'user-1', codenaam: 'Nova Vuur' }] };
  o.db.data.rtmailTeams = [team];
  const sla = { klok: () => ({ overschreden: false }), antwoorden: () => [], NORM_MINUTEN: {} };
  const dos = require('../server/kern/rtmail-dossier')({ db: o.db, save: o.save, crypto, sla,
    rtmail: { postvak: () => o.db.data.rtmail.berichten }, team: { teamMet: id => (id === 'T1' ? team : null), isLid: (t, k) => k === 'user-1' } });
  const ik = { key: 'user-1' };
  leestAlleen(o, { dossier: () => assert.equal(dos.dossier(ik, 'T1', 'm1').dossier.status, 'nieuw'),
    overzicht: () => assert.equal(dos.overzicht(ik, 'T1').open, 1),
    'een onbekende status': () => assert.ok(dos.zetStatus(ik, 'T1', 'm1', 'weg').error) });
  schrijft(o, 'een notitie', () => assert.equal(dos.notitie(ik, 'T1', 'm1', 'teruggebeld').ok, true));
  schrijft(o, 'een prioriteit', () => assert.equal(dos.zetPrioriteit(ik, 'T1', 'm1', 'hoog').ok, true));
  schrijft(o, 'een koppeling', () => assert.equal(dos.koppel(ik, 'T1', 'm1', { ticketId: 'TK-1' }).ok, true));
  schrijft(o, 'afhandelen', () => assert.equal(dos.zetStatus(ik, 'T1', 'm1', 'afgehandeld').ok, true));
  assert.deepEqual({ ...team.dossiers.m1, notities: team.dossiers.m1.notities.map(n => [n.door, n.tekst]) },
    { status: 'afgehandeld', prioriteit: 'hoog', notities: [['Nova Vuur', 'teruggebeld']], klantId: null, ticketId: 'TK-1' });
  assert.equal(dos.overzicht(ik, 'T1').open, 0);
});

/* ------------------------------------------------- het schild en de techniek */
test('wacht: het schild stelt zijn vraag bij elk verzoek en legt niets aan', () => {
  const o = vers(), w = require('../server/kern/wacht')({ db: o.db, save: o.save });
  leestAlleen(o, {
    'staat deze bezoeker in quarantaine': () => assert.equal(w.inQuarantaine('203.0.113.9'), false),
    'weren wij nu verkeer': () => assert.equal(w.lastAfworpActief(), false),
    'het bord van het kantoor': () => assert.equal(w.bord().openVoorstellen, 0),
    'een onbekende bron vrijgeven': () => assert.equal(w.vrij('203.0.113.9'), false),
    'een onbekend voorstel beslissen': () => assert.equal(w.beslis('bestaat-niet', 'accepteren').ok, false)
  });
  schrijft(o, 'afsnijden', () => w.isoleer('203.0.113.9', 'toets'));
  assert.equal(w.inQuarantaine('203.0.113.9'), true);
  assert.equal(w.inQuarantaine('203.0.113.8'), false);
  schrijft(o, 'vrijgeven', () => assert.equal(w.vrij('203.0.113.9'), true));
  assert.equal(w.inQuarantaine('203.0.113.9'), false);
});

test('de scanner: het bord toont nul en legt geen telling aan', () => {
  const o = vers(), av = require('../server/kern/antivirus')({ db: o.db, save: o.save });
  leestAlleen(o, {
    'de stand op het bord': () => assert.deepEqual([av.stand().totaal, av.stand().versie, av.stand().laatste], [0, 1, []]),
    'een losse scan zonder registratie': () => assert.equal(av.scan(Buffer.from('gewone tekst'), {}).verdict, 'schoon')
  });
  schrijft(o, 'een scan met registratie', () => av.verwerk(Buffer.from('gewone tekst'), {}));
  schrijft(o, 'een nieuwe handtekening', () => assert.equal(av.voegSignatuurToe({ id: 'toets', patroon: 'xyz' }), true));
  assert.deepEqual([av.stand().totaal, av.stand().schoon, av.stand().versie], [1, 1, 2]);
});

test('incidentcontrole: de stand bekijken legt hem niet vast, ook niet half', () => {
  const functies = require('../server/functies'), maak = require('../server/kern/incidentcontrole');
  const o = vers(), c = maak({ db: o.db, save: o.save, functies });
  leestAlleen(o, { 'het bord zonder incident': () => assert.deepEqual([c.status().modus, c.status().revisie, c.status().audit], ['normaal', 0, []]) });
  schrijft(o, 'waakzaam', () => assert.equal(c.waakzaam('Een toets van de stand', { id: 1 }).modus, 'waakzaam'));
  leestAlleen(o, { 'het bord tijdens een incident': () => assert.deepEqual([c.status().modus, c.status().revisie, c.status().audit.length], ['waakzaam', 1, 1]) });

  // een oude rij zonder audit of revisie leest als leeg en wordt daar niet stil voor aangevuld
  const half = vers({ techniek: { incidentcontrole: { modus: 'waakzaam' } } }), h = maak({ db: half.db, save: half.save, functies });
  leestAlleen(half, { 'een halve rij': () => assert.deepEqual([h.status().modus, h.status().revisie, h.status().auditAantal], ['waakzaam', 0, 0]) });

  /* TEGENPROEF: een ONLEESBARE stand legt de blik wel vast. De terugval wordt gemeld en
     bewaard, en blijft in beeld tot een mens iets doet; eerst wiste de tweede blik hem. */
  const kapot = vers({ techniek: { incidentcontrole: { modus: 'r0mmel', revisie: 3, actief: null, audit: [] } } });
  const k = maak({ db: kapot.db, save: kapot.save, functies, beveilig: { meld: () => kapot.save() } });
  schrijft(kapot, 'de terugval', () => assert.equal(k.status().modus, 'beschermd'));
  leestAlleen(kapot, { 'de tweede blik': () => assert.equal(k.status().standOnbepaald.was, 'r0mmel') });
  k.isoleer('Een mens kiest nu zelf', { id: 1 });
  assert.equal(k.status().standOnbepaald, null);
});

test('beveiliging: vragen of de noodrem aanstaat legt de schakelaar niet vast', () => {
  const o = vers(), b = require('../server/beveiliging')({ db: o.db, save: o.save, notifyOwner: () => {} });
  leestAlleen(o, { 'de stand van de noodrem': () => assert.equal(b.autoAan(), true) });
  assert.equal(b.samenvatting().autoReactie, true);
  schrijft(o, 'de noodrem uitzetten', () => b.zetAuto(false));
  assert.equal(b.autoAan(), false);
  assert.equal(b.samenvatting().autoReactie, false, 'de samenvatting leest dezelfde schakelaar');
});

test('uitrol: de trap bekijken zet geen trede klaar', () => {
  const o = vers(), functies = require('../server/functies');
  const opslag = require('../server/kern/command/opslag')({ db: o.db });
  const { maakUitrolregie } = require('../server/kern/command/uitrolregie');
  const regie = maakUitrolregie({ opslag, save: o.save, functies, meting: { reeksen: () => ({ verzoeken: [] }) },
    schakelFase: () => ({ ok: true, aan: 1, uit: 1 }), nu: () => Date.parse('2026-12-28T09:00:00Z') });
  leestAlleen(o, {
    'de stand': () => assert.equal(regie.stand().trede, null),
    'het oordeel': () => regie.oordeel(),
    'de automaat zonder trede': () => assert.deepEqual(regie.weeg(), { gedaan: null })
  });
  schrijft(o, 'een trede zetten', () => assert.equal(regie.zet('start', 'toets').ok, true));
  assert.equal(regie.stand().trede, 'start');
  assert.equal(regie.stand().geschiedenis.length, 1, 'de stand leest de echte geschiedenis');
});

test('onderzoeker: zijn stand bekijken begint de bouw niet', () => {
  const o = vers();
  const { onderzoeker } = require('../server/kern/rtgonderzoeker')({ db: o.db, save: o.save, crypto, schoon,
    anthropic: null, rtgai: { status: () => ({ waarnemingen: 3 }), noteer: () => {} } });
  leestAlleen(o, {
    'de stand': () => { const s = onderzoeker.status(); assert.equal(s.bouwstappen, 0); assert.equal(s.gestart, null, 'hij is nog niet begonnen'); },
    'een onbekend rapport': () => assert.equal(onderzoeker.rapport('bestaat-niet').status, 404)
  });
  schrijft(o, 'een bouwstap', () => assert.equal(onderzoeker.ontwikkel().bouwstappen, 1));
  assert.equal(onderzoeker.status().bouwstappen, 1);
  assert.ok(onderzoeker.status().gestart > 0, 'nu wel een begin');
});

/* --------------------------------------------------------------------- geld */
test('betaalregie: het overzicht van de aanbieders legt geen regie aan', () => {
  const o = vers();
  const r = require('../server/kern/betaalregie')({ d: () => o.db.data, save: o.save, env: {},
    betaal: { BETALEN_AAN: true, mogelijkheden: () => ({ rails: [{ id: 'demo', echt: false }] }) },
    nu: () => '2026-12-28T09:00:00.000Z' });
  leestAlleen(o, { 'het overzicht': () => assert.equal(r.overzicht().providers.length, 3) });
  schrijft(o, 'een fase zetten', () => r.zetFase('mollie', 'aanvraag', 'IT-team', '', 'it'));
  const voor = JSON.stringify(o.db.data);
  assert.equal(r.overzicht().providers.find(p => p.id === 'mollie').fase, 'aanvraag', 'het overzicht leest de echte rij');
  assert.equal(JSON.stringify(o.db.data), voor);
});

test('economische runtime: opzoeken legt geen wortel aan', () => {
  const o = vers(), { maakOpslag } = require('../server/kern/economie/runtime/opslag');
  const k = maakOpslag({ db: o.db, save: o.save, crypto, nu: () => 1 });
  leestAlleen(o, {
    'een onbekend stuk': () => assert.equal(k.pak('cases', 'X'), null),
    'alle stukken van een soort': () => assert.deepEqual(k.waarden('cases'), []),
    'de feiten van een voornemen': () => assert.deepEqual(k.factLijst('X'), [])
  });
  schrijft(o, 'een stuk zetten', () => k.zet('cases', 'C1', { id: 'C1' }));
  assert.deepEqual(k.pak('cases', 'C1'), { id: 'C1' });
  assert.equal(o.db.data.economischeRuntime.cases.C1.id, 'C1');
});

test('economische runtime: een lid dat het bewijs van zijn bijdrage opent, schrijft er niets op', () => {
  const o = vers(); let tijd = 1000;
  const k = require('../server/kern/economie/runtime/opslag').maakOpslag({ db: o.db, save: o.save, crypto, nu: () => tijd });
  const stand = require('../server/kern/economie/runtime/stand')(k), bewijs = require('../server/kern/economie/runtime/bewijs')(k, { ...stand, publiek: k.kopie });
  k.zet('intents', 'EI1', { id: 'EI1', updatedAt: 1, claimIds: ['CL1'], settlementIds: [], ledgerTransactionIds: [],
    requestedValue: { amountMinor: 100, currency: 'EUR' }, state: { intent: 'ACTIVE', settlement: 'NOT_READY', lifecycle: 'OPEN', recovery: 'NONE' } });
  k.zet('claims', 'CL1', { id: 'CL1', intentId: 'EI1', amountMinor: 100, currency: 'EUR', mode: 'EXTERNAL', status: 'HELD' });
  tijd = 2000;
  leestAlleen(o, {
    'het voornemen': () => assert.equal(stand.bekijk('EI1').state.settlement !== undefined, true),
    'een onbekend voornemen': () => assert.equal(stand.bekijk('bestaat-niet'), null),
    'het bewijs': () => assert.equal(bewijs.proof('EI1').intent.id, 'EI1'),
    'het overzicht': () => assert.equal(bewijs.overzicht().intents, 1)
  });
  assert.equal(o.db.data.economischeRuntime.intents.EI1.updatedAt, 1);
  // TEGENPROEF: de handeling zelf rekent wel vast wat de lezer alleen toont
  k.zet('claims', 'CL1', { ...k.pak('claims', 'CL1'), status: 'SETTLED' });
  const gezien = stand.bekijk('EI1').state;
  schrijft({ db: o.db, saves: () => o.saves() }, 'de handeling', () => { stand.herbereken('EI1'); o.save(); });
  assert.deepEqual([o.db.data.economischeRuntime.intents.EI1.state, o.db.data.economischeRuntime.intents.EI1.updatedAt], [gezien, 2000]);
});

test('leren: de stapel van vandaag en de stand openen legt geen bakjes vast, een antwoord wel', () => {
  const o = vers({ leren: { lijsten: { L1: { id: 'L1', naam: 'Frans', van: 'kind', paren: [{ v: 'la maison', a: 'het huis' }, { v: 'le chien', a: 'de hond' }] } } } });
  const c = require('../server/kern/leren/overhoren/curve')({ save: o.save, L: () => o.db.data.leren, schud: () => {} });
  leestAlleen(o, {
    'de stapel': () => assert.equal(c.herhaalVandaag('kind').aantal, 2),
    'de stand': () => assert.deepEqual(c.herhaalStand('kind').lijsten[0].bakken, [2, 0, 0, 0, 0]),
    'een vraag die er niet is': () => assert.equal(c.herhaalAntwoord('kind', { lijstId: 'L1', idx: 9, goed: true }).status, 404),
    'de lijst van een ander': () => assert.equal(c.herhaalAntwoord('ander', { lijstId: 'L1', idx: 0, goed: true }).status, 404)
  });
  schrijft(o, 'een goed antwoord', () => assert.equal(c.herhaalAntwoord('kind', { lijstId: 'L1', idx: 0, goed: true }).bak, 2));
  assert.deepEqual(c.herhaalStand('kind').lijsten[0].bakken, [1, 1, 0, 0, 0]);
  assert.equal(c.herhaalVandaag('kind').aantal, 1);
  // de bakjes groeien en krimpen mee met de lijst, en wat er stond blijft staan
  const l = o.db.data.leren.lijsten.L1; l.paren.push({ v: 'le chat', a: 'de kat' });
  assert.deepEqual(c.herhaalStand('kind').lijsten[0].bakken, [2, 1, 0, 0, 0]);
  l.paren.length = 1;
  assert.deepEqual(c.herhaalStand('kind').lijsten[0].bakken, [0, 1, 0, 0, 0]);
});

test('rechtstreekse betalingen: een zaak zonder ontvangsten krijgt er door te kijken geen teller bij', () => {
  const o = vers(), niets = () => {}, geen = () => null, leeg = () => [];
  const dp = require('../server/kern/directpay').maakDirectpay({ db: o.db, save: o.save, crypto, betaal: {}, betaalWaarheid: {},
    findSupplier: geen, notify: niets, notifySupplier: niets, sseToSupplier: niets, sseToCustomer: niets, sseToOffice: niets,
    logActivity: niets, directBetalingMetRef: geen, directBetalingenVanKlant: leeg, directBetalingenVanZaak: leeg,
    directBetalingenVoegToe: niets, betaalVerzoekMetRef: geen, betaalVerzoekenVoorCodenaam: leeg, betaalVerzoekenVanZaak: leeg,
    betaalVerzoekenVoegToe: niets });
  leestAlleen(o, { 'wat kwam er binnen': () => assert.equal(dp.dpOntvangsten('NOVA').saldo, 0) });
  o.db.data.directOntvangsten = { NOVA: { som: 1200, aantal: 1, uitbetaald: 200 } };
  leestAlleen(o, { 'met ontvangsten': () => assert.equal(dp.dpOntvangsten('NOVA').saldo, 1000, 'de echte teller') });
});

test('giften: de stand lezen legt hem niet vast, de boardroom wel', () => {
  const o = vers();
  const ctx = require('../server/kern/rtfos/basis')({ db: o.db, save: o.save, crypto, boardroomWie: () => null, magBoardroom: () => false });
  Object.assign(ctx, { db: o.db, save: o.save, crypto });
  const gift = require('../server/kern/rtfos/gift')(ctx);
  ctx.S(); // de wortel van FoundationOS zelf; hier gaat het om de stand erin
  leestAlleen(o, {
    'de stand': () => assert.equal(gift.stand().stand, 'dicht'),
    'wat er nog ontbreekt': () => assert.ok(gift.ontbreekt().length > 0)
  });
  schrijft(o, 'de ANBI-stand zetten', () => assert.equal(gift.standZet({ anbi: 'aangevraagd' }, 'Eigenaar').error, undefined));
  assert.equal(gift.stand().anbi, 'aangevraagd', 'de lezer ziet de echte stand');
});

test('markt: rondkijken legt geen marktplaats aan', () => {
  const o = vers();
  const m = require('../server/kern/markt').maakMarkt({ db: o.db, save: o.save, crypto, anthropic: null, schoon,
    notify: () => {}, notifySupplier: () => {}, haversine: () => 0, betaal: null, betaalWaarheid: null });
  const ik = { soort: 'lid', id: 'user-1', naam: 'Rode Vos' };
  leestAlleen(o, {
    'de lijst': () => assert.equal(m.lijst({}, ik).totaal, 0),
    'mijn advertenties': () => assert.deepEqual(m.mijn(ik), []),
    'een onbekende advertentie': () => assert.ok(!m.vind('X')),
    'mijn postvak': () => assert.deepEqual(m.postvak(ik), [])
  });
  /* TEGENPROEF: de lezer geeft de ECHTE rij zodra die er is, want wie een
     advertentie wijzigt zoekt hem eerst met dezelfde vind() op. */
  o.db.data.markt = { ads: [{ id: 'A1', titel: 'Stoel', verkoper: ik, status: 'actief' }] };
  assert.equal(m.vind('A1'), o.db.data.markt.ads[0], 'geen kopie');
  assert.equal(m.mijn(ik).length, 1);
});

/* ------------------------------------------------------------------ het lid */
test('sociaal beleid en levensbeleid: bevestigen wat al gold laat geen rij achter', () => {
  const a = vers(), s = require('../server/kern/socialebeleid')({ db: a.db, save: a.save, soorten: ['antwoord'] }).socialebeleid;
  leestAlleen(a, {
    'een soort aanzetten die al aanstond': () => assert.equal(s.zet('user-1', { soort: 'antwoord', aan: true }).gewijzigd, false),
    'het beleid lezen': () => s.beleid('user-1')
  });
  schrijft(a, 'een soort uitzetten', () => assert.equal(s.zet('user-1', { soort: 'antwoord', aan: false }).gewijzigd, true));
  assert.equal(s.magSoort('user-1', 'antwoord'), false);

  const b = vers(), l = require('../server/kern/levensbeleid')({ db: b.db, save: b.save, stukken: ['agenda', 'ziekte'] }).levensbeleid;
  leestAlleen(b, {
    'een leeg voorstel': () => assert.equal(l.zet('user-1', {}).gewijzigd, false),
    'een slot halen van wat open was': () => assert.equal(l.zet('user-1', { stuk: 'agenda', nooit: false }).gewijzigd, false),
    /* Het stuk klopt en de termijn niet: dan is het antwoord nee, en mag het slot
       er ook niet half op zitten. In het geheugen bleef dat vroeger staan. */
    'een half geldige opdracht': () => assert.equal(l.zet('user-1', { stuk: 'agenda', standaardTot: 0 }).status, 400)
  });
  assert.equal(l.magDelen('user-1', 'agenda'), true);
  schrijft(b, 'een stuk op slot', () => l.zet('user-1', { stuk: 'agenda' }));
  assert.equal(l.magDelen('user-1', 'agenda'), false);
  assert.deepEqual(b.db.data.levensbeleid['user-1'].nooit, ['agenda']);
});

test('neiging: de vragen openen noteert niets, een antwoord wel', () => {
  const o = vers();
  const { neiging } = require('../server/kern/neiging')({ db: o.db, save: o.save, crypto, nu: () => '2026-12-28T09:00:00.000Z' });
  let eerste;
  leestAlleen(o, {
    'de intake openen': () => { eerste = neiging.intake('user-1').vraag; assert.ok(eerste); },
    'het geheugen openen': () => neiging.geheugen('user-1'),
    'iets vergeten dat er niet is': () => assert.equal(neiging.vergeet('user-1', 'X').status, 404),
    'niet hiervoor, op iets dat er niet is': () => assert.equal(neiging.nietVoor('user-1', 'X', 'tonen').status, 404)
  });
  const keuze = eerste.opties[0].onderwerp;
  schrijft(o, 'een antwoord', () => assert.equal(neiging.antwoord('user-1', eerste.id, [keuze]).opgeslagen, 1));
  assert.notEqual((neiging.intake('user-1').vraag || {}).id, eerste.id, 'de beantwoorde vraag komt niet terug');
  const tonen = () => neiging.lees('user-1', 'tonen').neigingen;
  const rij = tonen()[0];
  assert.equal(rij.onderwerp, keuze);
  schrijft(o, 'niet hiervoor gebruiken', () => assert.equal(neiging.nietVoor('user-1', rij.id, 'tonen').ok, true));
  assert.equal(tonen().length, 0);
  schrijft(o, 'vergeten', () => assert.equal(neiging.vergeet('user-1', rij.id).ok, true));
});

test('fluister: een lege sparlijst openen geeft niemand een profiel', () => {
  const o = vers(), f = require('../server/kern/fluister')({ db: o.db, save: o.save, schoon, notify: () => {} });
  const lijst = f.sparLijst || f.fluisterSparLijst, zet = f.sparStatus || f.fluisterSparStatus, erbij = f.sparParkeer || f.fluisterSparParkeer;
  leestAlleen(o, {
    'mijn spar-onderwerpen': () => assert.deepEqual(lijst('user-1').spar, []),
    'een onbekend onderwerp afvinken': () => assert.equal(zet('user-1', 'X', 'besproken').status, 404)
  });
  const uit = schrijft(o, 'een onderwerp parkeren', () => erbij('user-1', 'Of ik minder wil werken'));
  assert.equal(uit.spar.length, 1);
  schrijft(o, 'het afvinken', () => zet('user-1', uit.spar[0].id, 'besproken'));
  assert.deepEqual(lijst('user-1').spar, []);
});

test('onboarding: tellen en bevestigen leggen geen scope aan', async () => {
  const o = vers();
  const k = require('../server/kern/onboarding').maakOnboarding({ db: o.db, save: o.save, crypto, accounts: {}, anthropic: null, schoon });
  const { contract } = k.config('rtg');
  leestAlleen(o, {
    'alle profielen tellen': () => assert.deepEqual(k.profielen(), {}),
    'dezelfde titel nog eens': () => k.zetConfig('rtg', { contract: { titel: contract.titel } })
  });
  const voor = JSON.stringify(o.db.data);
  await k.aiPasAan('rtg', 'doe maar niets', false);
  assert.equal(JSON.stringify(o.db.data), voor, 'een opdracht zonder gevolg verandert niets');
  schrijft(o, 'een nieuwe titel', () => k.zetConfig('rtg', { contract: { titel: 'Nieuwe huisregels' } }));
  assert.equal(o.db.data.onboarding.scopes.rtg.contract.titel, 'Nieuwe huisregels');
  assert.equal(k.config('rtg').contract.titel, 'Nieuwe huisregels');
  assert.equal(k.config('rtg').contract.versie, contract.versie + 1, 'met de versie erbij');
});

test('onderwijs: het paspoort bekijken schrijft niemand in', () => {
  const o = vers(), k = require('../server/kern/onderwijs').maakOnderwijs({ db: o.db, save: o.save, schoon });
  leestAlleen(o, {
    'mijn paspoort': () => assert.equal(k.mijn('user-1').fase, null),
    'het bewijs van een doel': () => k.bewijsVan('user-1', { doel: 'breuken' }),
    'wat terugkomt': () => k.herhalingen('user-1')
  });
  const fase = k.FASEN[0].id;
  schrijft(o, 'inschrijven', () => assert.equal(k.inschrijf('user-1', { fase }).ok, true));
  assert.equal(k.mijn('user-1').fase.id, fase);
  assert.equal(k.mijn('user-2').fase, null, 'alleen dit lid');
});

test('De Residence: de eerste blik richt de suite in, en die wordt ook bewaard', () => {
  const o = vers();
  const { residentie } = require('../server/kern/residentie').maakResidentie({ db: o.db, save: o.save, schoon, sseToCustomer: () => {} });
  const uit = schrijft(o, 'de suite openen', () => residentie.mijnSuite('user-1', 'Rode Vos'));
  assert.ok(uit.suite.meubels.length > 0, 'compleet ingericht');
  assert.equal(o.db.data.residentie.wie['Rode Vos'], 'user-1', 'met een adres');
  leestAlleen(o, { 'de tweede blik': () => residentie.mijnSuite('user-1', 'Rode Vos') });
  schrijft(o, 'een nieuwe codenaam', () => residentie.mijnSuite('user-1', 'Blauwe Reiger'));
  assert.equal(o.db.data.residentie.wie['Blauwe Reiger'], 'user-1');
  /* De hartslag houdt iemand in de kamer. Bleef die alleen in het geheugen, dan
     gaf PostgreSQL op elke hartslag een 500 en was iedereen na 90 seconden weg. */
  residentie.betreed('user-1', 'Blauwe Reiger', 'lobby');
  o.db.data.residentie.kamers.lobby.leden['user-1'].at -= 1000;
  schrijft(o, 'de hartslag', () => assert.equal(residentie.pols('user-1').ok, true));
  o.db.data.residentie.kamers.lobby.leden['user-1'].at -= 1000;
  schrijft(o, 'een gebaar', () => assert.equal(residentie.emote('user-1', { glyf: '♥' }).ok, true));
  residentie.betreed('user-1', 'Blauwe Reiger', 'restaurant');
  schrijft(o, 'een vraag aan tafel', () => assert.equal(residentie.vraag('user-1').ok, true));
});

/* ---------------------------------------------------------------- de spellen */
test('Magnaat: de wereld bekijken maakt geen speler; de opening van de economie is een boeking', () => {
  const o = vers(), functies = require('../server/functies');
  const w = require('../server/kern/magnaatwereld')({ db: o.db, save: o.save, crypto, functies, progressieMag: () => true }).magnaatWereld;
  leestAlleen(o, {
    'mijn teamkamers': () => assert.deepEqual(w.teamkamerMijn('user-1').kamers, []),
    'de wereld': () => assert.ok(w.wereld())
  });
  schrijft(o, 'de eerste blik van het kantoor, die de economie opent', () => assert.ok(w.kantoorStatus()));
  assert.ok(o.db.data.magnaatWereld.economie.boekVolgorde > 0, 'de opening staat in het journaal');
  leestAlleen(o, { 'de tweede blik van het kantoor': () => assert.ok(w.kantoorStatus()) });
  schrijft(o, 'de eerste blik op de eigen wereld', () => assert.equal(w.overzicht('user-1').speler.xp, 0));
  assert.ok(o.db.data.magnaatWereld.spelers['user-1'], 'de speler staat er');
});

test('Magnaat-partnerstudio: de lijsten lezen, de studio van een zaak schrijft', () => {
  const zaak = { code: 'ACME', name: 'Acme Systems', type: 'software', city: 'Amsterdam', menu: [], rooms: [] };
  const o = vers({ suppliers: [zaak] });
  const studio = require('../server/kern/magnaat-partnerstudio')({ db: o.db, save: o.save, crypto,
    findSupplier: c => (c === 'ACME' ? zaak : null) }).magnaatPartnerstudio;
  leestAlleen(o, {
    'de wereldkaart': () => assert.equal(studio.publiekeWereld().bedrijven.length, 0),
    'een onbekend trainingsmodel': () => assert.equal(studio.trainingsmodel('ACME'), null),
    'een training bij een zaak die niet meedoet': () => assert.equal(studio.trainingStart('user-1', 'ACME').status, 404)
  });
  schrijft(o, 'de studio van de zaak openen', () => assert.equal(studio.overzicht(zaak).tweeling.code, 'ACME'));
  assert.ok(o.db.data.magnaatPartnerstudio.bedrijven.ACME);
});

/* Een los exemplaar kost een kopie. Trainingen krijgt er een rij bij per lid dat ooit
   oefende, en de wereldkaart vraagt per bedrijf naar zijn netwerk: kopieerde elke vraag
   alles, dan stond de server bij tien bedrijven en tweeduizend leden twee seconden stil. */
test('Magnaat-partnerstudio: de wereldkaart kopieert elk bedrijf een keer en de trainingen van leden nooit', () => {
  const zaken = ['ACME', 'BETA', 'GAMMA'].map(code => ({ code, name: 'Bedrijf ' + code, type: 'software', city: 'Amsterdam', menu: [], rooms: [] }));
  const o = vers({ suppliers: zaken }), findSupplier = c => zaken.find(z => z.code === c) || null;
  const studio = require('../server/kern/magnaat-partnerstudio')({ db: o.db, save: o.save, crypto, findSupplier }).magnaatPartnerstudio;
  for (const z of zaken) studio.overzicht(z);
  const opslag = o.db.data.magnaatPartnerstudio, geteld = { ACME: 0, BETA: 0, GAMMA: 0 };
  for (const [code, t] of Object.entries(opslag.bedrijven)) {
    t.gepubliceerd = { meta: { versie: 1, hash: 'h' }, snapshot: { id: t.id, code, naam: t.naam, type: t.type, stad: t.stad, profiel: t.profiel,
      locaties: [], afdelingen: [], rollen: [], aanbod: [], werkprocessen: [], spelregels: {} } };
    t.beoordeling = { hash: 'h' }; // een tweeling van voor het vierogenmodel
    t.toJSON = function () { geteld[code]++; return { ...this, toJSON: undefined }; };
  }
  opslag.relaties.push({ id: 'r1', bron: 'ACME', doel: 'BETA', status: 'actief', soort: 'klant' });
  opslag.trainingen['member:user-1'] = { toJSON() { throw new Error('de oefening van een lid hoort niet mee in een kopie'); } };

  const { bedrijven } = studio.publiekeWereld();
  assert.deepEqual(geteld, { ACME: 1, BETA: 1, GAMMA: 1 });
  assert.deepEqual(bedrijven.map(b => [b.code, b.publicatie.releaseModel, b.netwerk.map(r => r.naam)]), [
    ['ACME', 'legacy-een-oog', ['Bedrijf BETA']], ['BETA', 'legacy-een-oog', ['Bedrijf ACME']], ['GAMMA', 'legacy-een-oog', []]]);
  assert.equal(opslag.bedrijven.ACME.gepubliceerd.meta.releaseModel, undefined, 'de opslag zelf blijft zoals hij was');
  // een training openen raakt alleen dat ene bedrijf
  assert.equal(studio.trainingsmodel('beta').snapshot.code, 'BETA');
  assert.deepEqual(geteld, { ACME: 1, BETA: 2, GAMMA: 1 });
  for (const vreemd of ['', '__proto__', 'constructor', 'NIETS']) assert.equal(studio.trainingsmodel(vreemd), null);
});

test('Magnaat-controle: het overzicht zet op een oude wereld geen regie klaar', () => {
  const wereld = {}, o = vers({ wereld });
  const wereldState = () => wereld;
  wereldState.kijk = () => ({ ...wereld });
  const kantoor = { id: 'klantenservice', naam: 'Klantenservice' };
  const c = require('../server/kern/magnaat-controle')({ wereldState, save: o.save, crypto, nu: () => 1700000000000,
    getGraph: () => ({ kantoren: [kantoor], controlepunten: [{ id: 'p1', soort: 'api', sleutel: 'r1', kantoor,
      rol: 'Klantenservice-medewerker', risico: 'groen', functieIds: [] }] }) });
  const baas = { key: 'user-1', boardroom: true, rol: 'Boardroom-regisseur' };
  leestAlleen(o, { 'de korte samenvatting': () => assert.equal(c.korteSamenvatting(baas).totaal, 1) });
  c._state().taken.push({ id: 't1', puntId: 'p1', toegewezenRol: 'Klantenservice-medewerker', status: 'open' });
  assert.equal(wereld.controle.taken.length, 1, 'de schrijver werkt op de echte wereld');
  leestAlleen(o, { 'de samenvatting daarna': () => assert.equal(c.korteSamenvatting(baas).takenOpen, 1) });
});

/* ------------------------------------------------------------------- de zaak */
test('aanwezigheid: de teller bekijken legt hem niet aan', () => {
  const o = vers(), { aanwezigheid } = require('../server/db/opstarttoegang')(o.db);
  leestAlleen(o, { 'hoeveel zijn er binnen': () => assert.equal(aanwezigheid.kijk('NOVA').man, 0) });
  aanwezigheid('NOVA').man += 2;
  assert.equal(o.db.data.aanwezig.NOVA.man, 2, 'tellen landt in de opslag');
  assert.equal(aanwezigheid.kijk('NOVA').man, 2, 'en kijken ziet dezelfde teller');
});

test('horeca: vragen naar bezorging geeft een zaak geen bezorgdienst', () => {
  const o = vers();
  const horeca = require('../server/kern/horeca')({ db: o.db, save: o.save, crypto, schoon });
  const laag = require('../server/kern/horeca/bezorglaag')({ save: o.save, horeca, haversine: () => 0 });
  leestAlleen(o, {
    'de doos van een zaak': () => assert.deepEqual(horeca.Hlees('NOVA').rekeningen, {}),
    'bezorgt u hier': () => assert.equal(laag.bezorgCheck('NOVA', {}, { postcode: '1011AB' }).code, 'geen-zones'),
    'welke sloten zijn er': () => laag.slotenVan('NOVA', '2026-12-28'),
    'een slot reserveren dat niet bestaat': () => assert.equal(laag.reserveerSlot('NOVA', { tijd: '18:00' }).status, 404),
    'een slot teruggeven dat niet bezet was': () => assert.equal(laag.geefSlotTerug('NOVA', { tijd: '18:00', minuten: 15 }).teruggegeven, 0)
  });
  laag.B('NOVA').slotInstel = { '18:00': 60 };
  schrijft(o, 'een slot reserveren', () => assert.equal(laag.reserveerSlot('NOVA', { datum: '2026-12-28', tijd: '18:00', minuten: 15 }).ok, true));
  assert.equal(o.db.data.horeca.NOVA.bezorg.sloten['2026-12-28']['18:00'], 15);
  schrijft(o, 'het slot teruggeven', () => laag.geefSlotTerug('NOVA', { datum: '2026-12-28', tijd: '18:00', minuten: 15 }));
});

/* Deze vijf bewaren hun instellingen OP de zaak. Een zaak die nooit iets instelde
   kreeg er door een blik van een ander standaarden bij geschreven. */
test('instellingen op de zaak: bekijken schrijft niets bij, instellen wel', t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lezen-')); // de bezorgcode bewaart er zijn sleutel
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const winkel = { code: 'WINKEL', name: 'Modehuis', type: 'retail' };
  const auto = { code: 'AUTO', name: 'Garage', type: 'verhuur' };
  const groot = { code: 'GROOT', name: 'Groothandel', type: 'groothandel' };
  const zaken = [winkel, auto, groot];
  const o = vers({ suppliers: zaken }), findSupplier = c => zaken.find(z => z.code === c);
  const niets = () => {};
  const basis = { db: o.db, save: o.save, crypto, findSupplier, notify: niets, notifySupplier: niets, sseToCustomer: niets,
    sseToSupplier: niets, sseToOffice: niets };
  const av = require('../server/kern/autoverkoop').maakAutoverkoop({ ...basis, media: null });
  const gh = require('../server/kern/groothandel').maakGroothandel({ ...basis, anthropic: null, bijGeleverd: niets });
  const mb = require('../server/kern/modebezorg').maakModebezorg({ ...basis, dataDir, accounts: {}, haversine: () => 0, etaMinutes: () => 1,
    bewerkCollectie: require('../server/db/collectie-bewerken')({ store: 'json', db: o.db, save: o.save }) });
  const wv = require('../server/kern/werkvenster').maakWerkvenster({ db: o.db, save: o.save, klokVan: () => ({}), zorgVan: () => null, haversine: () => 0 });
  const ag = require('../server/kern/agent').maakAgent({ ...basis, accounts: { listStaff: () => [] }, logActivity: niets });
  leestAlleen(o, {
    'verkoopt deze garage': () => assert.equal(av.avMagVerkopen(auto), false),
    'de showroom van alle garages': () => assert.deepEqual(av.avShowroom({}), []),
    'de deals van een garage': () => assert.equal(av.avDealerInbox('AUTO').aan, false),
    'de functies van een groothandel': () => assert.ok(gh.ghFunctieLijst(groot).length > 0),
    'de markt van een koper': () => gh.ghMarkt(winkel, {}),
    'bezorgt deze winkel': () => assert.equal(mb.mbMagLeveren(winkel), false),
    'het bezorgoverzicht': () => assert.equal(mb.mbWinkelOverzicht('WINKEL').instellingen.straalKm, 15),
    'mag deze medewerker nu werken': () => assert.equal(wv.magWerken(winkel, { staffId: 3 }).ok, true),
    'het werkvenster bekijken': () => assert.equal(wv.werkvensterVan(winkel).aan, false),
    'de inkoopagent bekijken': () => assert.deepEqual(ag.agentPubliek(winkel).partners, [])
  });
  schrijft(o, 'autoverkoop aanzetten', () => av.avZetAan(auto, true));
  assert.equal(av.avMagVerkopen(auto), true);
  schrijft(o, 'een functie uitzetten', () => gh.ghZetFunctie(groot, 'b2b', false));
  assert.equal(gh.ghFunctieAan(groot, 'b2b'), false);
  schrijft(o, 'een product zetten', () => gh.ghZetProduct(groot, { naam: 'Meel' }));
  assert.equal(groot.groothandel.producten.length, 1);
  schrijft(o, 'de bezorgdienst aanzetten', () => mb.mbSetup(winkel, { straalKm: 5 }));
  assert.equal(mb.mbWinkelOverzicht('WINKEL').instellingen.straalKm, 5);
  schrijft(o, 'het werkvenster zetten', () => wv.zetWerkvenster(winkel, { aan: true }));
  assert.equal(wv.werkvensterVan(winkel).aan, true);
  schrijft(o, 'een groothandel koppelen', () => ag.agentKoppel(winkel, 'GROOT', true));
  assert.equal(ag.agentPubliek(winkel).partnerCode, 'GROOT');
});

/* Een zaak die vandaag is goedgekeurd heeft nog niets ingericht. Haar eigen beginscherm
   is dan het eerste wat zij opent, en bij deze branches gaf precies dat een 500. */
test('beveiliging: het commandocentrum van een nieuw team bekijken richt niets in', () => {
  const zaak = { code: 'BEV', type: 'beveiliging', name: 'Wacht BV' }, o = vers({ suppliers: [zaak] }), niets = () => {};
  const bev = require('../server/kern/beveiliging').maakBeveiliging({ db: o.db, save: o.save, crypto, findSupplier: () => zaak,
    accounts: { listStaff: () => [], publicStaff: x => x }, notify: niets, notifySupplier: niets, sseToSupplier: niets, sseToOffice: niets,
    logActivity: niets, haversine: () => 0, afwezigOp: () => null });
  leestAlleen(o, {
    'het commandocentrum': () => assert.equal(bev.bevCommand(zaak).posten, 0),
    'het rooster': () => assert.equal(bev.bevRooster(zaak, null, 7).dagen.length, 7),
    'het budget': () => assert.equal(bev.bevBudget(zaak).budgetUren, 480),
    'de functies': () => assert.ok(bev.bevFunctieLijst(zaak).every(f => f.aan)),
    'staat het rooster aan': () => assert.equal(bev.bevFunctieAan(zaak, 'rooster'), true),
    'de posten': () => assert.deepEqual(bev.bevPosten(zaak), [])
  });
  schrijft(o, 'een functie uitzetten', () => bev.bevZetFunctie(zaak, 'autoplan', false));
  assert.equal(bev.bevFunctieAan(zaak, 'autoplan'), false);
  schrijft(o, 'een post zetten', () => bev.bevZetPost(zaak, { naam: 'Poort' }));
  schrijft(o, 'het budget zetten', () => bev.bevZetBudget(zaak, { periodeUren: 100, tariefUur: 50 }));
  leestAlleen(o, { 'het commandocentrum daarna': () => {
    const c = bev.bevCommand(zaak);
    assert.deepEqual([c.posten, c.postenLijst[0].naam, c.budget.budgetBedrag], [1, 'Poort', 5000]);
  } });
});

test('boerderij: het erf bekijken en de adviseur iets vragen legt geen erf aan', async () => {
  const zaak = { code: 'HOEVE', type: 'boerderij', name: 'De Hoeve' }, o = vers({ suppliers: [zaak] });
  const boer = require('../server/kern/boerderij').maakBoerderij({ db: o.db, save: o.save, crypto, findSupplier: () => zaak, anthropic: null, schoon });
  const vragen = [];
  leestAlleen(o, {
    'het erf': () => { const e = boer.overzicht(zaak); assert.deepEqual([e.opgezet, e.percelen], [false, []]); },
    'de dagbriefing': () => assert.ok(boer.briefing(zaak).seizoenLabel),
    'een vraag aan de adviseur': () => vragen.push(boer.advies(zaak, 'Hoe staat het erbij?', false)),
    'zaaien op een perceel dat er niet is': () => vragen.push(boer.advies(zaak, 'zaai tomaat op kas 1', false)),
    'een onbekend product': () => assert.equal(boer.productVan(zaak, 'pr1'), null)
  });
  const [algemeen, zaaien] = await Promise.all(vragen);
  assert.match(algemeen.antwoord, /Ik denk met je mee/); assert.match(zaaien.antwoord, /geen perceel/);
  schrijft(o, 'een perceel aanleggen', () => boer.zetPerceel(zaak, { naam: 'kas 1', ha: 1 }));
  let gezaaid;
  schrijft(o, 'zaaien via de adviseur', () => { gezaaid = boer.advies(zaak, 'zaai tomaat op kas 1', false); });
  assert.equal((await gezaaid).gedaan, true);
  assert.equal(boer.overzicht(zaak).percelen[0].gewas, 'tomaat', 'het zaaien staat op het echte perceel');
  schrijft(o, 'een product zetten', () => boer.zetProduct(zaak, { naam: 'Tomaat', prijs: 2, voorraad: 5 }));
  schrijft(o, 'het product uitlichten', () => boer.markeerInSalon(zaak, zaak.boerderij.producten[0].id));
  assert.equal(zaak.boerderij.producten[0].inSalon, true);
});

test('journalistiek: de lege redactie bekijken opent geen redactie', () => {
  const o = vers(), krant = require('../server/kern/journalistiek')({ db: o.db, save: o.save, crypto, schoon,
    findSupplier: () => ({ name: 'De Bode' }), claude: null });
  leestAlleen(o, {
    'het bureau': () => { const s = krant.staat('BODE'); assert.deepEqual([s.huisstijl.naam, s.tellers.live, s.rubrieken.length], ['De Bode', 0, 5]); },
    'de artikelen': () => assert.deepEqual(krant.artikelen('BODE', {}), { lijst: [] })
  });
  schrijft(o, 'een rubriek erbij', () => krant.rubriekBewaar('BODE', 'Weer'));
  assert.equal(krant.staat('BODE').rubrieken[0], 'Weer');
  assert.equal(o.db.data.redacties.BODE.huisstijl.naam, 'De Bode');
});

test('babyboekje: een leeg boekje doorbladeren legt het niet aan', async () => {
  const gezin = { code: 'G1' }, o = vers({ foundation: { gezinnen: { G1: gezin } } }), wie = { g: gezin, p: { id: 'p1', naam: 'Papa' }, beheerder: true };
  const maak = anthropic => require('../server/kern/baby')({ save: o.save, crypto, media: {}, anthropic }).baby;
  const baby = maak(null); let moment;
  leestAlleen(o, {
    'het boekje': () => assert.deepEqual(baby.boekVan(wie).entries, []),
    'de tijdlijn': () => assert.deepEqual(baby.tijdlijn(wie).maanden, []),
    'een gezinsmoment zonder model': () => { moment = baby.momentAi(wie); },
    'een momentje dat er niet is': () => assert.deepEqual([baby.favoriet(wie, 'x').status, baby.entryWeg(wie, 'x').status], [404, 404])
  });
  assert.equal((await moment).handmatig, true);
  schrijft(o, 'het kindje een naam geven', () => baby.instellen(wie, { kindNaam: 'Noor' }));
  assert.equal(baby.boekVan(wie).kindNaam, 'Noor');
});

test('groothandel: het eigen beheerscherm van een nieuwe groothandel, langs zijn route', async t => {
  const groot = { code: 'GROOT', name: 'Groothandel', type: 'groothandel' }, o = vers({ suppliers: [groot] }), niets = () => {};
  const groothandel = { ...require('../server/kern/groothandel').maakGroothandel({ db: o.db, save: o.save, crypto, findSupplier: () => groot, notify: niets,
    notifySupplier: niets, sseToCustomer: niets, sseToSupplier: niets, sseToOffice: niets, anthropic: null, bijGeleverd: niets }), GROOTHANDEL_CATEGORIEEN: ['droog'] };
  const express = require('../server/web'), app = express();
  app.use(express.json());
  require('../server/routes/supplier/groothandel')({ app, express, groothandel, managerOnly: () => true,
    supplierAuth: (req, res, next) => { req.supplier = groot; req.actor = { name: 'Baas' }; next(); } });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(ja => server.once('listening', ja));
  const vraag = async (pad, body = {}) => (await fetch('http://127.0.0.1:' + server.address().port + '/api/supplier/groothandel/' + pad,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();

  const voor = JSON.stringify(o.db.data), eerste = await vraag('overzicht');
  assert.deepEqual([eerste.producten, eerste.inkomend.open, eerste.functies.length > 0], [[], [], true]);
  assert.deepEqual(geweigerd(voor, JSON.stringify(o.db.data)), [], 'het beheerscherm openen verandert de opslag niet');
  assert.equal(o.saves(), 0);
  assert.equal((await vraag('product', { naam: 'Meel' })).producten.length, 1);
  assert.equal(groot.groothandel.producten[0].naam, 'Meel');
  assert.equal((await vraag('overzicht')).producten[0].naam, 'Meel');
});

test('ondernemersregie: de stand bekijken of herhalen legt hem niet vast', () => {
  const o = vers(), r = require('../server/kern/onderneming/regie')({ db: o.db, save: o.save });
  let nu;
  leestAlleen(o, {
    'de stand': () => { nu = r.provisioningStand(); },
    'het beeld': () => r.regieBeeld(),
    'wat er van een bedrag afgaat': () => r.bijdrageOver({ centen: 1000, viaRtg: true, betaald: true }),
    'dezelfde stand nog eens': () => assert.equal(r.provisioningZet(nu, 'Toets').ongewijzigd, true)
  });
  const andere = r.regieBeeld().provisioning.standen.map(s => s.id || s).find(s => s !== nu);
  schrijft(o, 'een andere stand', () => assert.equal(r.provisioningZet(andere, 'Toets').ok, true));
  assert.equal(r.provisioningStand(), andere);
});

/* ------------------------------------------------- het gezin */
test('gezin: op de verjaardag telt de nieuwe leeftijdsgroep meteen, en kijken legt hem niet vast', () => {
  const vandaag = require('../server/kern/tijdzone').datumIn();
  const jaarGeleden = n => (Number(vandaag.slice(0, 4)) - n) + vandaag.slice(4).replace('-02-29', '-02-28');
  // wat er is bewaard loopt een verjaardag achter: gisteren was dit kind nog elf
  const kind = { id: 'k1', naam: 'Kind', rol: 'gezinslid', geboren: jaarGeleden(12), groep: 'kind', codenaam: 'Blauwe Uil 01' };
  const jong = { id: 'j1', naam: 'Jong', rol: 'gezinslid', geboren: jaarGeleden(16), groep: 'tiener', codenaam: 'Rode Vos 02' };
  const oud = { id: 'o1', naam: 'Oud', rol: 'gezinslid', groep: 'tiener', codenaam: 'Witte Das 03' };
  const gezin = { code: 'HUIS01', naam: 'Proef', profielen: { k1: kind, j1: jong, o1: oud } };
  const o = vers({ foundation: { gezinnen: { HUIS01: gezin }, klassen: {} } });
  const { eigenVeld } = require('../server/kern/util');
  const ctx = { db: o.db, save: o.save, eigenVeld, crypto, router: { post() {}, get() {} }, F: () => o.db.data.foundation,
    nu: () => new Date().toISOString(), rid: () => 'x1', schoon, LETTERS: 'ABCDEFGH' };
  const hulp = require('../server/foundation/gezinshulp')(ctx);
  // de sessiehulp van de routes, met het token al herkend: dat stuk is van gezinstoken.js
  const { verifieerProfiel } = require('../server/foundation/sollicitaties')({ ...ctx, ...hulp, familieVan() {},
    profielVan: (g, token) => eigenVeld(g.profielen, token) });
  const { leerlingPassen } = require('../server/foundation/leeftijdsgroepen')({ ...hulp, F: ctx.F });
  leestAlleen(o, {
    'het profiel tonen': () => assert.deepEqual([kind, jong, oud].map(p => hulp.pubProfiel(p)).map(p => [p.groep, p.magSolliciteren]),
      [['tiener', false], ['jong', true], ['tiener', false]]),
    'vragen of iemand beschermd is': () => assert.deepEqual([kind, jong, oud].map(hulp.isBeschermd), [true, false, true]),
    'de gids van codenamen': () => assert.deepEqual(hulp.socialProfielen().map(p => p.beschermd), [true, false, true]),
    'een sessie openen': () => assert.deepEqual(['k1', 'j1', 'o1'].map(t => verifieerProfiel('HUIS01', t)).map(x => [x.groep, x.beschermd]),
      [['tiener', true], ['jong', false], ['tiener', true]]),
    'de leerlingpassen': () => assert.equal(leerlingPassen({ g: gezin, p: kind }).groep, 'tiener')
  });
  schrijft(o, 'het profiel bewaren', () => { hulp.actualiseerGroep(kind); o.save(); });
  assert.equal(kind.groep, 'tiener', 'wie bewaart, legt de groep van vandaag vast');
  hulp.actualiseerGroep(oud);
  assert.equal(oud.groep, 'tiener', 'zonder geboortedatum blijft de gekozen groep staan');
});

test('gezin: een ochtendstap die er al staat verandert niets, ook niet als eerste daad van de dag', () => {
  const vol = Array.from({ length: 20 }, (_, i) => ({ id: 's' + i, tekst: 'Stap ' + i }));
  const g = { profielen: { p1: { id: 'p1', naam: 'Kind', rol: 'kind' }, p2: { id: 'p2', naam: 'Ouder', rol: 'ouder' } },
    ochtend: { p1: { stappen: [{ id: 'a', tekst: 'Aankleden' }], dag: '2026-01-01', done: ['a'], rond: ['2026-01-01'] },
      p2: { stappen: vol, dag: '2026-01-01', done: ['s1'], rond: [] } } };
  const o = vers({ gezin: g }), routes = {};
  require('../server/foundation/gasten/ochtend')({ router: { post: (pad, doe) => { routes[pad] = doe; }, get() {} },
    nu: () => new Date().toISOString(), save: o.save, rid: () => 'x1', schoon, familieVan: req => ({ g, p: g.profielen[req.body.wie] }) });
  const roep = (wie, tekst) => {
    let uit; const res = { status: () => res, json: x => { uit = x; } };
    routes['/gezin/ochtend/stap']({ body: { wie, tekst } }, res);
    return uit;
  };
  leestAlleen(o, {
    'dezelfde stap nog eens': () => assert.deepEqual(roep('p1', 'aankleden'), { ok: true }),
    'een stap te veel': () => assert.match(roep('p2', 'Nog een').error, /Twintig stappen/)
  });
  schrijft(o, 'een nieuwe stap', () => assert.deepEqual(roep('p1', 'Tas inpakken'), { ok: true }));
  assert.deepEqual([g.ochtend.p1.stappen.map(x => x.tekst), g.ochtend.p1.done], [['Aankleden', 'Tas inpakken'], []],
    'en die begint de dag met een schoon lijstje');
});

/* ------------------------------------------------- de school */
test('school: het personeelsoverzicht, de uren en het team van een klas bekijken legt niets vast', () => {
  const mens = (id, naam) => ({ id, naam, rol: 'leraar', status: 'actief' });
  const o = vers({ school: { S1: { code: 'S1', personeel: { p1: mens('p1', 'Juf'), p2: mens('p2', 'Meester') } } },
    klassen: { K1: { code: 'K1', schoolCode: 'S1', naam: 'Groep 4', leraarId: 'p1', leraar: 'Juf' } } });
  const sch = o.db.data.school.S1, klas = o.db.data.klassen.K1, routes = {};
  const sctx = { router: { post: (pad, doe) => { routes[pad] = doe; } }, save: o.save, rid: () => 'x1', nu: () => '2026-12-28T10:00:00.000Z',
    schoon, eigenVeld: require('../server/kern/util').eigenVeld, K: () => o.db.data.klassen, S: () => o.db.data.school, klasVan: () => klas,
    poort: () => ({ sch, p: { naam: 'Directie' } }), log: () => o.save(), personeelVan: () => ({ sch, p: sch.personeel.p1 }) };
  Object.assign(sctx, require('../server/school/hr')(sctx));
  require('../server/school/hr-verlof')(sctx);
  require('../server/school/verbonden')(sctx);
  const roep = (pad, body = {}) => {
    let uit; const res = { status: () => res, json: x => { uit = x; } };
    routes['/school/' + pad]({ body }, res);
    return uit;
  };
  leestAlleen(o, {
    'het overzicht van HR': () => assert.deepEqual(roep('hr/overzicht').zonderContract, ['Juf', 'Meester']),
    'mijn uren van deze maand': () => assert.equal(roep('hr/uren').totaal, 0),
    'wie er kan invallen': () => assert.deepEqual(roep('hr/vervanging', { klasCode: 'K1' }).beschikbaar, [{ id: 'p2', naam: 'Meester' }]),
    'het team van een klas': () => assert.deepEqual(roep('klas/team').leraren, [{ id: 'p1', naam: 'Juf' }]),
    'een leraar koppelen die er al staat': () => assert.equal(roep('klas/leraar-koppel', { personeelId: 'p1' }).leraren.length, 1),
    'de laatste leraar van de klas halen': () => assert.ok(roep('klas/leraar-weg', { personeelId: 'p1' }).error)
  });
  schrijft(o, 'uren invullen', () => assert.equal(roep('hr/uren', { uren: 3 }).totaal, 3));
  assert.equal(sch.hr.p1.uren.length, 1);
  schrijft(o, 'een tweede leraar', () => assert.equal(roep('klas/leraar-koppel', { personeelId: 'p2' }).leraren.length, 2));
  schrijft(o, 'de eerste eraf', () => roep('klas/leraar-weg', { personeelId: 'p1' }));
  assert.deepEqual([klas.leraren, klas.leraarId, klas.leraar], [[{ id: 'p2', naam: 'Meester' }], 'p2', 'Meester']);
});

test('school: een vakgroep openen legt geen draadje aan, een invaller krijgt een einddatum en een verlopen pakket verdwijnt', () => {
  const later = dagen => new Date(Date.now() + dagen * 86400000).toISOString();
  const pak = (code, tot) => ({ code, naarSchool: 'S2', van: 'Proef', door: 'Balie', at: later(-20), tot, doel: 'inschrijving', velden: { naam: 'Sem' }, weggelaten: [] });
  const o = vers({ scholen: { S1: { code: 'S1', naam: 'Proef', personeel: { p2: { id: 'p2', naam: 'Meester', rol: 'leraar', status: 'actief' } },
    leerlingen: { l1: { id: 'l1', naam: 'Iris' } }, overdrachten: { 'OD-OUD': pak('OD-OUD', later(-6)), 'OD-VERS': pak('OD-VERS', later(6)) } },
  S2: { code: 'S2', naam: 'Ander' } }, klassen: { K1: { code: 'K1', schoolCode: 'S1', naam: 'Groep 4', leraarId: 'p1' } } });
  const S = () => o.db.data.scholen, routes = {}; let code = 0, wie = 'S1';
  const sctx = { router: { post: (pad, doe) => { routes[pad] = doe; } }, save: o.save, rid: () => 'x' + (++code), nu: () => new Date().toISOString(),
    schoon, eigenVeld: require('../server/kern/util').eigenVeld, K: () => o.db.data.klassen, S, leerlingLijst: sch => sch.leerlingen,
    poort: () => ({ sch: S()[wie], p: { naam: 'Directie' }, directie: true }), log() {}, dossierKijk: () => ({}), dossierVan: () => ({}) };
  for (const deel of ['omroep', 'hr-verlof', 'overdracht']) require('../server/school/' + deel)(sctx);
  const roep = (pad, body = {}) => {
    let uit; const res = { status: () => res, json: x => { uit = x; } };
    routes['/school/' + pad]({ body }, res);
    return uit;
  };
  const opEenPlank = () => Object.keys(S().S1.overdrachten);

  leestAlleen(o, {
    'een vakgroep openen': () => assert.deepEqual([roep('vakgroep', { vak: 'algemeen' })].map(r => [r.berichten, r.vakken]), [[[], ['algemeen']]]),
    'wie er kan invallen': () => assert.equal(roep('hr/vervanging', { klasCode: 'K1' }).beschikbaar.length, 1)
  });
  schrijft(o, 'het eerste bericht', () => assert.equal(roep('vakgroep', { vak: 'algemeen', tekst: 'Wie heeft er tijd?' }).berichten.length, 1));
  assert.deepEqual(roep('vakgroep', { vak: 'rekenen' }).vakken, ['algemeen', 'rekenen'], 'een bestaand draadje blijft in de lijst staan');

  const dagen = body => (Date.parse(roep('hr/vervanging', { klasCode: 'K1', personeelId: 'p2', ...body }).waarnemer.tot) - Date.now()) / 86400000;
  assert.deepEqual([dagen({}), dagen({ dagen: 3 }), dagen({ dagen: 900 })].map(Math.round), [14, 3, 90],
    'invallen is tijdelijk: twee weken als HR niets zegt, nooit langer dan negentig dagen');

  // het verlopen pakket gaat weg in een verzoek dat slaagt; een weigering draait op PostgreSQL alles terug
  schrijft(o, 'de lijst van de verzender', () => assert.deepEqual(roep('overdracht/klaarstaand').pakketten.map(p => p.code), ['OD-VERS']));
  assert.deepEqual(opEenPlank(), ['OD-VERS']);
  leestAlleen(o, { 'de lijst zonder verlopen pakket': () => assert.equal(roep('overdracht/klaarstaand').pakketten.length, 1) });
  S().S1.overdrachten['OD-OUD'] = pak('OD-OUD', later(-1));
  const nieuw = roep('overdracht/klaarzetten', { leerlingId: 'l1', naarSchool: 'S2', door: 'Balie' }).code;
  assert.deepEqual(opEenPlank(), ['OD-VERS', nieuw], 'een nieuw pakket klaarzetten ruimt het verlopen op');
  S().S1.overdrachten['OD-OUD'] = pak('OD-OUD', later(-1)); wie = 'S2';
  assert.equal(roep('overdracht/ophalen', { code: 'OD-VERS', vanSchool: 'S1' }).velden.naam, 'Sem');
  assert.deepEqual(opEenPlank(), [nieuw], 'een ander pakket ophalen ook');
});
