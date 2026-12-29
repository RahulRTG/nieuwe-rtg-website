/* De Support-afdeling van een zaak (server/kern/marketing/support.js,
   MARKETING.md par. 6.4) en haar stuk van de smalle ingang
   (server/opzet/kanalentoegang-afdelingen.js): een antwoordconcept per
   gastchat waarin de gast het laatste woord heeft, een spoedvlag uit een vaste
   woordenlijst, en pas na goedkeuring een bericht in precies die chat.
   Sinds 20 december 2026 ook het postvak van de zaak en de open tickets van
   haar Werk OS-werkruimte (server/bedrijf/service.js `zaakTickets`).
   Draai: node --test test/marketing-support.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const support = require('../server/kern/marketing/support');
const ingang = require('../server/opzet/kanalentoegang-afdelingen');
const service = require('../server/bedrijf/service');
const { eigenVeld } = require('../server/kern/util');
const K = require('./lib/werkruimteketen');

const L = (key, vraag) => ({ key, codenaam: 'Stille Reiger', afdeling: 'Receptie', vraag });

/* `leestMee`: de werkruimtes die nu voor de zaak meelezen (server/kern/marketing/balie-bron.js). */
function wereld({ lijnen = [], vorm = 'u', post = [], tickets = [], leestMee = ['W1A2B3'] } = {}) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const gestuurd = [];
  const uit = (k) => (code, v) => { gestuurd.push([k, code, v.gastlijn.key, v.concept]); return { ok: true, uitkomst: 'verstuurd' }; };
  const uitgangen = { gastchat: uit('gastchat'), postvak: uit('postvak'), tickets: uit('tickets'), website: () => ({ ok: true, uitkomst: 'op het concept van de site' }) };
  const van = (rij) => (code) => (code === 'ZAAK' ? rij : []);
  const m = maak({ db, save: () => {}, uitgangen, meelezers: () => leestMee, support: { gastchat: van(lijnen), postvak: van(post), tickets: van(tickets) } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: vorm }, publiek: 'Gasten.', uitgangen: ['website'] }, 'mgr');
  return { m, db, gestuurd, leestMee, balie: () => m.balie.lijst('ZAAK').voorstellen };
}

test('1. per open gastchat een antwoordconcept, de vraag ernaast, en niets verstuurd', () => {
  const w = wereld({ lijnen: [L('gast:ZAAK|lid1|Receptie', 'Kan ik later inchecken?')] });
  const r = w.m.support.antwoordVoorstellen('ZAAK');
  assert.equal(r.gemaakt, 1);
  assert.equal(r.spoed, 0);
  assert.match(r.voorbehoud, /vaste Nederlandse woordenlijst/);
  const v = w.balie()[0];
  assert.equal(v.soort, 'antwoord');
  assert.equal(v.uitgang, 'gastchat');
  assert.equal(v.bron.agent, 'ticket-answering');
  assert.equal(v.concept, 'Dank voor uw bericht. We kijken ernaar en komen er zo snel mogelijk bij u op terug.');
  assert.deepEqual(v.gastlijn, { key: 'gast:ZAAK|lid1|Receptie', gast: 'Stille Reiger', afdeling: 'Receptie', vraag: 'Kan ik later inchecken?', spoed: [] });
  assert.deepEqual(w.gestuurd, []);
  assert.deepEqual(w.m.support.antwoordVoorstellen('ZAAK'), { ...r, gemaakt: 0, overgeslagen: 1,
    waarom: '1 overgeslagen omdat er al een antwoord op de balie wacht.',
    perKanaal: { gastchat: 0, postvak: 0, tickets: 0, teampost: 0 } }, 'niet twee keer voor dezelfde chat');
});

test('2. spoedwoorden worden gevlagd met naam; een woord binnen een woord niet', () => {
  const w = wereld({ vorm: 'je', lijnen: [L('a', 'Mijn dochter is allergisch voor noten, ik wil annuleren'), L('b', 'Ziekenhuis in de buurt?')] });
  const r = w.m.support.antwoordVoorstellen('ZAAK');
  assert.equal(r.spoed, 1);
  const [b, a] = w.balie();
  assert.deepEqual(a.gastlijn.spoed, ['allergisch', 'annuleren']);
  assert.deepEqual(b.gastlijn.spoed, [], '"ziekenhuis" is niet "ziek"');
  assert.match(a.concept, /^Dank voor je bericht\. .* bij je op terug\.$/);
  assert.deepEqual(support({}).spoedIn('Geld terug graag'), ['geld terug']);
});

test('2a. spoed: samenstellingen, meervouden en vervoegingen, met het woord zoals de gast het schreef', () => {
  const { spoedIn } = support({});
  for (const [zin, verwacht] of [
    ['Mijn zoon heeft een notenallergie', ['notenallergie']], ['Allergieën: gluten en ei', ['allergieën']],
    ['Ik heb klachten over het geluid', ['klachten']], ['Een geluidsklacht', ['geluidsklacht']],
    ['De tafel is geannuleerd', ['geannuleerd']], ['Annuleer maar', ['annuleer']], ['Kan dit worden terugbetaald?', ['terugbetaald']],
    ['Ik voel me ziek', ['ziek']], ['Mijn jas is kwijtgeraakt', ['kwijtgeraakt']], ['SPOED!', ['spoed']],
    /* Wat er op lijkt maar geen spoed is. */
    ['Is er livemuziek?', []], ['Een spoedig antwoord graag', []], ['Een ziekenhuis dichtbij?', []], ['Wij bewonderen het uitzicht', []],
    ['Waar staan de annuleringsvoorwaarden?', []], ['', []]
  ]) assert.deepEqual(spoedIn(zin), verwacht, zin);
  assert.deepEqual(spoedIn('Allergisch, echt ALLERGISCH'), ['allergisch'], 'een woord een keer');
});

test('3. de woorden van de gast worden niet getoetst; het antwoord wel; goedkeuren stuurt het antwoord', () => {
  const w = wereld({ lijnen: [L('gast:ZAAK|lid1|Receptie', 'Is dit de laatste kans?')] });
  w.m.support.antwoordVoorstellen('ZAAK');
  const v = w.balie()[0];
  assert.deepEqual(v.treffers, [], 'de vraag staat buiten het concept');
  w.m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', concept: 'Ja, laatste kans!' }, 'mgr');
  assert.equal(w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', versie: 2 }, 'mgr').status, 422);
  w.m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', versie: 2, concept: 'Later inchecken kan tot 22.00 uur.' }, 'mgr');
  assert.equal(w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', versie: 3 }, 'mgr').voorstel.uitgevoerd, true);
  assert.deepEqual(w.gestuurd, [['gastchat', 'ZAAK', 'gast:ZAAK|lid1|Receptie', 'Later inchecken kan tot 22.00 uur.']]);
});

test('4. een antwoord op een gastchat komt niet uit een verzoek', () => {
  const { m } = wereld();
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'antwoord', uitgang: 'gastchat', concept: 'Hoi' }, 'mgr').status, 400);
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'gastchat', concept: 'Hoi' }, 'mgr', { gastlijn: 'x' }).status, 400);
  for (const uitgang of ['postvak', 'tickets']) {
    assert.equal(m.balie.voorstel('ZAAK', { soort: 'antwoord', uitgang, concept: 'Hoi' }, 'mgr').status, 400, uitgang);
  }
});

function chats(berichten, anders = {}) {
  const gestuurd = [], meldingen = [];
  const cg = {
    voorZaak: () => [{ key: 'gast:ZAAK|lid1|Receptie', codename: 'Stille Reiger', dept: 'Receptie', lastFrom: 'guest' },
      { key: 'gast:ZAAK|lid2|Bar', codename: 'Rode Vos', dept: 'Bar', lastFrom: 'partner' }],
    berichten: (code, lid, dept, n) => (code === 'ZAAK' && lid === 'lid1' && dept === 'Receptie' ? berichten.slice(-n) : []),
    stuurZaak: (...a) => { gestuurd.push(a); return { id: 'n1', text: a[3] }; },
    ...anders
  };
  return { k: ingang({ commGast: () => cg, notify: () => (lid, m) => meldingen.push([lid, m.title]) }), gestuurd, meldingen };
}

test('5. de ingang leest alleen chats waarin de gast het laatste woord heeft, zonder de lidsleutel in de vraag', () => {
  const { k } = chats([{ id: 'm1', from: 'guest', text: 'Hallo' }, { id: 'm2', from: 'partner', text: 'Dag' }, { id: 'm3', from: 'guest', text: 'Kan ik later inchecken?' }]);
  assert.deepEqual(k.gastchats('ZAAK'), [{ key: 'gast:ZAAK|lid1|Receptie', codenaam: 'Stille Reiger', afdeling: 'Receptie', vraag: 'Hallo\nKan ik later inchecken?', laatste: 'm3' }],
    'en welk bericht van de gast het laatste was');
  assert.deepEqual(ingang({ commGast: () => null }).gastchats('ZAAK'), []);
});

test('6. de ingang stuurt alleen in een chat van deze zaak waarin nog niet is geantwoord', () => {
  const open = chats([{ from: 'guest', text: 'Hallo' }]);
  assert.deepEqual(open.k.gastAntwoord('ZAAK', 'gast:ZAAK|lid1|Receptie', 'Welkom', 'Marta'), { ok: true });
  assert.deepEqual(open.gestuurd, [['ZAAK', 'lid1', 'Receptie', 'Welkom', 'Marta']]);
  assert.deepEqual(open.meldingen, [['lid1', 'Antwoord · Receptie']]);
  assert.match(open.k.gastAntwoord('ANDERE', 'gast:ZAAK|lid1|Receptie', 'x').error, /hoort niet/);
  assert.match(open.k.gastAntwoord('ZAAK', 'gast:ZAAK|lid9|Receptie', 'x').error, /hoort niet/);
  const al = chats([{ from: 'guest', text: 'Hallo' }, { from: 'partner', text: 'Dag' }]);
  assert.match(al.k.gastAntwoord('ZAAK', 'gast:ZAAK|lid1|Receptie', 'x').error, /intussen al geantwoord/);
  assert.deepEqual(al.gestuurd, []);
});

test('6a. geeft de chat het bericht niet terug zoals het is goedgekeurd, dan heet het niet verstuurd en krijgt de gast geen melding', () => {
  for (const terug of [undefined, null, {}, { id: 'n1', text: 'Iets anders' }]) {
    const c = chats([{ from: 'guest', text: 'Hallo' }], { stuurZaak: () => terug });
    assert.match(c.k.gastAntwoord('ZAAK', 'gast:ZAAK|lid1|Receptie', 'Welkom', 'Marta').error, /niet bevestigd/);
    assert.deepEqual(c.meldingen, []);
  }
});

test('6b. heeft de zaak of de gast geen toegang meer tot het gesprek, dan verbergt de balie naam, vraag en antwoord', () => {
  const { k } = chats([{ from: 'guest', text: 'Hallo' }]);
  assert.deepEqual([k.gastOpen('ZAAK', 'gast:ZAAK|lid1|Receptie'), k.gastOpen('ANDERE', 'gast:ZAAK|lid1|Receptie'), k.gastOpen('ZAAK', 'gast:ZAAK|lid9|Receptie'), k.gastOpen('ZAAK', null)],
    [true, false, false, false]);
  let open = true;
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const m = maak({ db, save: () => {}, uitgangen: { gastchat: () => ({ ok: true }) },
    support: { gastchat: () => [L('gast:ZAAK|lid1|Receptie', 'Ik ben allergisch voor noten')], gastOpen: () => open } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'Gasten.', uitgangen: ['website'] }, 'mgr');
  assert.equal(m.support.antwoordVoorstellen('ZAAK').gemaakt, 1);
  const beeld = () => JSON.stringify(m.balie.lijst('ZAAK').voorstellen);
  assert.match(beeld(), /Stille Reiger.*noten|noten.*Stille Reiger/);
  open = false;
  assert.doesNotMatch(beeld(), /Stille Reiger|noten/);
  assert.match(beeld(), /niet meer voor uw zaak open/);
});

test('7. drie kanalen: elk voorstel gaat terug langs zijn kanaal, een ticket met hoge prioriteit krijgt spoed', () => {
  const w = wereld({ lijnen: [L('gast:ZAAK|lid1|Receptie', 'Hallo')],
    post: [{ key: 'post:m1', codenaam: 'stille.reiger@rtg.rtg', afdeling: 'Vraag over mijn factuur', vraag: 'Klopt dit bedrag?' }],
    tickets: [{ key: 'ticket:t1', werkruimte: 'W1A2B3', codenaam: 'Rode Vos', afdeling: 'Lift stuk', vraag: 'De lift doet het niet', prioriteit: 'hoog' },
      { key: 'ticket:t2', werkruimte: 'W1A2B3', codenaam: 'een melder', afdeling: 'Wifi', vraag: 'Traag', prioriteit: 'normaal' }] });
  const r = w.m.support.antwoordVoorstellen('ZAAK');
  assert.deepEqual(r.perKanaal, { gastchat: 1, postvak: 1, tickets: 2, teampost: 0 });
  assert.equal(r.spoed, 1);
  const per = Object.fromEntries(w.balie().map((v) => [v.gastlijn.key, v]));
  assert.equal(per['post:m1'].uitgang, 'postvak');
  assert.equal(per['ticket:t1'].uitgang, 'tickets');
  assert.deepEqual(per['ticket:t1'].gastlijn.spoed, ['prioriteit hoog']);
  assert.deepEqual(per['ticket:t2'].gastlijn.spoed, []);
  assert.equal(w.m.support.antwoordVoorstellen('ZAAK').gemaakt, 0, 'niet twee keer');
  w.m.balie.beslis('ZAAK', { id: per['ticket:t1'].id, actie: 'goedkeuren' }, 'mgr');
  assert.deepEqual(w.gestuurd, [['tickets', 'ZAAK', 'ticket:t1', per['ticket:t1'].concept]]);
  assert.deepEqual(support({ dossier: { huidig: () => null }, balie: w.m.balie }).KANALEN, ['gastchat', 'postvak', 'tickets', 'teampost']);
});

const ZAAK = 'zaak@partner.rtg';
function postvak(berichten) {
  const gestuurd = [];
  const bus = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const lezer = require('../server/kern/rtmail-postvak')({ normAdres: (a) => String(a || '').toLowerCase(), store: () => ({ berichten }), zelfdeBus: bus, pub: (m) => ({ ...m }), save: () => {} });
  const rt = { wachtend: lezer.wachtend, postvak: lezer.postvak, stuur: (m) => { gestuurd.push(m); return { id: 'nieuw' }; } };
  return { k: ingang({ rtmail: () => rt }), gestuurd };
}
const nu = Date.parse('2026-12-20T12:00:00Z');
const TAFEL = 'Kan ik morgen om 19.00 uur komen eten?', NOTEN = 'Mijn zoon heeft een zware notenallergie. Kan hij het hele menu eten?', JA = 'Ja, dat is prima. Tot dan.';
const B = (id, van, naar, extra) => ({ id, van, naar, onderwerp: 'Vraag', tekst: 'Tekst ' + id, soort: 'bericht', bron: 'extern',
  at: '2026-12-19T10:00:00Z', draad: id, links: { gevaarlijk: false }, veiligheid: {}, ...extra });

test('8. het postvak: alleen draden waarin de afzender het laatste woord heeft, geen systeem-, automatische of gevaarlijke post', () => {
  const { k } = postvak([
    B('a', 'klant@rtg.rtg', ZAAK),
    B('b', 'klant2@rtg.rtg', ZAAK), B('b2', ZAAK, 'klant2@rtg.rtg', { draad: 'b', at: '2026-12-19T11:00:00Z' }),
    B('c', 'rtg@rtg.rtg', ZAAK, { bron: 'systeem' }),
    B('d', 'x@rtg.rtg', ZAAK, { soort: 'afwezig' }),
    B('e', 'x@rtg.rtg', ZAAK, { links: { gevaarlijk: true } }),
    B('f', 'x@rtg.rtg', ZAAK, { veiligheid: { inhoudGeblokkeerd: true } }),
    B('g', 'x@rtg.rtg', ZAAK, { at: '2026-10-01T10:00:00Z' }),
    B('h', 'x@rtg.rtg', 'ander@partner.rtg')
  ]);
  assert.deepEqual(k.postdraden('ZAAK', nu), [{ key: 'post:a', codenaam: 'klant@rtg.rtg', afdeling: 'Vraag', vraag: 'Tekst a', laatste: 'a', eerder: ['post:a'] }]);
  assert.deepEqual(ingang({ rtmail: () => null }).postdraden('ZAAK', nu), []);
});

test('9. het postvak: een goedgekeurd antwoord gaat in de draad, vanaf het zaakadres, met de naam eronder', () => {
  const open = postvak([B('a', 'klant@rtg.rtg', ZAAK, { at: new Date(Date.now() - 3600000).toISOString() })]);
  assert.deepEqual(open.k.postAntwoord('ZAAK', 'post:a', 'Het bedrag klopt.', 'Marta'), { ok: true });
  assert.equal(open.gestuurd.length, 1);
  const m = open.gestuurd[0];
  assert.deepEqual([m.van, m.naar, m.antwoordOp, m.onderwerp, m.bron], [ZAAK, 'klant@rtg.rtg', 'a', 'Re: Vraag', 'zaak']);
  assert.equal(m.tekst, 'Het bedrag klopt.\n\n-- Marta, namens de zaak');
  const al = postvak([B('a', 'klant@rtg.rtg', ZAAK, { at: new Date(Date.now() - 7200000).toISOString() }),
    B('a2', ZAAK, 'klant@rtg.rtg', { draad: 'a', at: new Date(Date.now() - 3600000).toISOString() })]);
  assert.match(al.k.postAntwoord('ZAAK', 'post:a', 'x').error, /wacht niet/);
  assert.deepEqual(al.gestuurd, []);
});

test('9b. schreef de afzender intussen door in de draad, dan gaat er niets uit, en staat er niet dat de draad klaar is', () => {
  const uur = (n) => new Date(Date.now() - n * 3600000).toISOString();
  /* Langs de uitgang van de balie (routes/supplier/marketing-uitgangen.js), met een kaart over het eerste bericht. */
  const na = (extra) => {
    const w = postvak([B('a2', 'klant@rtg.rtg', ZAAK, { draad: 'a', at: uur(1), ...extra }), B('x', 'ander@rtg.rtg', ZAAK, { at: uur(2) }), B('a', 'klant@rtg.rtg', ZAAK, { at: uur(3) })]);
    const v = { concept: 'Ja, dat is prima.', gastlijn: { key: 'post:a', vraag: 'Tekst a', laatste: 'a' } };
    const { error, nieuweVraag } = require('../server/routes/supplier/marketing-uitgangen')({ zaakKanalen: w.k }).postvak('ZAAK', v, { actor: { name: 'Marta' } });
    assert.deepEqual(w.gestuurd, [], 'er gaat niets uit');
    return [error, (nieuweVraag || {}).vraag];
  };
  assert.deepEqual(na(), ['in deze draad staat een nieuwer bericht; er is niets gestuurd. Lees uw antwoord na', 'Tekst a2'], 'en de kaart krijgt zijn laatste bericht');
  assert.deepEqual(na({ links: { gevaarlijk: true } }), ['deze draad wacht niet (meer) op de zaak; er is niets gestuurd', undefined], 'op gevaarlijke post komt geen voorstel, dus ook geen nieuwe vraag');
});

/* Het gesprek van een mail is zijn draad. Tot 28 december 2026 heette een voorstel naar het BERICHT: een tweede mail gaf een
   tweede kaart, en de eerste, met de tekst van de manager, was dan niet meer goed te keuren. */
function mailgesprek(...teksten) {
  const berichten = [];
  const schrijf = (tekst, extra) => berichten.unshift(B('m' + (berichten.length + 1), 'klant@rtg.rtg', ZAAK,
    { tekst, draad: 'm1', onderwerp: berichten.length ? 'Re: Tafel' : 'Tafel', at: new Date(Date.now() - (50 - berichten.length) * 60000).toISOString(), ...extra }));
  teksten.forEach((t) => schrijf(t));
  const w = postvak(berichten), db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const m = maak({ db, save: () => {}, uitgangen: require('../server/routes/supplier/marketing-uitgangen')({ zaakKanalen: w.k }), support: { postvak: (code) => w.k.postdraden(code) } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'Gasten.', uitgangen: ['website'] }, 'mgr');
  const kaarten = () => m.balie.lijst('ZAAK').voorstellen, v = () => kaarten()[0];
  return { db, m, v, kaarten, schrijf, verstuurd: () => w.gestuurd.map((x) => [x.naar, x.antwoordOp, x.tekst.split('\n')[0]]), knop: () => m.support.antwoordVoorstellen('ZAAK'),
    beslis: (actie, versie, concept) => m.balie.beslis('ZAAK', { id: v().id, actie, versie, concept }, 'mgr') };
}

test('9c. schrijft een afzender door in dezelfde draad, dan komt zijn vraag op de kaart die al wacht, en blijft de tekst van de manager staan', () => {
  for (const knop of [false, true]) {
    const g = mailgesprek(TAFEL);
    g.knop();
    assert.deepEqual([g.knop().waarom, g.kaarten().length], ['1 overgeslagen omdat er al een antwoord op de balie wacht.', 1], 'tegenproef: zonder nieuwe mail verandert er niets');
    g.beslis('aanpassen', 1, JA);
    g.schrijf(NOTEN);
    if (knop) assert.equal(g.knop().waarom, '1 voorstel dat al wachtte kreeg de nieuwe vraag erbij, met spoed; lees de tekst na voordat u goedkeurt.');
    else assert.equal(g.beslis('goedkeuren', 2).voorstel.uitgangReden, 'in deze draad staat een nieuwer bericht; er is niets gestuurd. Lees uw antwoord na');
    assert.deepEqual([g.kaarten().length, g.v().status, g.v().versie, g.v().concept], [1, 'wacht', 3, JA], 'geen tweede kaart');
    assert.deepEqual([g.v().gastlijn.vraag, g.v().gastlijn.spoed, g.v().gastlijn.afdeling], [NOTEN, ['notenallergie'], 'Re: Tafel']);
    assert.equal(g.beslis('goedkeuren', 2).status, 409, 'een dubbele klik draagt nog de oude versie');
    assert.deepEqual(g.verstuurd(), []);
    g.beslis('aanpassen', 3, 'Wij koken voor uw zoon zonder noten.');
    assert.equal(g.beslis('goedkeuren', 4).voorstel.uitgevoerd, true);
    assert.deepEqual(g.verstuurd(), [['klant@rtg.rtg', 'm2', 'Wij koken voor uw zoon zonder noten.']]);
  }
});

test('9d. een kaart van voor 28 december 2026 heet nog naar het bericht: zij hoort bij dezelfde draad, en wat toen is gewist komt niet terug', () => {
  const oud = () => {
    const g = mailgesprek('Is er zaterdag plaats?', TAFEL), [kaart] = (g.knop(), g.db.data.marketingbalie.ZAAK);
    kaart.gastlijn.key = 'post:m2';
    delete kaart.gastlijn.laatste;
    return g;
  };
  let g = oud();
  assert.deepEqual([g.knop().gemaakt, g.kaarten().length], [0, 1], 'er wacht al een kaart over deze draad');
  assert.equal(g.beslis('goedkeuren', 1).voorstel.uitgevoerd, true, 'en zij is gewoon goed te keuren');
  g = oud();
  g.schrijf(NOTEN);
  assert.equal(g.beslis('goedkeuren', 1).voorstel.status, 'wacht');
  assert.deepEqual([g.v().gastlijn.vraag, g.verstuurd()], [NOTEN, []]);
  g = oud();
  g.schrijf(NOTEN);
  assert.deepEqual([g.knop().bijgewerkt, g.kaarten().length, g.v().gastlijn.vraag], [1, 1, NOTEN]);
  assert.equal(g.beslis('goedkeuren', 2).voorstel.uitgevoerd, true);
  g = oud();
  g.db.data.marketingbalie.ZAAK.length = 0;
  g.db.data.marketinggewist = { ZAAK: ['postvak|post:m2'] };
  assert.deepEqual([g.knop().waarom, g.kaarten().length], ['1 overgeslagen omdat het al eerder is afgehandeld.', 0]);
});

test('9e. schrijft er een ander in dezelfde draad, dan noemt de kaart hem en gaat het antwoord naar hem; na het antwoord geeft een nieuwe mail een nieuwe kaart', () => {
  const g = mailgesprek(TAFEL);
  g.knop();
  g.schrijf('Ik neem het over. Kan het ook om 20.00 uur?', { van: 'ander@rtg.rtg' });
  g.knop();
  assert.deepEqual([g.kaarten().length, g.v().gastlijn.gast], [1, 'ander@rtg.rtg']);
  assert.equal(g.beslis('goedkeuren', 2).voorstel.uitgevoerd, true);
  assert.deepEqual(g.verstuurd().map((x) => x[0]), ['ander@rtg.rtg']);
  g.schrijf('En hebben jullie een kinderstoel?');
  assert.deepEqual([g.knop().gemaakt, g.kaarten().length, g.v().gastlijn.vraag], [1, 2, 'En hebben jullie een kinderstoel?']);
});

/* Een hele keten van werkruimte naar zaak (test/lib/werkruimteketen.js). Welke
   schakel er kan breken, en dat er dan niets meer gelezen of geschreven wordt,
   staat in test/zaakketen.test.js. */
function werkos(tickets, extra, keten) {
  const ruimtes = Object.assign({ W1A2B3: K.ruimte('W1A2B3', { tickets }) }, extra || {});
  let bewaard = 0;
  const app = { post: () => {} };
  const s = service({ app, kern: keten || K.kern(), db: { data: { tenants: {} } }, save: () => { bewaard++; }, schoon: (v, n) => String(v == null ? '' : v).slice(0, n), nu: () => '2026-12-20T12:00:00.000Z',
    rid: () => 'r1', werkPoort: () => null, log: () => {}, eigenVeld, W: () => ruimtes, werkruimtesKijk: () => ruimtes, startBron: () => {}, zetWie: () => ({}) });
  return { s, ruimtes, bewaard: () => bewaard };
}
const T = (id, extra) => ({ id, onderwerp: 'Lift', tekst: 'Stuk', melder: 'Rode Vos', prioriteit: 'hoog', status: 'open',
  reacties: [], eersteReactieAt: null, at: '2026-12-20T11:00:00.000Z', ...extra });

test('10. Werk OS: alleen open tickets zonder menselijke reactie; een reactie zet de klok stil en alleen een keer', () => {
  const w = werkos({ t1: T('t1'), t2: T('t2', { status: 'gesloten' }), t3: T('t3', { eersteReactieAt: '2026-12-20T11:30:00.000Z' }) });
  assert.deepEqual(w.s.zaakTickets('ZAAK'), [{ id: 'W1A2B3:t1', werkruimte: 'W1A2B3', onderwerp: 'Lift', tekst: 'Stuk', melder: 'Rode Vos', prioriteit: 'hoog', at: '2026-12-20T11:00:00.000Z' }]);
  assert.deepEqual(w.s.zaakTickets('ANDERE'), []);
  assert.match(w.s.zaakReactie('ZAAK', 't1', 'zonder werkruimte in de sleutel').error, /hoort niet/, 'een kaal nummer is geen sleutel');
  assert.equal(w.bewaard(), 0);
  const r = w.s.zaakReactie('ZAAK', 'W1A2B3:t1', 'We sturen een monteur.', 'Marta');
  assert.equal(r.ok, true);
  assert.equal(r.sla.reactieGehaald, true);
  const t = w.ruimtes.W1A2B3.tickets.t1;
  assert.deepEqual(t.reacties, [{ id: 'r1', tekst: 'We sturen een monteur.', automatisch: false, door: 'Marta', at: '2026-12-20T12:00:00.000Z' }]);
  assert.equal(t.eersteReactieAt, '2026-12-20T12:00:00.000Z');
  assert.equal(w.bewaard(), 1);
  assert.match(w.s.zaakReactie('ZAAK', 'W1A2B3:t1', 'nog eens').error, /intussen beantwoord/);
  assert.match(w.s.zaakReactie('ZAAK', 'W1A2B3:t2', 'x').error, /intussen beantwoord of gesloten/);
  assert.match(w.s.zaakReactie('ANDERE', 'W1A2B3:t1', 'x').error, /hoort niet/);
  assert.equal(w.bewaard(), 1);
});

test('10a. het dringendste ticket eerst en daarbinnen het oudste; een prioriteit zonder norm telt als normaal en breekt niets', () => {
  /* De afdeling maakt per keer een vast aantal antwoorden. Staat kritiek achteraan, dan
     wacht juist die klant op de volgende klik. En een ticket van voor de controle op de
     prioriteit kan elk woord dragen; dat liet het hele ticketscherm omvallen. */
  const op = (uur) => '2026-12-20T' + uur + ':00:00.000Z';
  const w = werkos({ oud: T('oud', { prioriteit: 'normaal', at: op('07') }), raar: T('raar', { prioriteit: 'URGENT!', at: op('08') }),
    laag: T('laag', { prioriteit: 'laag', at: op('06') }), hoog: T('hoog', { at: op('09') }),
    kritiek2: T('kritiek2', { prioriteit: 'kritiek', at: op('11') }), kritiek1: T('kritiek1', { prioriteit: 'kritiek', at: op('10') }) });
  assert.deepEqual(w.s.zaakTickets('ZAAK').map((t) => [t.id.split(':')[1], t.prioriteit]),
    [['kritiek1', 'kritiek'], ['kritiek2', 'kritiek'], ['hoog', 'hoog'], ['oud', 'normaal'], ['raar', 'normaal'], ['laag', 'laag']]);
  const normaal = w.s.zaakReactie('ZAAK', 'W1A2B3:oud', 'Komt goed.', 'Marta').sla, raar = w.s.zaakReactie('ZAAK', 'W1A2B3:raar', 'Komt goed.', 'Marta').sla;
  assert.ok(normaal.reactieNorm > 0);
  assert.deepEqual([raar.reactieNorm, raar.oplosNorm], [normaal.reactieNorm, normaal.oplosNorm], 'de klok loopt met de norm van normaal');
});

test('10b. welke werkruimte: niet de naamgenoot onder de zaakcode, niet die van een ander, wel elke eigen werkruimte', () => {
  // 1. Wat de code tot 22 december 2026 zocht: een werkruimte die heet zoals de zaak, zonder keten.
  const naamgenoot = werkos({}, { ZAAK: { code: 'ZAAK', tickets: { g1: T('g1', { onderwerp: 'GEHEIM' }) } } }, K.kern({ entiteiten: {}, ondernemingen: {} }));
  assert.deepEqual(naamgenoot.s.zaakTickets('ZAAK'), [], 'geen keten: de zaak leest niets, ook niet van haar naamgenoot');
  assert.match(naamgenoot.s.zaakReactie('ZAAK', 'ZAAK:g1', 'x').error, /hoort niet/);
  assert.match(naamgenoot.s.zaakReactie('ZAAK', 'g1', 'x').error, /hoort niet/);
  assert.equal(naamgenoot.bewaard(), 0);
  assert.deepEqual(naamgenoot.ruimtes.ZAAK.tickets.g1.reacties, [], 'en schrijft er niets in');

  // 2. Twee eigen werkruimtes en een van een andere zaak, alle drie met een ticket t1.
  const kern = K.kern({ entiteiten: { E1: K.entiteit('E1'), E2: K.entiteit('E2', { eigenaar: 'user-8', onderneming: 'O2' }) },
    ondernemingen: { O1: K.onderneming('O1'), O2: K.onderneming('O2', { eigenaar: 'user-8', supplierCode: 'ANDERE' }) },
    staf: { ZAAK: { 7: { role: 'manager' } }, ANDERE: { 8: { role: 'manager' } } } });
  const w = werkos({ t1: T('t1') }, {
    W9F9F9: K.ruimte('W9F9F9', { tickets: { t1: T('t1', { onderwerp: 'Tweede vestiging' }) } }),
    WBEEFD: K.ruimte('WBEEFD', { entiteitId: 'E2', leden: { L1: K.lid('L1', { rtgKey: 'user-8' }) }, zaakLeest: K.keuze({ zaak: 'ANDERE', entiteit: 'E2' }),
      tickets: { t1: T('t1', { onderwerp: 'GEHEIM' }) } })
  }, kern);
  assert.deepEqual(w.s.zaakTickets('ZAAK').map((t) => [t.id, t.onderwerp]), [['W1A2B3:t1', 'Lift'], ['W9F9F9:t1', 'Tweede vestiging']]);
  assert.deepEqual(w.s.zaakTickets('ANDERE').map((t) => t.id), ['WBEEFD:t1']);

  // 3. Een sleutel uit het lichaam is geen bewijs: ZAAK kan niet in de werkruimte van ANDERE schrijven.
  assert.match(w.s.zaakReactie('ZAAK', 'WBEEFD:t1', 'Wij lezen mee.', 'Marta').error, /hoort niet/);
  assert.deepEqual(w.ruimtes.WBEEFD.tickets.t1.reacties, []);
  assert.equal(w.ruimtes.WBEEFD.tickets.t1.eersteReactieAt, null, 'de klok van de ander staat niet stil');
  assert.equal(w.bewaard(), 0);

  // 4. Het antwoord gaat naar het ticket in de GENOEMDE werkruimte, niet naar het gelijke nummer ernaast.
  assert.equal(w.s.zaakReactie('ZAAK', 'W9F9F9:t1', 'Komt in orde.', 'Marta').ok, true);
  assert.equal(w.ruimtes.W9F9F9.tickets.t1.reacties.length, 1);
  assert.deepEqual(w.ruimtes.W1A2B3.tickets.t1.reacties, []);
  assert.deepEqual(w.s.zaakTickets('ZAAK').map((t) => t.id), ['W1A2B3:t1']);

  // 5. Rare sleutels vallen niet en raken niets.
  for (const raar of ['', ':', 'W1A2B3:', ':t1', 'W1A2B3', '__proto__:t1', 'constructor:prototype', null, undefined, 'W1A2B3:__proto__'])
    assert.match(w.s.zaakReactie('ZAAK', raar, 'x').error, /hoort niet/, String(raar));
  assert.equal(w.bewaard(), 1);
});

test('11. de ingang geeft tickets door met sleutel en prioriteit, en een reactie gaat via Werk OS', () => {
  const w = werkos({ t1: T('t1', { tekst: null }) });
  const k = ingang({ bedrijf: () => w.s });
  assert.deepEqual(k.tickets('ZAAK'), [{ key: 'ticket:W1A2B3:t1', werkruimte: 'W1A2B3', codenaam: 'Rode Vos', afdeling: 'Lift', vraag: 'Lift', prioriteit: 'hoog' }]);
  assert.match(k.ticketReactie('ZAAK', 'ticket:t1', 'x', 'Marta').error, /hoort niet/, 'de sleutel van voor 22 december wijst geen werkruimte aan');
  assert.equal(k.ticketReactie('ZAAK', 'ticket:W1A2B3:t1', 'Komt goed', 'Marta').ok, true);
  assert.deepEqual(k.tickets('ZAAK'), []);
  assert.deepEqual(ingang({ bedrijf: () => null }).tickets('ZAAK'), []);
  assert.match(ingang({ bedrijf: () => null }).ticketReactie('ZAAK', 'ticket:t1', 'x').error, /niet beschikbaar/);
});

test('12. Help Docs: pas vanaf twee beantwoorde vragen een FAQ-pagina op de balie, geen tweede, niets op de site', () => {
  const w = wereld({ lijnen: [L('a', 'Kan ik later inchecken?'), L('b', 'Mag mijn hond mee?'), L('c', 'Kan ik later inchecken?')] });
  w.m.support.antwoordVoorstellen('ZAAK');
  const [a, b, c] = w.balie();
  w.m.balie.beslis('ZAAK', { id: a.id, actie: 'aanpassen', concept: 'Ja, tot middernacht.' }, 'mgr');
  w.m.balie.beslis('ZAAK', { id: a.id, actie: 'goedkeuren', versie: 2 }, 'mgr');
  assert.equal(w.m.support.helpDocs('ZAAK').gemaakt, 0, 'een vraag is te weinig');
  w.m.balie.beslis('ZAAK', { id: b.id, actie: 'aanpassen', concept: 'Honden zijn welkom.' }, 'mgr');
  w.m.balie.beslis('ZAAK', { id: b.id, actie: 'goedkeuren', versie: 2 }, 'mgr');
  w.m.balie.beslis('ZAAK', { id: c.id, actie: 'goedkeuren' }, 'mgr');
  const r = w.m.support.helpDocs('ZAAK');
  assert.equal(r.gemaakt, 1);
  assert.equal(r.vragen, 2, 'dezelfde vraag maar een keer');
  assert.match(r.letOp, /namen en persoonlijke details/);
  assert.equal(r.voorstel.uitgang, 'website');
  assert.equal(r.voorstel.soort, 'pagina');
  assert.equal(r.voorstel.status, 'wacht');
  /* De volgorde staat in toets 13; hier zijn de drie in dezelfde milliseconde goedgekeurd. */
  assert.match(r.voorstel.concept, /^# Veelgestelde vragen\nVraag: /);
  assert.match(r.voorstel.concept, /Vraag: Kan ik later inchecken\?\nAntwoord: /);
  assert.match(r.voorstel.concept, /Vraag: Mag mijn hond mee\?\nAntwoord: Honden zijn welkom\./);
  assert.match(w.m.support.helpDocs('ZAAK').reden, /wacht al/);
  assert.equal(w.m.support.helpDocs('ZAAK', Date.now() + 91 * 86400000).gemaakt, 0);
});

test('13. Help Docs neemt de acht laatst beantwoorde vragen, geteld vanaf de goedkeuring', () => {
  const vragen = Array.from({ length: 10 }, (x, i) => L('g' + i, 'Vraag nummer ' + i + '?'));
  const w = wereld({ lijnen: vragen });
  w.m.support.antwoordVoorstellen('ZAAK');
  for (const v of w.balie()) w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr');
  const nu = Date.parse('2026-12-20T12:00:00Z'), dag = (n) => new Date(nu - n * 86400000).toISOString();
  /* Vraag 0 kwam het langst geleden binnen, maar is gisteren beantwoord. Vraag 9 is
     net binnen en al 91 dagen geleden beantwoord (dat kan niet echt; het zegt alleen
     dat er naar de goedkeuring wordt gekeken en niet naar de binnenkomst). */
  w.db.data.marketingbalie.ZAAK.forEach((v, i) => {
    v.op = dag(i === 0 ? 200 : 1); v.besluit.op = dag(i === 9 ? 91 : i + 1);
  });
  const r = w.m.support.helpDocs('ZAAK', nu);
  assert.equal(r.vragen, 8);
  assert.deepEqual([...r.voorstel.concept.matchAll(/Vraag nummer (\d)/g)].map((m) => Number(m[1])), [0, 1, 2, 3, 4, 5, 6, 7],
    'de laatst beantwoorde eerst; nummer 8 past er niet meer bij en 9 is te oud');
});

test('14. een beantwoord ticket uit een werkruimte die niet meer meeleest, komt niet op de pagina met veelgestelde vragen', () => {
  const w = wereld({ lijnen: [L('a', 'Kan ik later inchecken?')],
    tickets: [1, 2].map((n) => ({ key: 'ticket:W1A2B3:t' + n, werkruimte: 'W1A2B3', codenaam: 'Rode Vos', afdeling: 'Lift', vraag: 'Geheime vraag ' + n, prioriteit: 'hoog' })) });
  w.m.support.antwoordVoorstellen('ZAAK');
  for (const v of w.balie()) w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr');
  w.leestMee.length = 0;   // de werkruimte zet het meelezen uit
  const dicht = w.balie().filter((v) => v.uitgang === 'tickets');
  assert.equal(dicht.length, 2);
  for (const v of dicht) assert.deepEqual([v.bronDicht, v.gastlijn.gast, v.gastlijn.afdeling, v.gastlijn.vraag, v.gastlijn.spoed], [true, '', '', '', []]);
  const r = w.m.support.helpDocs('ZAAK');
  assert.equal(r.gemaakt, 0, 'er blijft een vraag over: ' + JSON.stringify(r));
  assert.equal(JSON.stringify(w.balie()).includes('Geheime vraag'), false);
  w.leestMee.push('W1A2B3');
  assert.equal(w.m.support.helpDocs('ZAAK').vragen, 3, 'tegenproef: zolang zij meeleest, tellen de tickets mee');
});

test('15. een pagina die er al lag gaat dicht als een van haar tickets dichtgaat, en weer open als het ticket opengaat', () => {
  const ticket = { key: 'ticket:W1A2B3:t1', werkruimte: 'W1A2B3', codenaam: 'Rode Vos', afdeling: 'Lift', vraag: 'Geheime vraag 1', prioriteit: 'hoog' };
  const w = wereld({ lijnen: [L('a', 'Kan ik later inchecken?')], tickets: [ticket] });
  w.m.support.antwoordVoorstellen('ZAAK');
  for (const v of w.balie()) w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr');
  const { voorstel: p } = w.m.support.helpDocs('ZAAK'), nu = () => w.balie().find((v) => v.id === p.id);
  assert.equal(p.uitVoorstellen.length, 2, 'de pagina weet uit welke voorstellen haar vragen komen');
  assert.match(nu().concept, /Geheime vraag 1/);
  w.leestMee.length = 0;
  assert.deepEqual([nu().bronDicht, JSON.stringify(w.balie()).includes('Geheime vraag')], [true, false]);
  for (const actie of ['goedkeuren', 'aanpassen']) assert.equal(w.m.balie.beslis('ZAAK', { id: p.id, actie, concept: 'Toch.' }, 'mgr').status, 409, actie);
  w.leestMee.push('W1A2B3');
  assert.match(nu().concept, /Geheime vraag 1/, 'er was niets gewist');

  /* Bestaat een van haar bronnen niet meer, dan is niet te zeggen van wie de zin was. */
  const bron = w.db.data.marketingbalie.ZAAK.shift();
  assert.equal(nu().bronDicht, true);
  w.db.data.marketingbalie.ZAAK.unshift(bron);
  assert.equal(w.m.balie.beslis('ZAAK', { id: p.id, actie: 'afwijzen' }, 'mgr').ok, true);
});

test('16. een pagina met vragen van gasten wordt geen post en geen mail', () => {
  const w = wereld({ lijnen: [L('a', 'Kan ik later inchecken?'), L('b', 'Mag mijn hond mee?')] });
  w.m.support.antwoordVoorstellen('ZAAK');
  for (const v of w.balie()) w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr');
  const { voorstel: p } = w.m.support.helpDocs('ZAAK');
  w.m.balie.beslis('ZAAK', { id: p.id, actie: 'goedkeuren' }, 'mgr');
  const nog = () => w.m.repurposer.hergebruik('ZAAK', { id: p.id, uitgangen: ['salon'] }, 'mgr');
  assert.equal(nog().status, 409);
  assert.match(nog().error, /uit vragen van gasten/);
  delete w.db.data.marketingbalie.ZAAK.at(-1).uitVoorstellen;
  assert.match(nog().error, /uit vragen van gasten/, 'ook niet als zij haar bronnen niet noemt');
});

/* Tot 22 december 2026 noemde een pagina haar bronnen niet. Vertrok daarna de eigenaar
   van het teampostvak, dan stond de vraag van zijn klant er nog leesbaar in, en kon de
   zaak haar nog goedkeuren. */
test('16b. een pagina van voor die tijd noemt haar bronnen niet: zij is verborgen, gaat alleen nog weg, en houdt een nieuwe niet tegen', () => {
  const w = wereld({ lijnen: [L('a', 'Kan ik later inchecken?'), L('b', 'Mag mijn hond mee?')] });
  w.m.support.antwoordVoorstellen('ZAAK');
  for (const v of w.balie()) w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr');
  const { voorstel: p } = w.m.support.helpDocs('ZAAK'), nu = () => w.balie().find((v) => v.id === p.id);
  assert.match(nu().concept, /Mag mijn hond mee/, 'tegenproef: met haar bronnen erop staat zij er gewoon');
  delete w.db.data.marketingbalie.ZAAK.find((v) => v.id === p.id).uitVoorstellen;
  assert.equal(nu().bronDicht, true);
  assert.match(nu().concept, /voordat RTG bijhield uit welke vragen zij komt.*maak de pagina opnieuw/);
  assert.doesNotMatch(nu().concept, /hond|inchecken/);
  for (const actie of ['goedkeuren', 'aanpassen']) assert.equal(w.m.balie.beslis('ZAAK', { id: p.id, actie, concept: 'Toch.' }, 'mgr').status, 409, actie);
  const nieuw = w.m.support.helpDocs('ZAAK');
  assert.deepEqual([nieuw.gemaakt, nieuw.vragen], [1, 2], 'opnieuw maken kan meteen');
  assert.equal(w.m.support.helpDocs('ZAAK').gemaakt, 0, 'en dan geen derde');
  assert.equal(w.m.balie.beslis('ZAAK', { id: p.id, actie: 'afwijzen' }, 'mgr').ok, true);
});

test('17. wat gewist is, legt Support niet opnieuw op de balie, langs elk kanaal', () => {
  const T1 = { key: 'ticket:W1A2B3:t1', werkruimte: 'W1A2B3', codenaam: 'Rode Vos', afdeling: 'Lift', vraag: 'De lift staat stil', prioriteit: 'hoog' };
  const w = wereld({ post: [L('post:m1', 'Mag mijn hond mee?'), { ...L('post:m2', 'Is er parkeerplek?'), codenaam: 'Rode Vos' }], tickets: [T1] });
  assert.equal(w.m.support.antwoordVoorstellen('ZAAK').gemaakt, 3);
  assert.equal(w.m.balie.vergeet({ codenaam: 'Rode Vos', key: 'user-1', isVan: (wie) => wie === 'Rode Vos' }), 2);
  const r = w.m.support.antwoordVoorstellen('ZAAK');
  assert.deepEqual([r.gemaakt, r.overgeslagen], [0, 3], 'de ene wacht nog, de twee andere zijn gewist');
  assert.equal(JSON.stringify(w.balie()).includes('Rode Vos'), false);
});

test('18. Help Docs: wat niet in een pagina past wordt geteld en genoemd, en elke vraag staat er heel', () => {
  const w = wereld({ lijnen: Array.from({ length: 8 }, (x, i) => L('g' + i, 'Vraag nummer ' + i + ' over ' + 'de kamer '.repeat(12) + '?')) });
  w.m.support.antwoordVoorstellen('ZAAK');
  for (const v of w.balie()) {
    w.m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', concept: 'Antwoord. ' + 'Zeker. '.repeat(60) + 'Einde' }, 'mgr');
    w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', versie: 2 }, 'mgr');
  }
  const r = w.m.support.helpDocs('ZAAK'), t = r.voorstel.concept;
  assert.ok(t.length <= 4000, t.length + ' tekens');
  assert.equal(r.vragen, 6);
  assert.equal(t.split('Vraag: ').length - 1, 6);
  assert.equal(t.split('Zeker. Einde').length - 1, 6, 'geen antwoord zonder zijn einde');
  assert.match(r.letOp, / 2 vragen pasten er niet meer bij\.$/);
});

/* Tot 27 december 2026 onthield een voorstel niet op welk bericht het antwoordde. "Ja, dat is
   prima" op de vraag om een tafel ging na een tweede bericht over een notenallergie alsnog de
   deur uit, en stond dan onder DIE vraag. Hier de echte ingang en de echte uitgang, op een
   nagemaakt gesprek dat onder het voorstel verandert (server/kern/marketing/balie-vraag.js). */
function gesprek(...teksten) {
  const berichten = teksten.map((text, i) => ({ id: 'm' + (i + 1), from: 'guest', text }));
  const c = chats(berichten), db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const m = maak({ db, save: () => {}, uitgangen: require('../server/routes/supplier/marketing-uitgangen')({ zaakKanalen: c.k }), support: { gastchat: (code) => c.k.gastchats(code) } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'Gasten.', uitgangen: ['website'] }, 'mgr');
  const v = () => m.balie.lijst('ZAAK').voorstellen[0];
  return { berichten, db, m, v, verstuurd: () => c.gestuurd.map((x) => x[3]), knop: () => m.support.antwoordVoorstellen('ZAAK'),
    schrijf: (text) => berichten.push({ id: 'm' + (berichten.length + 1), from: 'guest', text }),
    beslis: (actie, versie, concept) => m.balie.beslis('ZAAK', { id: v().id, actie, versie, concept }, 'mgr') };
}

test('19. schreef de gast intussen door, dan gaat het goedgekeurde antwoord niet onder zijn nieuwe vraag: het voorstel wacht, met die vraag erbij', () => {
  const g = gesprek(TAFEL);
  g.knop();
  g.beslis('aanpassen', 1, JA);
  g.schrijf(NOTEN);
  const nee = g.beslis('goedkeuren', 2);
  assert.deepEqual(g.verstuurd(), [], 'er is niets gestuurd');
  assert.equal(nee.ok, true, 'geen fout, anders draait PostgreSQL het voorstel terug');
  const v = g.v();
  assert.deepEqual([v.status, v.uitgevoerd, v.poging.nr], ['wacht', false, 1]);
  assert.equal(v.uitgangReden, 'het laatste bericht in deze chat is nu: "' + NOTEN + '"; er is niets gestuurd. Lees uw antwoord na');
  assert.deepEqual([v.gastlijn.vraag, v.gastlijn.spoed], [TAFEL + '\n' + NOTEN, ['notenallergie']], 'de kaart toont de nieuwe vraag, met spoed');
  assert.deepEqual([v.concept, v.versie], [JA, 3], 'de tekst blijft van de manager, op een nieuwe versie');
  /* Een dubbele klik draagt nog de oude versie. */
  assert.equal(g.beslis('goedkeuren', 2).status, 409);
  assert.deepEqual(g.verstuurd(), []);
  g.beslis('aanpassen', 3, 'Welkom morgen. Wij koken voor uw zoon zonder noten.');
  assert.equal(g.beslis('goedkeuren', 4).voorstel.uitgevoerd, true);
  assert.deepEqual(g.verstuurd(), ['Welkom morgen. Wij koken voor uw zoon zonder noten.']);
  assert.deepEqual(g.db.data.marketingjournaal.ZAAK.map((r) => r.stap).filter(Boolean).reverse(),
    ['voorstel', 'aangepast', 'niet-uitgevoerd', 'nieuwe vraag', 'aangepast', 'goedgekeurd'], 'elke stap staat in het journaal');
  assert.equal(g.m.balie.lijst('ZAAK').journaal.klopt, true);
});

test('20. de knop geeft een wachtend voorstel de nieuwe vraag en de spoedvlag, en zegt dat; de tekst van de manager blijft', () => {
  const g = gesprek(TAFEL);
  assert.equal(g.knop().gemaakt, 1);
  g.beslis('aanpassen', 1, JA);
  assert.deepEqual([g.knop().overgeslagen, g.v().versie], [1, 2], 'tegenproef: zonder nieuw bericht verandert er niets');
  g.schrijf(NOTEN);
  const r = g.knop();
  assert.deepEqual([r.gemaakt, r.overgeslagen, r.bijgewerkt, r.spoed], [0, 0, 1, 0]);
  assert.equal(r.waarom, '1 voorstel dat al wachtte kreeg de nieuwe vraag erbij, met spoed; lees de tekst na voordat u goedkeurt.');
  const v = g.v();
  assert.deepEqual([v.gastlijn.vraag, v.gastlijn.spoed, v.concept, v.versie, v.status], [TAFEL + '\n' + NOTEN, ['notenallergie'], JA, 3, 'wacht']);
  assert.equal(v.uitgangReden, 'de vraag is veranderd sinds dit voorstel er ligt; lees de tekst na voordat u goedkeurt', 'dat staat ook op de kaart');
  assert.equal(v.poging, undefined, 'er is niets geprobeerd');
  assert.equal(g.beslis('goedkeuren', 2).status, 409, 'een kaart van voor de knop keurt niets meer goed');
  assert.equal(g.knop().bijgewerkt, undefined, 'een tweede druk verandert niets meer');
  assert.equal(g.v().versie, 3);
  g.beslis('aanpassen', 3, 'Wij koken zonder noten.');
  assert.equal(g.v().uitgangReden, undefined, 'wie de tekst daarna bewaart, heeft hem gelezen');
  assert.equal(g.beslis('goedkeuren', 4).voorstel.uitgevoerd, true);
});

test('21. een voorstel van voor die tijd kent zijn laatste bericht niet: dan beslissen de woorden', () => {
  for (const nieuw of [false, true]) {
    const g = gesprek(TAFEL);
    g.knop();
    delete g.db.data.marketingbalie.ZAAK[0].gastlijn.laatste;
    if (nieuw) g.schrijf(NOTEN);
    assert.equal(g.beslis('goedkeuren', 1).voorstel.uitgevoerd, !nieuw, nieuw ? 'een andere vraag' : 'nog dezelfde vraag');
    assert.equal(g.verstuurd().length, nieuw ? 0 : 1);
  }
});

test('22. ook een gewijzigd, ingetrokken of herhaald bericht is een andere vraag', () => {
  for (const [wat, doe] of [
    ['gewijzigd', (g) => { g.berichten[1].text = 'Kan ik morgen met acht mensen komen?'; }],
    ['ingetrokken', (g) => g.berichten.pop()],
    ['herhaald, terwijl er al drie gelijke stonden', (g) => { for (const b of g.berichten) b.text = 'Hallo?'; g.berichten.push({ id: 'm3', from: 'guest', text: 'Hallo?' }); g.knop(); g.berichten.push({ id: 'm4', from: 'guest', text: 'Hallo?' }); }]
  ]) {
    const g = gesprek('Hallo', TAFEL);
    g.knop();
    doe(g);
    assert.equal(g.beslis('goedkeuren', g.v().versie).voorstel.status, 'wacht', wat);
    assert.deepEqual(g.verstuurd(), [], wat);
  }
});

test('23. een lange vraag past in de reden, en na afwijzen en vergeten staat er geen woord van de gast meer', () => {
  const g = gesprek(TAFEL);
  g.knop();
  g.schrijf('Mijn dochter is allergisch voor schaaldieren. ' + 'Kunt u daar in de keuken rekening mee houden? '.repeat(8));
  g.beslis('goedkeuren', 1);
  assert.match(g.v().uitgangReden, /nu: "Mijn dochter is allergisch voor schaaldieren\. .*\.\.\."; er is niets gestuurd\. Lees uw antwoord na$/);
  assert.ok(g.v().uitgangReden.length <= 200, 'de zin wordt niet afgekapt');
  g.beslis('afwijzen');
  assert.equal(g.m.balie.vergeet({ codenaam: 'Stille Reiger', key: 'lid1', isVan: (wie) => wie === 'Stille Reiger' }), 1);
  assert.equal(/dochter|schaaldier|allerg|m2/.test(JSON.stringify(g.db.data.marketingbalie)), false, JSON.stringify(g.db.data.marketingbalie));
  assert.deepEqual(g.v().gastlijn, { key: '', gast: '(verwijderd)', afdeling: 'Receptie', vraag: '', spoed: [] });
});

test('24. wie de antwoorden afwijst en nog eens klikt, krijgt eerst wie nog niet aan de beurt was, en een nieuwe vraag telt als nieuw', () => {
  const lijnen = Array.from({ length: 23 }, (_, i) => L('g' + i, 'Vraag ' + i + '?')), post = [{ key: 'post:m1', codenaam: 'x@rtg.rtg', afdeling: 'Vraag', vraag: 'Klopt dit bedrag?' }];
  const w = wereld({ lijnen, post });
  const druk = () => {
    w.m.support.antwoordVoorstellen('ZAAK');
    const ids = w.balie().filter((v) => v.status === 'wacht').map((v) => v.gastlijn.key).reverse();
    for (const v of w.balie()) if (v.status === 'wacht') w.m.balie.beslis('ZAAK', { id: v.id, actie: 'afwijzen' }, 'mgr');
    return ids;
  };
  assert.deepEqual(druk(), lijnen.slice(0, 20).map((l) => l.key));
  lijnen[7] = L('g7', 'Vraag 7?\nEn mijn dochter is allergisch voor noten.');
  assert.deepEqual(druk().slice(0, 6), ['g7', 'g20', 'g21', 'g22', 'post:m1', 'g0'], 'over alle kanalen heen, met de gast die intussen iets anders vroeg op zijn eigen plaats');
});
