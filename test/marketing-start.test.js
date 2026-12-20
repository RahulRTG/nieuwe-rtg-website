/* De startgids van het marketingteam (server/kern/marketing/start.js,
   MARKETING.md par. 4). Deze toets houdt vast:
     - vier stappen, in de volgorde waarin alles op elkaar bouwt, en elke stap
       leest af wat er al staat (dossier, voorstel, besluit, aanmelding);
     - de gids schrijft niets en noemt nooit wie zich aanmeldde;
     - als alles gedaan is, zegt hij dat en wijst hij nergens meer heen.
   Draai: node --test test/marketing-start.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');

const DOSSIER = { versie: 0, voice: { aanspreekvorm: 'u' }, regels: [], publiek: '', uitgangen: ['website'] };

function wereld() {
  const db = { data: { suppliers: [{ code: 'ZAAK' }], posts: [], rtmail: { berichten: [] } } };
  let saves = 0;
  const m = maak({ db, save: () => { saves++; }, uitgangen: { website: () => ({ ok: true }) } });
  return { db, m, saves: () => saves };
}

const gedaan = (st) => st.stappen.filter((s) => s.klaar).map((s) => s.id);

test('1. een nieuwe zaak: vier stappen, niets gedaan, en de eerste wijst naar het merkdossier', () => {
  const { m } = wereld();
  const st = m.start.stand('ZAAK');
  assert.deepEqual(st.stappen.map((s) => s.id), ['dossier', 'voorstel', 'besluit', 'aanmelding']);
  assert.deepEqual(gedaan(st), []);
  assert.equal(st.klaar, false);
  assert.equal(st.volgende, 'dossier');
  assert.equal(st.stappen[0].naar, 'dossierSectie');
  for (const s of st.stappen) assert.ok(s.titel && s.uitleg && s.naar);
});

test('2. elke stap leest af wat er staat, in volgorde', async () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  assert.deepEqual(gedaan(m.start.stand('ZAAK')), ['dossier']);
  assert.equal(m.start.stand('ZAAK').volgende, 'voorstel');
  const r = await m.agents.schrijf('ZAAK', { agent: 'pagina', onderwerp: 'Welkom', kern: 'Wij zijn open.' }, 'mgr');
  assert.deepEqual(gedaan(m.start.stand('ZAAK')), ['dossier', 'voorstel']);
  assert.equal(m.start.stand('ZAAK').volgende, 'besluit');
  m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'afwijzen' }, 'mgr');
  assert.deepEqual(gedaan(m.start.stand('ZAAK')), ['dossier', 'voorstel', 'besluit'], 'afwijzen is ook een besluit');
  assert.equal(m.start.stand('ZAAK').volgende, 'aanmelding');
});

test('3. een aanmelding maakt de gids af; hij noemt niemand, en dan wijst hij nergens meer heen', async () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const r = await m.agents.schrijf('ZAAK', { agent: 'pagina', onderwerp: 'Welkom', kern: 'Wij zijn open.' }, 'mgr');
  m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'goedkeuren' }, 'mgr');
  m.aanmelding.zet('ZAAK', 'ZILVEREN-REIGER', true);
  const st = m.start.stand('ZAAK');
  assert.equal(st.klaar, true);
  assert.equal(st.volgende, null);
  assert.equal(JSON.stringify(st).includes('ZILVEREN-REIGER'), false, 'de gids noemt nooit wie zich aanmeldde');
  m.aanmelding.zet('ZAAK', 'ZILVEREN-REIGER', false);
  assert.equal(m.start.stand('ZAAK').volgende, 'aanmelding', 'wie zich afmeldt, telt niet meer mee');
});

test('4. de gids schrijft niets en is per zaak', () => {
  const { db, m, saves } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const voor = JSON.stringify(db.data);
  const n = saves();
  m.start.stand('ZAAK'); m.start.stand('ANDER');
  assert.equal(JSON.stringify(db.data), voor);
  assert.equal(saves(), n);
  assert.deepEqual(gedaan(m.start.stand('ANDER')), []);
});
