/* RTG School: officiele eisen, de kwalificatieproef (SCHOOL.md par. 19).

   De eis van de opdracht: een afgebakend officieel onderdeel uit een
   geverifieerde bron, en dan de hele keten -- eis, leerdoel, les van RTG, les
   van een docent, materiaal van buiten, oefening, toets, oordeel van een mens,
   leerbewijs. Daarna halen we steeds EEN schakel weg en moet precies die
   ontbreken; en we proberen een nieuwe uitgave, een ingetrokken recht, een
   schooloverstap en een stroomstoring.
   Draai los: node --test test/schoolofficieel.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop, stopHard } = require('./helper');
const { UITGAVEN, KOPPELING, juridischVan, uitgaveVoor, eisGrondslag, verschil } = require('../server/kern/leerstof-officieel');
const { officieel: naast, uitgaveRaakt } = require('../server/kern/leerplan-officieel');
const { keur } = require('../server/kern/leerplan');
const { gebruikDicht } = require('../server/kern/lesroute');

/* Deze proef loopt over de reeks uit 2006, die een school tot 2031 mag gebruiken.
   De reeks van 2026 heeft haar eigen toets (test/wiskunde2026.test.js). */
const U = UITGAVEN.find(u => u.id === 'nl-po-rekenen@slo-2026.7');
const officieel = (klassen, dag, u) => naast(klassen, dag, u || U);
const DOEL = 'rekenen.g3.optellen-tot-20', EIS = 'PO Kerndoel 27';
const JAAR = ['rekenen.g3.optellen-tot-20', 'rekenen.g3.aftrekken-tot-20'];   // kerndoel 27 in groep 3
const DAG = '2026-12-28';
const recht = (x) => Object.assign({ grond: 'licentie', houder: 'Uitgeverij Proef', tot: '2027-07-31' }, x);
const vol = () => ({ fase: 'po-g3', modules: [{ id: 'm', titel: 'Les', zichtbaar: true, stukken: JAAR.map(ref => ({ soort: 'doel', ref, titel: ref })) }],
  opdrachten: JAAR.map(doel => ({ id: 'o-' + doel, titel: 'Werk', doel })), toetsen: [{ id: 't', naam: 'SO', doelen: JAAR.slice() }] });
const eis = (uit, code) => uit.eisen.find(e => e.code === (code || EIS));

/* ---------- de bron ---------- */
test('de uitgave is herleidbaar en compleet, en zegt niet meer dan de bron', () => {
  assert.deepEqual(U.eisen.map(e => Number(e.code.slice(-2))), [23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33]);
  assert.match(U.vastlegging, /^[0-9a-f]{40}$/); assert.match(U.gepubliceerd, DAGVORM);
  assert.equal(new Set(U.eisen.map(e => e.id)).size, 11);
  const j = juridischVan(U);
  assert.deepEqual([j.status, j.sinds, j.verplichtVanaf], ['overgang', '2006', null]); assert.match(j.bron, /^https:\/\/www\.slo\.nl\//);
  assert.equal(KOPPELING.stand, 'voorstel', 'pas een vakspecialist maakt hier meer van');
  assert.deepEqual(U.eisen.filter(e => !(e.id in KOPPELING.doelen)), [], 'elke eis is bekeken, ook als er geen leerdoel voor is');
});
const DAGVORM = /^\d{4}-\d{2}-\d{2}$/;

/* ---------- elk gat apart ---------- */
test('haal een les, oefening of toets weg en precies die schakel ontbreekt', () => {
  assert.equal(eis(officieel([vol()], DAG)).stand, 'aangeboden');
  for (const doel of JAAR) {
    const proef = (weg) => { const k = vol(); weg(k); return eis(officieel([k], DAG)).doelen.filter(d => d.mist.length).map(d => [d.id, d.mist]); };
    assert.deepEqual(proef(k => { k.modules[0].stukken = k.modules[0].stukken.filter(s => s.ref !== doel); }), [[doel, ['les']]]);
    assert.deepEqual(proef(k => { k.opdrachten = k.opdrachten.filter(o => o.doel !== doel); }), [[doel, ['oefening']]]);
    assert.deepEqual(proef(k => { k.toetsen[0].doelen = k.toetsen[0].doelen.filter(d => d !== doel); }), [[doel, ['toets']]]);
  }
});

test('waar RTG geen leerdoel voor heeft, staat als gat en nooit als aangeboden', () => {
  assert.deepEqual(U.eisen.filter(e => !KOPPELING.doelen[e.id].length).map(e => e.code), [], 'elk kerndoel heeft minstens een leerdoel');
  // nu overal een leerdoel is, halen we er een weg om het gat te zien
  const id = U.eisen.find(e => e.code === 'PO Kerndoel 30').id, bewaar = KOPPELING.doelen[id];
  KOPPELING.doelen[id] = [];
  try { assert.equal(eis(officieel([vol()], DAG), 'PO Kerndoel 30').stand, 'geen-leerdoel'); } finally { KOPPELING.doelen[id] = bewaar; }
  const uit = officieel([vol()], DAG);
  for (const code of ['PO Kerndoel 23', 'PO Kerndoel 30', 'PO Kerndoel 31']) assert.equal(eis(uit, code).stand, 'ander-jaar', 'een leerdoel is nog geen aanbod');
  assert.equal(eis(uit, 'PO Kerndoel 24').stand, 'ander-jaar');
  assert.ok(uit.nietVastgesteld.some(x => /wet/.test(x))); assert.ok(!JSON.stringify(uit).includes('%'));
  assert.ok(officieel([{ fase: 'havo' }], DAG).error); assert.ok(officieel([], DAG).error);
  // de hele school telt haar klassen samen
  const g8 = { fase: 'po-g8', modules: [{ id: 'x', titel: 'G8', zichtbaar: true, stukken: [{ soort: 'doel', ref: 'rekenen.g8.verhoudingen-procent' }] }] };
  assert.equal(eis(officieel([vol(), g8], DAG), 'PO Kerndoel 24').stand, 'toets-ontbreekt');
});

/* ---------- een nieuwe uitgave (verzonnen, alleen voor deze toets) ---------- */
test('een nieuwe uitgave wijst de geraakte activiteiten aan en laat de oude staan', () => {
  const oud = JSON.stringify(U), nieuw = JSON.parse(oud);
  nieuw.id = 'proef@nieuw';
  nieuw.eisen.find(e => e.code === EIS).tekst += ' (gewijzigd voor deze proef)';
  nieuw.eisen.push({ id: 'proef-eis', code: 'Proef 99', kort: 'Proef', tekst: 'Proef', domein: 'Proef' });
  nieuw.eisen = nieuw.eisen.filter(e => e.code !== 'PO Kerndoel 33');
  const uit = uitgaveRaakt([vol()], U, nieuw, DAG);
  assert.deepEqual([uit.nieuw, uit.gewijzigd, uit.vervallen], [['Proef 99'], [EIS], ['PO Kerndoel 33']]);
  assert.deepEqual([...new Set(uit.nakijken.map(s => s.soort))].sort(), ['les', 'opdracht', 'toets']);
  assert.ok(uit.nakijken.every(s => s.eis === EIS));
  assert.equal(officieel([vol()], DAG, nieuw).juridisch.status, null, 'een nieuwe uitgave erft de status niet');
  assert.equal(eis(officieel([vol()], DAG, nieuw), 'Proef 99').stand, 'niet-bekeken', 'een nieuwe eis is nooit stil in orde');
  assert.equal(verschil(U, U).gewijzigd.length, 0); assert.equal(JSON.stringify(U), oud);
  const hernummerd = JSON.parse(oud); hernummerd.eisen[0].code = 'PO Kerndoel 1';
  assert.deepEqual(verschil(U, hernummerd).nieuw, [], 'een hernummerde eis is dezelfde eis');
});

test('overgaan naar de nieuwe reeks: wat kan mee, wat past nergens en wat ontbreekt', () => {
  const kijk = (k, keuze) => naast([k], DAG, null, Object.assign({ vak: 'rekenen' }, keuze));
  const k = vol(); k.naam = '3A';
  k.modules.push({ id: 'c', titel: 'Concept', zichtbaar: false, stukken: [{ soort: 'doel', ref: DOEL, titel: 'x' }] });
  k.opdrachten.push({ id: 'los', titel: 'Zonder doel', doel: null });
  const o = kijk(k, { uitgave: U.id }).overstap;
  assert.equal(kijk(k).overstap, null, 'wie de nieuwste reeks bekijkt, hoeft nergens heen');
  assert.deepEqual(o.mee.map(x => x.titel).sort(), ['Les', 'SO', 'Werk', 'Werk'], 'een les staat er een keer, een concept niet');
  assert.ok(o.mee.every(x => x.klas === '3A' && x.eisen.length && x.eisen.every(c => /^\d\d[AB]$/.test(c) || /1[0-8]/.test(c))));
  assert.ok(o.open.length > 0 && o.open.every(e => !['aangeboden', 'voor-school', 'ander-jaar'].includes(e.stand)));
  // een leerdoel dat in de nieuwe reeks nergens bij hoort, wordt gemeld en niet verzwegen
  const { overstapNaar } = require('../server/kern/leerplan-overstap');
  const leeg = { id: 'proef', eisen: [] };
  const los = overstapNaar([k], DAG, U, leeg, { eisen: [] });
  assert.equal(los.mee.length, 0); assert.equal(los.los.length, 4); assert.ok(los.los.every(x => x.zonder.length));
});

test('een recht dat afloopt of wordt ingetrokken sluit het stuk en telt niet meer mee', () => {
  const k = (g) => { const x = vol(); x.modules[0].stukken = [{ soort: 'link', titel: 'Boek', url: 'https://voorbeeld.nl/', doel: DOEL, gebruik: recht(g) }]; return x; };
  assert.equal(gebruikDicht({ gebruik: recht({ tot: DAG }) }, DAG), null, 'de laatste dag mag nog');
  const les = (x) => eis(officieel([x], DAG)).doelen.find(d => d.id === DOEL);
  assert.equal(les(k({})).materiaal.extern, 1);
  for (const g of [{ tot: '2026-12-27' }, { ingetrokken: true }]) {
    assert.deepEqual(les(k(g)).mist, ['les']);
    assert.equal(officieel([k(g)], DAG).vervallen.length, 1);
    assert.ok(keur(k(g), [DOEL], DAG).nietGetoetst.every(d => d.id !== DOEL));
  }
});

/* ---------- de hele keten, via de echte routes ---------- */
test('van officiele eis tot leerbewijs, en daarna overstap en uitval', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-officieel-')), env = { SMTP_URL: '', RTG_DATA_DIR: TMP };
  let srv = await startServer({ env });
  const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (pad, body, tok) => { const r = await post(pad, body, tok); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body)); return r.body; };
  try {
    const kantoor = (await goed('/api/office/login', { code: 'RTG-OFFICE' })).token;
    const school = async (naam) => {
      const s = await goed('/api/foundation/school/school/maak', { naam, plaats: 'Zwolle' });
      await goed('/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' }, kantoor);
      const p = await goed('/api/foundation/school/personeel/aanmeld', { schoolCode: s.schoolCode, naam: 'Juf ' + naam, rol: 'leraar' });
      await goed('/api/foundation/school/personeel/besluit', { schoolCode: s.schoolCode, beheerToken: s.beheerToken, personeelId: p.personeelId, akkoord: true });
      const k = await goed('/api/foundation/school/leraar/klas/maak', { schoolCode: s.schoolCode, personeelToken: p.personeelToken, naam: '3A', trap: 'po', fase: 'po-g3' });
      return { s, p, wie: { klasCode: k.code, personeelToken: p.personeelToken } };
    };
    const A = await school('De Linde'), B = await school('De Beuk');
    const g = await goed('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Aya', naam: 'Ouder', pin: '1234' });
    const kind = (await goed('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Aya', rol: 'kind', groep: 'kind', geboortedatum: '2018-03-04' })).profiel;
    const token = (await goed('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kind.id })).token;
    const ik = { code: g.code, token, klasCode: A.wie.klasCode }, sleutel = g.code + ':' + kind.id;
    await goed('/api/foundation/school/koppel', ik);
    const kl = (pad, body) => goed(pad, Object.assign({}, A.wie, body));
    const stand = async () => eis(await kl('/api/foundation/school/leerplan/officieel', { uitgave: U.id })).doelen.find(d => d.id === DOEL);
    assert.deepEqual((await stand()).mist, ['les', 'oefening', 'toets']);

    // drie soorten lesmateriaal bij hetzelfde leerdoel
    const link = { soort: 'link', titel: 'Hoofdstuk 3', url: 'https://voorbeeld.nl/h3', doel: DOEL };
    const zonder = await post('/api/foundation/school/module/maak', Object.assign({ titel: 'X', stukken: [link] }, A.wie));
    assert.equal(zonder.status, 400, 'materiaal van buiten telt niet mee zonder grond');
    for (const fout of [{ grond: 'zomaar' }, { houder: '' }, { tot: '' }])
      assert.equal((await post('/api/foundation/school/module/maak', Object.assign({ titel: 'X', stukken: [Object.assign({ gebruik: recht(fout) }, link)] }, A.wie))).status, 400);
    const m = (await kl('/api/foundation/school/module/maak', { titel: 'Optellen', zichtbaar: true, stukken: [{ soort: 'doel', ref: DOEL },
      { soort: 'uitleg', titel: 'Zo doe ik het', tekst: 'Eerst naar de tien.', doel: DOEL }, Object.assign({ gebruik: recht() }, link)] })).module;
    assert.deepEqual((await stand()).materiaal, { rtg: 1, docent: 1, extern: 1 });
    await kl('/api/foundation/school/opdracht/maak', { titel: 'Sommen', uitleg: 'Maak ze.', doel: DOEL });
    const t = (await kl('/api/foundation/school/toets/maak', { soort: 'so', naam: 'SO', doelen: [DOEL], perDoel: 2 })).toets;
    assert.deepEqual((await stand()).mist, []);

    // de leerling maakt de toets, een mens stelt het cijfer vast, en dat wordt bewijs
    let r = await goed('/api/foundation/school/toets/start', Object.assign({ toetsId: t.id }, ik));
    for (let i = 0; i < 2; i++) {
      const [x, y] = String(r.vraag.v || r.vraag).match(/\d+/g).map(Number);
      r = await goed('/api/foundation/school/toets/antwoord', Object.assign({ toetsId: t.id, antwoord: String(x + y) }, ik));
    }
    const c = (await kl('/api/foundation/school/toets/cijfer', { toetsId: t.id, leerling: sleutel, cijfer: 9 })).cijfer;
    assert.deepEqual(c.grondslag, { uitgave: 'nl-po-rekenen@slo-2026-07', eisen: ['PO Kerndoel 10A'], koppeling: 'voorstel', ook: [{ uitgave: U.id, eisen: [EIS] }] });
    const bewijs = () => goed('/api/rtf/leerling/bewijs', { code: g.code, token, doel: DOEL }, token); // het kind zelf; een leraar ziet het bewijs niet
    const mijn = JSON.stringify(await bewijs());
    assert.ok(mijn.includes(U.id), 'het leerbewijs noemt de uitgave: ' + mijn);

    // het recht wordt ingetrokken: dicht voor het kind, weg uit het aanbod, de rest blijft
    const stukken = m.stukken.map(s => s.gebruik ? Object.assign({}, s, { gebruik: Object.assign({}, s.gebruik, { ingetrokken: true }) }) : s);
    await kl('/api/foundation/school/module/zet', { moduleId: m.id, titel: m.titel, zichtbaar: true, stukken });
    assert.deepEqual((await stand()).materiaal, { rtg: 1, docent: 1, extern: 0 });
    const gezien = (await goed('/api/foundation/school/module/mijn', ik)).modules[0].stukken.find(s => s.soort === 'link');
    assert.equal(gezien.url, null); assert.match(gezien.dicht, /ingetrokken/);
    assert.equal((await post('/api/foundation/school/module/stuk-af', Object.assign({ moduleId: m.id, stukId: gezien.id }, ik))).status, 410);

    // de directie ziet de hele school; een andere school of een leraar niet
    const dir = { schoolCode: A.s.schoolCode, beheerToken: A.s.beheerToken, uitgave: U.id };
    assert.equal(eis(await goed('/api/foundation/school/leerplan/school', dir)).stand, 'les-ontbreekt');
    assert.ok(!JSON.stringify(await goed('/api/foundation/school/leerplan/school', dir)).includes('Aya'));
    assert.equal((await post('/api/foundation/school/leerplan/school', { schoolCode: A.s.schoolCode, beheerToken: B.s.beheerToken })).status, 403);
    assert.equal((await post('/api/foundation/school/leerplan/school', { schoolCode: A.s.schoolCode, personeelToken: A.p.personeelToken })).status, 403);
    assert.equal((await post('/api/foundation/school/leerplan/officieel', { klasCode: A.wie.klasCode, personeelToken: B.p.personeelToken })).status, 403);

    // naar een andere school: het bewijs en zijn grondslag gaan met het kind mee
    await goed('/api/foundation/school/koppel', Object.assign({}, ik, { klasCode: B.wie.klasCode }));
    assert.ok(JSON.stringify(await bewijs()).includes(U.id));

    // stroomstoring: na de herstart staat alles er precies zo
    const voor = [await stand(), JSON.stringify(await bewijs())];
    await stopHard(srv.child);
    srv = await startServer({ env });
    assert.deepEqual([await stand(), JSON.stringify(await bewijs())], voor);
  } finally { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

test('een toets op een doel zonder officiele eis draagt geen verzonnen grondslag', () => {
  assert.equal(eisGrondslag(['rekenen.g8.kwadraten']), null);
  assert.notEqual(uitgaveVoor('po', 'rekenen').id, U.id, 'de nieuwste reeks gaat voor; de oude blijft bestaan');
});
