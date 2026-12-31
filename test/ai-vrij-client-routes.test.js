'use strict';

/* De servergrens is beslissend, maar het scherm mag in de harde stand geen
   foto uploaden of een vaste parser als een persoonlijk modelantwoord tonen.
   Deze toets houdt die twee zichtbare, client-side grenzen vast. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wortel = path.join(__dirname, '..');
const lees = bestand => fs.readFileSync(path.join(wortel, bestand), 'utf8');

test('Kijk houdt de foto lokaal en opent een handmatige beschrijfroute in de harde stand', async () => {
  const beurten = [], velden = [];
  const root = {
    RTGAIBeleid: Object.freeze({ aiVrij: true }),
    __handenvrijKamer: {
      vak: {}, lid: true,
      beurt: (wie, tekst) => { beurten.push({ wie, tekst }); return null; },
      zetVeld: tekst => velden.push(tekst)
    },
    RTGChatScherm: { greep: null }
  };
  let verzoeken = 0;
  vm.runInNewContext(lees('public/shared/handenvrij-oog.js'), {
    self: root,
    localStorage: { getItem() { return 'lidtoken'; } },
    fetch() { verzoeken++; return Promise.reject(new Error('een foto mag niet vertrekken')); },
    setInterval() { return 1; }, clearInterval() {}, document: {}
  }, { filename: 'handenvrij-oog.js' });

  await root.__handenvrijKamer.camera.kijk();
  assert.equal(verzoeken, 0, 'ook geen foto-ophaal- of kijkverzoek');
  assert.equal(beurten.length, 1);
  assert.match(beurten[0].tekst, /Handmatige route: Foto-beschrijfkaart/);
  assert.match(beurten[0].tekst, /foto op dit toestel/i);
  assert.deepEqual(velden, ['Ik zie: ']);
  const bron = lees('public/shared/handenvrij-oog.js');
  assert.match(bron, /magKijken \? 'Kijk' : 'Beschrijf'/,
    'de knop belooft in strict niet dat Rahul een foto interpreteert');
});

test('Agenda labelt een regels- of handmatige route in plaats van een persoonlijk antwoord te veinzen', () => {
  const bron = lees('public/apps/agenda/app.js');
  assert.match(bron, /function handmatigePlanning\(d\)/);
  assert.match(bron, /d\.handmatig === true && d\.werkkaart/);
  assert.match(bron, /Handmatige route:/);
  assert.match(bron, /d\.ai === false && d\.modus === 'regels'/);
  assert.match(bron, /Regelroute:/);
  assert.match(bron, /var antwoord = planningTekst\(r\.body\);[\s\S]{0,160}meld\(antwoord\)/);
});

test('Vertaler toont woordenboek en handmatige terugval als herkomst, niet als modelvertaling', () => {
  const bron = lees('public/apps/vertaler/herkomst.js');
  const app = lees('public/apps/vertaler/app.js');
  assert.match(lees('public/apps/vertaler.html'), /herkomst\.js[\s\S]*vertaler\/app\.js/);
  assert.match(bron, /function handmatigeVertaling\(d\)/);
  assert.match(bron, /d\.handmatig === true && d\.werkkaart/);
  assert.match(bron, /Handmatige route:/);
  assert.match(bron, /d\.ai === false && d\.modus === 'woordenboek'/);
  assert.match(bron, /Vaste taalhulp:/);
  assert.match(app, /var herkomst = window\.RTGVertaalHerkomst\(r\.body\)/);
});

test('Rendez-vous en Geld tonen de handmatige of regelbron zichtbaar', () => {
  const rendezvous = lees('public/apps/rendezvous.html');
  assert.match(rendezvous, /r\.handmatig\?'Handmatige werkkaart\. ':'/,
    'een ontmoetingstekst zonder model krijgt een zichtbaar label');

  const geld = lees('public/apps/geld/overzichtb.js');
  assert.match(geld, /r\.ai === false && r\.modus === 'regels'/);
  assert.match(geld, /Regelberekening uit uw geldbeeld; geen model gebruikt\./);
});

test('Kantoren, Redactie en Werkplek labelen een handmatige of regelkaart zichtbaar', () => {
  const kantoren = lees('public/apps/kantoren.html');
  assert.match(kantoren, /function werkHerkomst\(meta\)/);
  assert.match(kantoren, /Regelkaart · geen model gebruikt\./);
  assert.match(kantoren, /Handmatige werkkaart · geen model gebruikt\./);
  assert.match(kantoren, /r\.handmatig\?'Handmatige regelkaart per bureau klaargezet\.'/);

  assert.match(lees('public/apps/redactiekantoor.html'), /redactiekantoor-scherm\.js/);
  const redactie = lees('public/apps/redactiekantoor-scherm.js');
  assert.match(redactie, /Maak een conceptkaart/);
  assert.match(redactie, /auteur:r\.handmatig\?'Handmatige conceptkaart':'AI-concept'/);
  assert.match(redactie, /Handmatige regelcontrole; geen model gebruikt\./);

  const werkplek = lees('public/apps/werkplek-bureaus/werkplek-bureaus-02.js');
  assert.match(werkplek, /Regelkaart; geen model gebruikt\./);
  assert.match(werkplek, /Handmatige werkkaart; geen model gebruikt\./);
});
