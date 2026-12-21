/* Het lokale model bij de afdelingen (server/kern/marketing/proza.js,
   MARKETING.md par. 6.6b). Deze toets houdt vast:
     - zonder model verandert er niets: de functie van de afdeling komt
       ongewijzigd en synchroon terug, en het model wordt niet gevraagd;
     - met een model worden alleen de NIEUWE proza-voorstellen herschreven, als
       aanpassing "door lokaal model"; een afboeking blijft zoals hij is;
     - het model ziet van de klant alleen het ene bericht waarop geantwoord wordt;
     - elk getal uit de opzet blijft staan, en een getal uit dat klantbericht
       mag terugkomen; anders houdt het voorstel zijn opzet, met de reden.
   Draai: node --test test/marketing-proza.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maakProza = require('../server/kern/marketing/proza');
const maakSchrijver = require('../server/kern/marketing/schrijver');
const V = require('../server/kern/marketing/vorm');

function wereld({ actief = true, antwoord } = {}) {
  const rij = [{ id: 'oud', soort: 'herinnering', status: 'wacht', concept: 'Oud voorstel 1.' }];
  const besluiten = [];
  const verzoeken = [];
  const balie = {
    lijst: () => ({ voorstellen: rij.slice().reverse() }),
    beslis: (code, b, door) => {
      besluiten.push({ code, ...b, door });
      const v = rij.find((x) => x.id === b.id);
      if (v && v.weiger) return { error: 'Voorstel niet gevonden.', status: 404 };
      v.concept = b.concept; v.aangepast = { door };
      return { ok: true, voorstel: v };
    }
  };
  const model = { messages: { async create(p) {
    verzoeken.push(p);
    return { content: [{ type: 'text', text: typeof antwoord === 'function' ? antwoord(p) : antwoord }] };
  } } };
  const schrijver = maakSchrijver({ model, toets: V.toets, aiVrij: () => false });
  const proza = maakProza({ balie, dossier: { huidig: () => ({ voice: { aanspreekvorm: 'u', nietWoorden: [] } }) }, schrijver, actief: () => actief });
  return { rij, besluiten, verzoeken, proza };
}

const HERINNERING = 'Beste klant, factuur 2026-014 van € 125,00 stond open tot 3 december. Wilt u er even naar kijken?';
const ANTWOORD = 'Dank voor uw bericht. Wij komen er vandaag op terug.';

function afdeling(rij) {
  return (code) => {
    rij.push({ id: 'h1', soort: 'herinnering', status: 'wacht', concept: HERINNERING });
    rij.push({ id: 'a1', soort: 'antwoord', status: 'wacht', concept: ANTWOORD, gastlijn: { vraag: 'Waar kan ik parkeren?\nMijn zoon is allergisch voor noten; kan dat bij tafel 4?' } });
    rij.push({ id: 'b1', soort: 'afboeking', status: 'wacht', concept: 'Betaling 77 koppelen aan factuur 2026-014.' });
    return { ok: true, gemaakt: 3, code };
  };
}

test('1. zonder model: dezelfde functie, synchroon, en het model wordt niet gevraagd', () => {
  const w = wereld({ actief: false, antwoord: 'x' });
  const r = w.proza.na(afdeling(w.rij))('ZAAK');
  assert.equal(typeof r.then, 'undefined', 'geen belofte zonder model');
  assert.deepEqual(r, { ok: true, gemaakt: 3, code: 'ZAAK' });
  assert.equal(w.verzoeken.length, 0);
  assert.equal(w.besluiten.length, 0);
});

test('2. met model: alleen de nieuwe proza-voorstellen, als aanpassing door het lokale model', async () => {
  const w = wereld({ antwoord: (p) => p.messages[0].content.includes('allergisch')
    ? 'Dank voor uw bericht over de notenallergie. Wij komen er vandaag op terug over tafel 4.'
    : 'Goedemiddag, factuur 2026-014 van € 125,00 stond open tot 3 december. Zou u ernaar willen kijken?' });
  const r = await w.proza.na(afdeling(w.rij))('ZAAK');
  assert.equal(r.gemaakt, 3);
  assert.deepEqual(r.model, { herschreven: 2, opzet: 0, redenen: [] });
  assert.deepEqual(w.besluiten.map((b) => [b.id, b.actie, b.door]).sort(), [['a1', 'aanpassen', 'lokaal model'], ['h1', 'aanpassen', 'lokaal model']]);
  assert.equal(w.rij.find((v) => v.id === 'b1').concept, 'Betaling 77 koppelen aan factuur 2026-014.', 'een afboeking is geen proza');
  assert.equal(w.rij.find((v) => v.id === 'oud').concept, 'Oud voorstel 1.', 'een ouder voorstel wordt niet aangeraakt');
  assert.equal(w.verzoeken.length, 2);
  assert.ok(w.verzoeken.every((p) => p.alleenLokaal === true));
});

test('3. het model ziet van de klant alleen het bericht waarop geantwoord wordt', async () => {
  const w = wereld({ antwoord: (p) => (p.messages[0].content.includes('allergisch') ? 'Dank, wij komen erop terug.' : HERINNERING) });
  await w.proza.na(afdeling(w.rij))('ZAAK');
  const metKlant = w.verzoeken.filter((p) => /Het bericht van de klant:/.test(p.messages[0].content));
  assert.equal(metKlant.length, 1, 'alleen het antwoord draagt een klantbericht');
  assert.match(metKlant[0].messages[0].content, /allergisch voor noten/);
  assert.doesNotMatch(metKlant[0].messages[0].content, /parkeren/, 'alleen het laatste bericht, niet de eerdere');
  assert.match(w.verzoeken[0].system + w.verzoeken[1].system, /Laat elk getal uit de opzet staan/);
});

test('3b. een Salon-reactie (besluit van 21 december): het model ziet die ene reactie en de eigen post, zonder spoedvlag', async () => {
  const w = wereld({ antwoord: 'Dank voor uw reactie. Wij zorgen ervoor.' });
  const r = await w.proza.na((code) => {
    w.rij.push({ id: 'r1', soort: 'reactie', status: 'wacht', concept: 'Dank voor uw reactie, Zilverreiger. Wij komen erop terug.',
      reactie: { id: 'p1:k1', klant: 'Zilverreiger', omschrijving: 'Spoed (allergie): Mijn dochter heeft een allergie voor schaaldieren.' } });
    return { ok: true, gemaakt: 1, code };
  }, { post: (code, id) => (code === 'ZAAK' && id === 'p1' ? 'Het wintermenu met kreeft staat klaar.' : null) })('ZAAK');
  assert.equal(r.model.herschreven, 1);
  const p = w.verzoeken[0].messages[0].content;
  assert.match(p, /Het bericht van de klant:[\s\S]*allergie voor schaaldieren/);
  assert.doesNotMatch(p, /Spoed \(/, 'de vlag van de balie is geen woord van de klant');
  assert.match(p, /De post van de zaak waaronder gereageerd werd:\nHet wintermenu met kreeft/, 'het model weet waarop gereageerd werd');
  assert.match(w.verzoeken[0].system, /Salon-post/);
  assert.equal(w.besluiten[0].door, 'lokaal model');
});

test('4. een getal uit de opzet weglaten of verzinnen: het voorstel houdt zijn opzet, met de reden', async () => {
  const w = wereld({ antwoord: (p) => (p.messages[0].content.includes('allergisch')
    ? 'Dank, wij komen erop terug met 10% korting.'
    : 'Goedemiddag, er staat nog een factuur van u open. Wilt u er even naar kijken?') });
  const r = await w.proza.na(afdeling(w.rij))('ZAAK');
  assert.deepEqual([r.model.herschreven, r.model.opzet], [0, 2]);
  assert.equal(w.besluiten.length, 0);
  assert.equal(w.rij.find((v) => v.id === 'h1').concept, HERINNERING);
  assert.ok(r.model.redenen.some((x) => /liet getallen uit de opzet weg: 2026, 014, 125, 00, 3/.test(x)));
  assert.ok(r.model.redenen.some((x) => /noemde getallen die u niet gaf: 10/.test(x)));
});

test('5. een fout van de afdeling komt ongewijzigd terug, zonder model', async () => {
  const w = wereld({ antwoord: 'x' });
  const fout = { error: 'Leg eerst het merkdossier vast.', status: 409 };
  assert.equal(await w.proza.na(() => fout)('ZAAK'), fout);
  assert.equal(await w.proza.na(() => null)('ZAAK'), null);
  assert.equal(w.verzoeken.length, 0);
});

test('6. weigert de balie de aanpassing, dan telt het voorstel als opzet met die reden', async () => {
  const w = wereld({ antwoord: 'Dank voor uw bericht. Wij komen er vandaag op terug.' });
  const fn = (code) => { w.rij.push({ id: 'a2', soort: 'antwoord', status: 'wacht', concept: ANTWOORD, weiger: true }); return { ok: true }; };
  const r = await w.proza.na(fn)('ZAAK');
  assert.deepEqual(r.model, { herschreven: 0, opzet: 1, redenen: ['Voorstel niet gevonden.'] });
  assert.deepEqual([...w.proza.PROZA].sort(), ['antwoord', 'herinnering', 'kickoff', 'opener', 'opvolging', 'reactie', 'update']);
  assert.equal(w.proza.DOOR, 'lokaal model');
});
