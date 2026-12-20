/* De Support-afdeling van een zaak (server/kern/marketing/support.js,
   MARKETING.md par. 6.4) en haar stuk van de smalle ingang
   (server/opzet/kanalentoegang-afdelingen.js): een antwoordconcept per
   gastchat waarin de gast het laatste woord heeft, een spoedvlag uit een vaste
   woordenlijst, en pas na goedkeuring een bericht in precies die chat.
   Draai: node --test test/marketing-support.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const support = require('../server/kern/marketing/support');
const ingang = require('../server/opzet/kanalentoegang-afdelingen');

const L = (key, vraag) => ({ key, codenaam: 'Stille Reiger', afdeling: 'Receptie', vraag });

function wereld({ lijnen = [], vorm = 'u' } = {}) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const gestuurd = [];
  const uitgangen = { gastchat: (code, v) => { gestuurd.push([code, v.gastlijn.key, v.concept]); return { ok: true, uitkomst: 'verstuurd' }; } };
  const m = maak({ db, save: () => {}, uitgangen, gastchats: (code) => (code === 'ZAAK' ? lijnen : []) });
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
  assert.deepEqual(w.m.support.antwoordVoorstellen('ZAAK'), { ...r, gemaakt: 0, overgeslagen: 1 }, 'niet twee keer voor dezelfde chat');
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
  assert.deepEqual(w.gestuurd, [['ZAAK', 'gast:ZAAK|lid1|Receptie', 'Later inchecken kan tot 22.00 uur.']]);
});

test('4. een antwoord op een gastchat komt niet uit een verzoek', () => {
  const { m } = wereld();
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'antwoord', uitgang: 'gastchat', concept: 'Hoi' }, 'mgr').status, 400);
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'gastchat', concept: 'Hoi' }, 'mgr', { gastlijn: 'x' }).status, 400);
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
