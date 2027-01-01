'use strict';

/* De browser is een eigen AI-ingang: SpeechRecognition kan buiten de eigen
   server door de browserleverancier verwerkt worden. Deze toets bewijst de
   harde grens op twee gedeelde paden én bewaakt dat iedere losse aanroeper
   dezelfde serverpolicy leest. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wortel = path.join(__dirname, '..');
const lees = bestand => fs.readFileSync(path.join(wortel, bestand), 'utf8');
const { browserBeleid, scriptInhoud, script } = require('../server/middleware/ai-browser-beleid');
const { kopinjecties } = require('../server/middleware/kopinjectie');

test('de server levert een onvervalste browserpolicy vóór de appscripts', () => {
  assert.deepEqual(browserBeleid({ RTG_AI_UIT: '1' }), {
    versie: 1, aiVrij: true, browserSpraakherkenning: false,
    browserSpraaksynthese: false, browserToestelModellen: false
  });
  assert.deepEqual(browserBeleid({}), {
    versie: 1, aiVrij: false, browserSpraakherkenning: true,
    browserSpraaksynthese: true, browserToestelModellen: true
  });
  assert.match(script('bewijs', { RTG_AI_UIT: '1' }), /RTGAIBeleid=Object\.freeze\(\{"versie":1,"aiVrij":true,"browserSpraakherkenning":false,"browserSpraaksynthese":false,"browserToestelModellen":false}\)/);

  const html = kopinjecties('<html><head></head><body></body></html>', 'bewijs', { headers: {} },
    { setHeader() {} }, false, { RTG_AI_UIT: '1' });
  const stijl = html.indexOf('createElement.bind');
  const beleid = html.indexOf('window.RTGAIBeleid');
  const melder = html.indexOf('/shared/foutmelder.js');
  assert.ok(stijl >= 0 && beleid > stijl && melder > beleid,
    'de policy staat na de stijlstempel en vóór ieder gedeeld appscript');
});

test('de audit gebruikt dezelfde uitvoerbare, onveranderlijke browserpolicy als de HTTP-kop', () => {
  for (const RTG_AI_UIT of ['0', '1']) {
    const env = { RTG_AI_UIT }, inhoud = scriptInhoud(env), window = {};
    vm.runInNewContext(inhoud, { window });
    assert.equal(window.RTGAIBeleid.aiVrij, RTG_AI_UIT === '1');
    assert.equal(Object.isFrozen(window.RTGAIBeleid), true);
    assert.equal(script('bewijs', env), '<script nonce="bewijs">' + inhoud + '</script>');
    assert.equal(Reflect.set(window.RTGAIBeleid, 'aiVrij', RTG_AI_UIT !== '1'), false);
  }
});

test('de centrale spraakknop start geen browserherkenner in de harde uit-stand', () => {
  let starts = 0, ontvangen = 0;
  class Herkenner {
    addEventListener() {}
    start() { starts++; }
  }
  const events = {}, knop = {
    innerHTML: '', hidden: false,
    classList: { add() {} },
    setAttribute() {},
    addEventListener(naam, fn) { events[naam] = fn; }
  };
  const document = {
    documentElement: { lang: 'nl', hasAttribute() { return true; } },
    getElementById() { return null; }, createElement() { return {}; }, head: { appendChild() {} }
  };
  const window = {
    document, SpeechRecognition: Herkenner,
    RTGAIBeleid: Object.freeze({ aiVrij: true, browserSpraakherkenning: false })
  };
  vm.runInNewContext(lees('public/shared/spraak.js'), { window, document });
  window.Spraak.koppel(knop, { opTekst() { ontvangen++; } });

  assert.equal(knop.hidden, true, 'de microfoonknop verdwijnt; de veldinvoer van de host blijft staan');
  assert.equal(Object.keys(events).length, 0, 'er is geen klikpad dat alsnog een herkenner kan maken');
  assert.equal(starts, 0);
  assert.equal(ontvangen, 0);
});

test('een ontbrekende browserpolicy valt dicht, ook als de nonce-laag bewust uit staat', () => {
  let starts = 0;
  class Herkenner { start() { starts++; } }
  const knop = {
    innerHTML: '', hidden: false, classList: { add() {} }, setAttribute() {},
    addEventListener() { throw new Error('zonder expliciete policy mag geen klikpad worden gekoppeld'); }
  };
  const document = {
    documentElement: { lang: 'nl', hasAttribute() { return true; } },
    getElementById() { return null; }, createElement() { return {}; }, head: { appendChild() {} }
  };
  const window = { document, SpeechRecognition: Herkenner };
  vm.runInNewContext(lees('public/shared/spraak.js'), { window, document });
  window.Spraak.koppel(knop, { opTekst() {} });
  assert.equal(knop.hidden, true);
  assert.equal(starts, 0);
});

test('handsfree houdt zijn tekstbaan heel en start geen herkenner in de harde uit-stand', () => {
  let starts = 0, synthesestappen = 0;
  class Herkenner { start() { starts++; } }
  const veld = { value: 'bestaande handmatige tekst' };
  const knop = { hidden: true };
  const synthese = { cancel() { synthesestappen++; }, speak() { synthesestappen++; } };
  const kamer = {
    knop,
    doe() {},
    zetVeld(tekst) { veld.value = String(tekst); }
  };
  const document = { documentElement: { lang: 'nl' }, hidden: false, addEventListener() {} };
  const root = {
    document,
    Handenvrij: { gericht() { return null; } },
    __handenvrijKamer: kamer,
    SpeechRecognition: Herkenner,
    speechSynthesis: synthese,
    RTGAIBeleid: Object.freeze({ aiVrij: true, browserSpraakherkenning: false, browserSpraaksynthese: false })
  };
  vm.runInNewContext(lees('public/shared/handenvrij-mond.js'), {
    self: root, document, setTimeout() {}, speechSynthesis: synthese,
    SpeechSynthesisUtterance: function Uitspraak() {}
  });

  assert.equal(knop.hidden, true, 'de mondknop blijft weg');
  assert.equal(starts, 0, 'zelfs een bewaarde mondstand bereikt .start() niet');
  kamer.spreek('dit mag geen browserstem starten');
  assert.equal(synthesestappen, 0, 'strikt beleid start ook geen browserstem');
  kamer.zetVeld('ik kan dit typen');
  assert.equal(veld.value, 'ik kan dit typen', 'de handmatige tekstbaan blijft bruikbaar');
});

test('handsfree spreekt alleen bij een expliciet toegestane browserpolicy', () => {
  let gewist = 0, gesproken = 0;
  const synthese = { cancel() { gewist++; }, speak() { gesproken++; } };
  const kamer = { knop: { hidden: true }, doe() {} };
  const document = { documentElement: { lang: 'nl' }, hidden: false, addEventListener() {} };
  const root = {
    document, Handenvrij: { gericht() { return null; } }, __handenvrijKamer: kamer,
    speechSynthesis: synthese,
    RTGAIBeleid: Object.freeze({ aiVrij: false, browserSpraakherkenning: false, browserSpraaksynthese: true })
  };
  vm.runInNewContext(lees('public/shared/handenvrij-mond.js'), {
    self: root, document, setTimeout() {}, speechSynthesis: synthese,
    SpeechSynthesisUtterance: function Uitspraak(tekst) { this.tekst = tekst; }
  });
  kamer.spreek('Alleen na expliciet toegestaan beleid.');
  assert.equal(gewist, 1);
  assert.equal(gesproken, 1);
});

test('elke rechtstreekse browserherkenner leest dezelfde harde policy', () => {
  for (const bestand of [
    'public/apps/memo/app.js',
    'public/apps/navigatie-bediening.js',
    'public/apps/vertaler/app.js',
    'public/shared/i18n/i18n-01.js',
    'public/shared/i18n/i18n-03.js'
  ]) {
    const bron = lees(bestand);
    assert.match(bron, /RTGAIBeleid[\s\S]{0,140}browserSpraakherkenning/,
      bestand + ' mag de browserherkenner niet buiten de harde policy om benaderen');
  }
});

test('elke browser-spraaksynthese leest dezelfde harde policy', () => {
  for (const bestand of [
    'public/shared/handenvrij-mond.js',
    'public/apps/vertaler/app.js',
    'public/apps/chauffeur.js',
    'public/apps/flits-voorzijde.js'
  ]) {
    const bron = lees(bestand);
    assert.match(bron, /RTGAIBeleid[\s\S]{0,140}browserSpraaksynthese/,
      bestand + ' mag browser-TTS niet buiten de harde policy om benaderen');
  }
});
