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

const L = (key, vraag) => ({ key, codenaam: 'Stille Reiger', afdeling: 'Receptie', vraag });

function wereld({ lijnen = [], vorm = 'u', post = [], tickets = [] } = {}) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const gestuurd = [];
  const uit = (k) => (code, v) => { gestuurd.push([k, code, v.gastlijn.key, v.concept]); return { ok: true, uitkomst: 'verstuurd' }; };
  const uitgangen = { gastchat: uit('gastchat'), postvak: uit('postvak'), tickets: uit('tickets') };
  const van = (rij) => (code) => (code === 'ZAAK' ? rij : []);
  const m = maak({ db, save: () => {}, uitgangen, support: { gastchat: van(lijnen), postvak: van(post), tickets: van(tickets) } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: vorm }, publiek: 'Gasten.', uitgangen: ['website'] }, 'mgr');
  return { m, gestuurd, balie: () => m.balie.lijst('ZAAK').voorstellen };
}

test('1. per open gastchat een antwoordconcept, de vraag ernaast, en niets verstuurd', () => {
  const w = wereld({ lijnen: [L('gast:ZAAK|lid1|Receptie', 'Kan ik later inchecken?')] });
  const r = w.m.support.antwoordVoorstellen('ZAAK');
  assert.equal(r.gemaakt, 1);
  assert.equal(r.spoed, 0);
  assert.match(r.voorbehoud, /vaste woordenlijst/);
  const v = w.balie()[0];
  assert.equal(v.soort, 'antwoord');
  assert.equal(v.uitgang, 'gastchat');
  assert.equal(v.bron.agent, 'ticket-answering');
  assert.equal(v.concept, 'Dank voor uw bericht. We kijken ernaar en komen er zo snel mogelijk bij u op terug.');
  assert.deepEqual(v.gastlijn, { key: 'gast:ZAAK|lid1|Receptie', gast: 'Stille Reiger', afdeling: 'Receptie', vraag: 'Kan ik later inchecken?', spoed: [] });
  assert.deepEqual(w.gestuurd, []);
  assert.deepEqual(w.m.support.antwoordVoorstellen('ZAAK'), { ...r, gemaakt: 0, overgeslagen: 1,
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

test('3. de woorden van de gast worden niet getoetst; het antwoord wel; goedkeuren stuurt het antwoord', () => {
  const w = wereld({ lijnen: [L('gast:ZAAK|lid1|Receptie', 'Is dit de laatste kans?')] });
  w.m.support.antwoordVoorstellen('ZAAK');
  const v = w.balie()[0];
  assert.deepEqual(v.treffers, [], 'de vraag staat buiten het concept');
  w.m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', concept: 'Ja, laatste kans!' }, 'mgr');
  assert.equal(w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr').status, 422);
  w.m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', concept: 'Later inchecken kan tot 22.00 uur.' }, 'mgr');
  assert.equal(w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr').voorstel.uitgevoerd, true);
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

function chats(berichten) {
  const gestuurd = [], meldingen = [];
  const cg = {
    voorZaak: () => [{ key: 'gast:ZAAK|lid1|Receptie', codename: 'Stille Reiger', dept: 'Receptie', lastFrom: 'guest' },
      { key: 'gast:ZAAK|lid2|Bar', codename: 'Rode Vos', dept: 'Bar', lastFrom: 'partner' }],
    berichten: (code, lid, dept, n) => (code === 'ZAAK' && lid === 'lid1' && dept === 'Receptie' ? berichten.slice(-n) : []),
    stuurZaak: (...a) => gestuurd.push(a)
  };
  return { k: ingang({ commGast: () => cg, notify: () => (lid, m) => meldingen.push([lid, m.title]) }), gestuurd, meldingen };
}

test('5. de ingang leest alleen chats waarin de gast het laatste woord heeft, zonder de lidsleutel in de vraag', () => {
  const { k } = chats([{ from: 'guest', text: 'Hallo' }, { from: 'partner', text: 'Dag' }, { from: 'guest', text: 'Kan ik later inchecken?' }]);
  assert.deepEqual(k.gastchats('ZAAK'), [{ key: 'gast:ZAAK|lid1|Receptie', codenaam: 'Stille Reiger', afdeling: 'Receptie', vraag: 'Hallo\nKan ik later inchecken?' }]);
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

test('7. drie kanalen: elk voorstel gaat terug langs zijn kanaal, een ticket met hoge prioriteit krijgt spoed', () => {
  const w = wereld({ lijnen: [L('gast:ZAAK|lid1|Receptie', 'Hallo')],
    post: [{ key: 'post:m1', codenaam: 'stille.reiger@rtg.rtg', afdeling: 'Vraag over mijn factuur', vraag: 'Klopt dit bedrag?' }],
    tickets: [{ key: 'ticket:t1', codenaam: 'Rode Vos', afdeling: 'Lift stuk', vraag: 'De lift doet het niet', prioriteit: 'hoog' },
      { key: 'ticket:t2', codenaam: 'een melder', afdeling: 'Wifi', vraag: 'Traag', prioriteit: 'normaal' }] });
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
  const rt = {
    postvak: (a) => berichten.filter((m) => bus(m.naar, a)),
    verzonden: (a) => berichten.filter((m) => bus(m.van, a)),
    stuur: (m) => { gestuurd.push(m); return { id: 'nieuw' }; }
  };
  return { k: ingang({ rtmail: () => rt }), gestuurd };
}
const nu = Date.parse('2026-12-20T12:00:00Z');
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
  assert.deepEqual(k.postdraden('ZAAK', nu), [{ key: 'post:a', codenaam: 'klant@rtg.rtg', afdeling: 'Vraag', vraag: 'Tekst a' }]);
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

function werkos(tickets) {
  const ruimtes = { ZAAK: { tickets } };
  let bewaard = 0;
  const app = { post: () => {} };
  const s = service({ app, save: () => { bewaard++; }, schoon: (v, n) => String(v == null ? '' : v).slice(0, n), nu: () => '2026-12-20T12:00:00.000Z',
    rid: () => 'r1', werkPoort: () => null, log: () => {}, eigenVeld, W: () => ruimtes, startBron: () => {}, zetWie: () => ({}) });
  return { s, ruimtes, bewaard: () => bewaard };
}
const T = (id, extra) => ({ id, onderwerp: 'Lift', tekst: 'Stuk', melder: 'Rode Vos', prioriteit: 'hoog', status: 'open',
  reacties: [], eersteReactieAt: null, at: '2026-12-20T11:00:00.000Z', ...extra });

test('10. Werk OS: alleen open tickets zonder menselijke reactie; een reactie zet de klok stil en alleen een keer', () => {
  const w = werkos({ t1: T('t1'), t2: T('t2', { status: 'gesloten' }), t3: T('t3', { eersteReactieAt: '2026-12-20T11:30:00.000Z' }) });
  assert.deepEqual(w.s.zaakTickets('ZAAK'), [{ id: 't1', onderwerp: 'Lift', tekst: 'Stuk', melder: 'Rode Vos', prioriteit: 'hoog' }]);
  assert.deepEqual(w.s.zaakTickets('ANDERE'), []);
  const r = w.s.zaakReactie('ZAAK', 't1', 'We sturen een monteur.', 'Marta');
  assert.equal(r.ok, true);
  assert.equal(r.sla.reactieGehaald, true);
  const t = w.ruimtes.ZAAK.tickets.t1;
  assert.deepEqual(t.reacties, [{ id: 'r1', tekst: 'We sturen een monteur.', automatisch: false, door: 'Marta', at: '2026-12-20T12:00:00.000Z' }]);
  assert.equal(t.eersteReactieAt, '2026-12-20T12:00:00.000Z');
  assert.equal(w.bewaard(), 1);
  assert.match(w.s.zaakReactie('ZAAK', 't1', 'nog eens').error, /intussen beantwoord/);
  assert.match(w.s.zaakReactie('ZAAK', 't2', 'x').error, /intussen beantwoord of gesloten/);
  assert.match(w.s.zaakReactie('ANDERE', 't1', 'x').error, /hoort niet/);
  assert.equal(w.bewaard(), 1);
});

test('11. de ingang geeft tickets door met sleutel en prioriteit, en een reactie gaat via Werk OS', () => {
  const w = werkos({ t1: T('t1', { tekst: null }) });
  const k = ingang({ bedrijf: () => w.s });
  assert.deepEqual(k.tickets('ZAAK'), [{ key: 'ticket:t1', codenaam: 'Rode Vos', afdeling: 'Lift', vraag: 'Lift', prioriteit: 'hoog' }]);
  assert.equal(k.ticketReactie('ZAAK', 'ticket:t1', 'Komt goed', 'Marta').ok, true);
  assert.deepEqual(k.tickets('ZAAK'), []);
  assert.deepEqual(ingang({ bedrijf: () => null }).tickets('ZAAK'), []);
  assert.match(ingang({ bedrijf: () => null }).ticketReactie('ZAAK', 'ticket:t1', 'x').error, /niet beschikbaar/);
});

test('12. Help Docs: pas vanaf twee beantwoorde vragen een FAQ-pagina op de balie, geen tweede, niets op de site', () => {
  const w = wereld({ lijnen: [L('a', 'Kan ik later inchecken?'), L('b', 'Mag mijn hond mee?'), L('c', 'Kan ik later inchecken?')] });
  w.m.support.antwoordVoorstellen('ZAAK');
  const [a, b, c] = w.balie();
  w.m.balie.beslis('ZAAK', { id: a.id, actie: 'aanpassen', concept: 'Ja, tot middernacht.' }, 'mgr');
  w.m.balie.beslis('ZAAK', { id: a.id, actie: 'goedkeuren' }, 'mgr');
  assert.equal(w.m.support.helpDocs('ZAAK').gemaakt, 0, 'een vraag is te weinig');
  w.m.balie.beslis('ZAAK', { id: b.id, actie: 'aanpassen', concept: 'Honden zijn welkom.' }, 'mgr');
  w.m.balie.beslis('ZAAK', { id: b.id, actie: 'goedkeuren' }, 'mgr');
  w.m.balie.beslis('ZAAK', { id: c.id, actie: 'goedkeuren' }, 'mgr');
  const r = w.m.support.helpDocs('ZAAK');
  assert.equal(r.gemaakt, 1);
  assert.equal(r.vragen, 2, 'dezelfde vraag maar een keer');
  assert.match(r.letOp, /namen en persoonlijke details/);
  assert.equal(r.voorstel.uitgang, 'website');
  assert.equal(r.voorstel.soort, 'pagina');
  assert.equal(r.voorstel.status, 'wacht');
  assert.match(r.voorstel.concept, /^# Veelgestelde vragen\nVraag: Kan ik later inchecken\?\nAntwoord: /);
  assert.match(r.voorstel.concept, /Vraag: Mag mijn hond mee\?\nAntwoord: Honden zijn welkom\./);
  assert.match(w.m.support.helpDocs('ZAAK').reden, /wacht al/);
  assert.equal(w.m.support.helpDocs('ZAAK', Date.now() + 91 * 86400000).gemaakt, 0);
});
