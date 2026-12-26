/* De startgids van het marketingteam (server/kern/marketing/start.js,
   MARKETING.md par. 4). Deze toets houdt vast:
     - vier stappen, in de volgorde waarin alles op elkaar bouwt, en elke stap
       leest af wat er al staat (dossier, voorstel, besluit, aanmelding);
     - de gids schrijft niets en noemt nooit wie zich aanmeldde;
     - als alles gedaan is, zegt hij dat en wijst hij nergens meer heen.
   De samenhang met de echte balie bewaken test/marketing-routes.test.js en de
   schermtoets. Draai: node --test test/marketing-start.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maakStart = require('../server/kern/marketing/start');

function wereld() {
  const z = { dossier: null, voorstellen: [], aangemeld: [], gevraagd: [] };
  const start = maakStart({
    dossier: { huidig: (c) => { z.gevraagd.push(c); return c === 'ZAAK' ? z.dossier : null; } },
    balie: { lijst: (c) => ({ ok: true, voorstellen: c === 'ZAAK' ? z.voorstellen : [] }) },
    aanmelding: { aangemeld: (c) => (c === 'ZAAK' ? z.aangemeld : []) }
  });
  return { z, start };
}

const gedaan = (st) => st.stappen.filter((s) => s.klaar).map((s) => s.id);

test('1. een nieuwe zaak: vier stappen, niets gedaan, en de eerste wijst naar het merkdossier', () => {
  const { start } = wereld();
  const st = start.stand('ZAAK');
  assert.deepEqual(st.stappen.map((s) => s.id), ['dossier', 'voorstel', 'besluit', 'aanmelding']);
  assert.deepEqual(st.stappen.map((s) => s.naar), ['dossierSectie', 'agentSectie', 'balieSectie', 'studioSectie']);
  assert.deepEqual(gedaan(st), []);
  assert.equal(st.klaar, false);
  assert.equal(st.volgende, 'dossier');
  for (const s of st.stappen) assert.ok(s.titel.length > 10 && s.uitleg.length > 20);
});

test('2. elke stap leest af wat er staat, in volgorde', () => {
  const { z, start } = wereld();
  z.dossier = { versie: 1 };
  assert.deepEqual(gedaan(start.stand('ZAAK')), ['dossier']);
  assert.equal(start.stand('ZAAK').volgende, 'voorstel');
  z.voorstellen = [{ id: 'a', status: 'wacht' }];
  assert.deepEqual(gedaan(start.stand('ZAAK')), ['dossier', 'voorstel']);
  assert.equal(start.stand('ZAAK').volgende, 'besluit', 'een wachtend voorstel is nog geen besluit');
  z.voorstellen = [{ id: 'b', status: 'wacht' }, { id: 'a', status: 'afgewezen' }];
  assert.deepEqual(gedaan(start.stand('ZAAK')), ['dossier', 'voorstel', 'besluit'], 'afwijzen is ook een besluit');
  assert.equal(start.stand('ZAAK').volgende, 'aanmelding');
});

test('3. een stap later kan gedaan zijn terwijl een eerdere nog openstaat; de gids wijst naar de eerste open stap', () => {
  const { z, start } = wereld();
  z.aangemeld = ['ZILVEREN-REIGER'];
  const st = start.stand('ZAAK');
  assert.deepEqual(gedaan(st), ['aanmelding']);
  assert.equal(st.volgende, 'dossier');
  assert.equal(st.klaar, false);
});

test('4. alles gedaan: klaar, nergens meer heen, en geen naam van wie zich aanmeldde', () => {
  const { z, start } = wereld();
  z.dossier = { versie: 3 };
  z.voorstellen = [{ id: 'a', status: 'goedgekeurd' }];
  z.aangemeld = ['ZILVEREN-REIGER', 'STILLE-OTTER'];
  const st = start.stand('ZAAK');
  assert.equal(st.klaar, true);
  assert.equal(st.volgende, null);
  assert.equal(st.stappen.every((s) => s.klaar), true);
  const tekst = JSON.stringify(st);
  assert.equal(tekst.includes('ZILVEREN-REIGER') || tekst.includes('STILLE-OTTER'), false);
});

test('5. per zaak, en zonder aanmeldmodule telt de laatste stap als nog te doen', () => {
  const { z, start } = wereld();
  z.dossier = { versie: 1 };
  assert.deepEqual(gedaan(start.stand('ANDER')), []);
  const zonder = maakStart({ dossier: { huidig: () => ({ versie: 1 }) },
    balie: { lijst: () => ({ voorstellen: [{ status: 'goedgekeurd' }] }) } }).stand('X');
  assert.equal(zonder.volgende, 'aanmelding');
  const leeg = maakStart({ dossier: { huidig: () => null }, balie: { lijst: () => ({}) } }).stand('X');
  assert.equal(leeg.volgende, 'dossier');
});
