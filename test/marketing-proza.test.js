/* Het lokale model bij de afdelingen (server/kern/marketing/proza.js,
   MARKETING.md par. 6.6b). Deze toets houdt vast:
     - zonder model verandert er niets: de functie van de afdeling komt
       ongewijzigd en synchroon terug, en het model wordt niet gevraagd;
     - met een model worden alleen de NIEUWE proza-voorstellen herschreven, als
       aanpassing "door lokaal model"; een afboeking blijft zoals hij is;
     - het model ziet van de klant alleen het ene bericht waarop geantwoord wordt;
     - elk getal uit de opzet blijft staan, en een getal uit dat klantbericht
       mag terugkomen; anders houdt het voorstel zijn opzet, met de reden;
     - de voorstellen staan vast voordat het model begint, en wat een mens intussen
       aanpast of besluit blijft van hem (7-9, op de echte balie).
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
  const proza = maakProza({ balie, dossier: { huidig: () => ({ voice: { aanspreekvorm: 'u', nietWoorden: [] } }), bewaak: () => () => true }, schrijver, actief: () => actief });
  return { rij, besluiten, verzoeken, proza };
}

const HERINNERING = 'Beste klant, factuur 2026-014 van € 125,00 stond open tot 3 december. Wilt u er even naar kijken?';
const ANTWOORD = 'Dank voor uw bericht. Wij komen er vandaag op terug.';

function afdeling(rij) {
  return (code) => {
    rij.push({ id: 'h1', soort: 'herinnering', status: 'wacht', concept: HERINNERING });
    rij.push({ id: 'a1', soort: 'antwoord', uitgang: 'gastchat', status: 'wacht', concept: ANTWOORD, gastlijn: { vraag: 'Waar kan ik parkeren?\nMijn zoon is allergisch voor noten; kan dat bij tafel 4?' } });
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
  assert.deepEqual(r.model, { herschreven: 2, gelaten: 0, opzet: 0, redenen: [] });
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

test('3a. een mail of ticket is een bericht: het model ziet hem helemaal en niet alleen de groet eronder', async () => {
  for (const uitgang of ['postvak', 'teampost', 'tickets']) {
    const w = wereld({ antwoord: 'Dank voor uw bericht. Wij kijken het na.' });
    await w.proza.na((code) => {
      w.rij.push({ id: 'p1', soort: 'antwoord', uitgang, status: 'wacht', concept: ANTWOORD, gastlijn: { vraag: 'Goedemorgen,\n\nMijn factuur klopt niet: er staan twee flessen op.\n\nGroeten, Jan' } });
      return { ok: true, gemaakt: 1, code };
    })('ZAAK');
    assert.match(w.verzoeken[0].messages[0].content, /twee flessen[\s\S]*Groeten, Jan/, uitgang);
  }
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
  assert.deepEqual(r.model, { herschreven: 0, gelaten: 0, opzet: 1, redenen: ['Voorstel niet gevonden.'] });
  assert.deepEqual([...w.proza.PROZA].sort(), ['antwoord', 'herinnering', 'kickoff', 'opener', 'opvolging', 'reactie', 'update']);
  assert.equal(w.proza.DOOR, 'lokaal model');
});

/* ---- 7-9: de echte balie, in een echte eigen handeling (kern/eigenslot.js) ---- */
function echteBalie(tijdens) {
  const db = { writable: true, data: { suppliers: [{ code: 'ZAAK' }] } }, spoor = [], gevraagd = [];
  let lijnen = [];
  const slot = require('../server/kern/eigenslot')({ db, bakken: require('../server/kern/marketing/balie-plek').BAKKEN,
    bewerkCollectie: require('../server/db/collectie-bewerken')({ store: 'geheugen', db, save: () => {} }) });
  const model = { messages: { async create(p) {
    const n = gevraagd.push(p.messages[0].content);
    spoor.push('model ' + n);
    await tijdens(n, m);
    return { content: [{ type: 'text', text: 'Dank voor uw vraag. Wij zoeken het voor u uit.' }] };
  } } };
  let wacht = null;
  const m = require('../server/kern/marketing')({ db, save: () => {}, model, balieSlot: async (werk) => {
      const voor = JSON.stringify(db.data);
      const r = await slot(werk); spoor.push(JSON.stringify(db.data) === voor ? 'gelezen' : 'vast'); return r;
    },
    uitgangen: { gastchat: () => ({ ok: true, uitkomst: 'verstuurd' }), facturen: () => new Promise((r) => { wacht = r; }) },
    support: { gastchat: () => lijnen, postvak: () => [], tickets: () => [], team: () => [] }, finance: () => ({ open: [], bij: [], boekingen: new Set() }) });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'Gasten.', uitgangen: ['website', 'salon'] }, 'mgr');
  const vraag = (...wie) => { lijnen = wie.map((k) => ({ key: k, codenaam: k, afdeling: 'Team', vraag: 'Zitten er noten in de taart van ' + k + '?' })); return m.support.antwoordVoorstellen('ZAAK'); };
  const van = (gast) => m.balie.lijst('ZAAK').voorstellen.find((v) => v.gastlijn && v.gastlijn.gast === gast);
  const beslis = (v, actie, meer) => m.balie.beslis('ZAAK', { id: v.id, versie: v.versie, actie, ...meer }, 'Mevrouw Tan');
  return { db, m, spoor, gevraagd, vraag, van, beslis, klaar: (x) => wacht(x) };
}

test('7. alle voorstellen staan vast voordat het model begint, elke herschreven tekst in zijn eigen handeling', async () => {
  let toen = null;
  const w = echteBalie(async (n, m) => { if (n === 1) toen = m.balie.lijst('ZAAK').voorstellen.map((v) => [v.gastlijn.gast, v.versie, v.status]); });
  const r = await w.vraag('Een', 'Twee');
  assert.equal(r.gemaakt, 2);
  assert.deepEqual(toen, [['Twee', 1, 'wacht'], ['Een', 1, 'wacht']]);
  assert.deepEqual(w.spoor, ['vast', 'gelezen', 'model 1', 'gelezen', 'vast', 'gelezen', 'model 2', 'gelezen', 'vast']);
  assert.deepEqual(r.model, { herschreven: 2, gelaten: 0, opzet: 0, redenen: [] });
  assert.deepEqual(['Een', 'Twee'].map((g) => [w.van(g).versie, w.van(g).aangepast.door]), [[2, 'lokaal model'], [2, 'lokaal model']]);
  const j = w.m.balie.lijst('ZAAK').journaal;
  assert.deepEqual([j.regels, j.klopt], [5, true], 'dossier, twee voorstellen en twee aanpassingen, in een gave keten');
});

test('8. wat een mens intussen aanpast, afwijst of goedkeurt blijft van hem; het model krijgt het niet te zien', async () => {
  const w = echteBalie(async (n) => {
    if (n !== 1) return;
    assert.equal(w.beslis(w.van('Een'), 'aanpassen', { concept: 'Ja, met noten. Geef haar die niet.' }).ok, true);
    assert.equal(w.beslis(w.van('Twee'), 'afwijzen').ok, true);
    assert.equal(w.beslis(w.van('Drie'), 'goedkeuren').ok, true);
  });
  /* Het model begint bij het nieuwste, Vier; de andere drie zijn dan nog niet aan de beurt. */
  const r = await w.vraag('Een', 'Twee', 'Drie', 'Vier');
  assert.deepEqual(r.model, { herschreven: 1, gelaten: 3, opzet: 0, redenen: [] });
  assert.equal(w.van('Een').concept, 'Ja, met noten. Geef haar die niet.');
  assert.equal(w.van('Een').aangepast.door, 'Mevrouw Tan');
  assert.deepEqual([w.van('Twee').status, w.van('Drie').status, w.van('Drie').uitgevoerd], ['afgewezen', 'goedgekeurd', true]);
  assert.equal(w.gevraagd.length, 1);
  /* En het voorstel dat het model op dat moment zelf onder handen heeft. */
  const x = echteBalie(async () => { x.beslis(x.van('Een'), 'aanpassen', { concept: 'Mijn eigen zin.' }); });
  assert.deepEqual((await x.vraag('Een')).model, { herschreven: 0, gelaten: 1, opzet: 0, redenen: [] });
  assert.equal(x.van('Een').concept, 'Mijn eigen zin.');
});

test('9. een goedkeuring die op haar uitgang wacht, houdt haar uitkomst als het model intussen iets vastlegt', async () => {
  const w = echteBalie(async () => {});
  const f = w.m.balie.voorstel('ZAAK', { soort: 'afboeking', uitgang: 'facturen', concept: 'Koppelen.' }, 'mgr', { factuur: 'f1', nummer: '2026-1', boeking: 'b1' }).voorstel;
  assert.ok(f, 'het factuurvoorstel ligt er');
  const besluit = w.beslis(f, 'goedkeuren');
  assert.equal(typeof besluit.then, 'function', 'boeken wacht op de kluis');
  await w.vraag('Een');
  w.klaar({ ok: true, uitkomst: 'afgeboekt' });
  assert.equal((await besluit).voorstel.uitgevoerd, true);
  const nu = w.m.balie.lijst('ZAAK').voorstellen.find((v) => v.id === f.id);
  assert.deepEqual([nu.status, nu.uitgevoerd, nu.uitkomst], ['goedgekeurd', true, 'afgeboekt'], 'anders kon hij nog eens worden geboekt');
  assert.equal(w.beslis(nu, 'goedkeuren').status, 409);
});

for (const route of ['agent', 'proza', 'fallback']) test('verse broncommit weigert modelwerk bij een achterlopende dossiercache: ' + route, async () => {
  const db = { writable: true, data: {} }, opslag = { writable: true, data: {} };
  const kopie = x => JSON.parse(JSON.stringify(x));
  const save = () => { opslag.data = kopie(db.data); };
  const slot = require('../server/kern/eigenslot')({ db: opslag,
    bakken: require('../server/kern/marketing/balie-plek').BAKKEN,
    bewerkCollectie: require('../server/db/collectie-bewerken')({ store: 'geheugen', db: opslag, save() {} }) });
  let gevraagd = 0;
  const model = { messages: { async create() {
    gevraagd++;
    const bron = opslag.data.merkdossiers.ZAAK.versies.at(-1);
    bron.revisie = 'door-andere-worker-gewijzigd'; bron.publiek = 'Nieuw publiek';
    if (route === 'fallback') throw Error('modelstoring');
    return { content: [{ type: 'text', text: 'Dank voor uw vraag. Wij zoeken het voor u uit.' }] };
  } } };
  const m = require('../server/kern/marketing')({ db, save, model,
    balieSlot: async werk => {
      const uit = await slot(werk), cache = db.data.merkdossiers;
      db.data = kopie(opslag.data); db.data.merkdossiers = cache;
      return uit;
    }, support: { gastchat: () => [{ key: 'Gast', codenaam: 'Gast', afdeling: 'Team', vraag: 'Is er taart?' }],
      postvak: () => [], tickets: () => [], team: () => [] } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'Gasten', uitgangen: ['salon'] }, 'mgr');
  const bron = kopie(db.data.merkdossiers);
  const doe = () => route === 'proza' ? m.support.antwoordVoorstellen('ZAAK')
    : m.agents.schrijf('ZAAK', { agent: 'post', onderwerp: 'Vraag', kern: 'Wij zoeken het uit.' }, 'mgr');
  await assert.rejects(doe, { code: 'AI_BEVOEGDHEID_INGETROKKEN' });
  assert.equal(gevraagd, 1);
  assert.deepEqual(db.data.merkdossiers, bron, 'de aanroep had werkelijk een achterlopende cache');
  const rij = opslag.data.marketingbalie?.ZAAK || [];
  assert.equal(rij.length, route === 'proza' ? 1 : 0);
  assert.ok(rij.every(v => !v.aangepast), 'geen nieuwe modelafleiding bij de gewijzigde bron');
});
