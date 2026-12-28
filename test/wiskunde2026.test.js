/* Rekenen en wiskunde voor de basisschool: de kerndoelen van 2026 naast die van
   2006, de twaalf leerdoelen die erbij kwamen (kern/leerstof-data/rekenen-denken*.js
   en rekenen-maken.js) en de keten van eis tot leerbewijs.

   De antwoorden worden uit de VRAAG nagerekend en niet uit de generator.
   Draai los: node --test test/wiskunde2026.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop } = require('./helper');
const { opgave } = require('../server/kern/leerstof-gen');
const { DOELEN } = require('../server/kern/leerstof');
const { oefenbaar } = require('../server/kern/leerstof-fabric');
const { taallast } = require('../server/kern/toetsbouw');
const { UITGAVEN, uitgaveVoor, uitgavenVoor, rtgDoelen, voorSchool, juridischVan, eisGrondslag } = require('../server/kern/leerstof-officieel');
const { officieel } = require('../server/kern/leerplan-officieel');

const R = (rij) => rij.split(' ').map(x => 'rekenen.' + x);
const ZEVEN = R('g5.patronen g6.ruimte g6.algoritmes g6.meetinstrumenten g7.modellen g8.snelheid-geheugen g8.grafiek-nieuws');
const VIJF = R('g5.bouwen g6.laat-zien g7.puzzel g7.stappenplan g8.onderzoek');
const OUD = 'nl-po-rekenen@slo-2026.7', NIEUW = 'nl-po-rekenen@slo-2026-07';

const LICHAAM = { kubus: [6, 12, 8], balk: [6, 12, 8], 'piramide met een vierkant als bodem': [5, 8, 5], 'piramide met een driehoek als bodem': [4, 6, 4] };
const WIND = ['noorden', 'oosten', 'zuiden', 'westen'], PIJL = ['boven', 'rechts', 'beneden', 'links'];
const DUUR = { 'een kwartier': 15, 'een half uur': 30, 'anderhalf uur': 90, '2 uur': 120 };
const MAAT = { kB: 1, MB: 1e3, GB: 1e6, TB: 1e9 };
const getallen = (t) => t.match(/\d+/g).map(Number);
const uitKeuze = (patroon) => (m, o) => { const raak = o.opties.filter(x => patroon.test(x)); assert.equal(raak.length, 1, 'precies een goed antwoord: ' + JSON.stringify(o)); return raak[0]; };
const tabel = (rijen) => (m, o) => { const raak = rijen.find(x => x[0].test(o.v)); assert.ok(raak, o.v); return raak[1]; };
const ronde = (rij) => { const x = rij.slice(); for (let i = 1; i < x.length; i++) if (x[i - 1] > x[i]) x.splice(i - 1, 2, x[i], x[i - 1]); return x.join(', '); };

/* [vorm, patroon, antwoord]: de volgorde is die van `vormen` bij het leerdoel. */
const NAREKENEN = {
  [ZEVEN[0]]: [
    [0, /^Welk getal komt hierna: (.*)\?$/, m => { const g = getallen(m[1]); assert.equal(new Set(g.slice(1).map((x, i) => x - g[i])).size, 1); return g[3] + g[1] - g[0]; }],
    [1, /^Wat is de regel in deze rij: (.*)\?$/, m => { const g = getallen(m[1]), plus = g[1] - g[0]; return g[2] - g[1] === plus ? 'steeds + ' + plus : (assert.ok(g.every((x, i) => !i || x === 2 * g[i - 1])), 'steeds x 2'); }],
    [2, /^Een rij gaat steeds zo verder: (.*)\. Welk figuur staat op plek (\d+)\?$/, m => { const f = m[1].split(', '), n = f.length / 2; assert.deepEqual(f.slice(0, n), f.slice(n)); let p = +m[2]; while (p > f.length) p -= n; return f[p - 1]; }],
    [3, /^Huren kost .* Hoeveel euro kost (\d) uur\?$/, (m, o) => { const g = getallen(o.v); assert.equal(g[3] - g[1], g[5] - g[3]); let e = g[5]; for (let u = 3; u < +m[1]; u++) e += g[3] - g[1]; return e; }]],
  [ZEVEN[1]]: [
    [0, /^Hoeveel (vlakken|ribben|hoekpunten) heeft een (.*)\?$/, m => { const [v, r, h] = LICHAAM[m[2]]; assert.equal(v - r + h, 2); return { vlakken: v, ribben: r, hoekpunten: h }[m[1]]; }],
    [1, /^Van boven gezien .* blokken hoog\./, (m, o) => getallen(o.v).reduce((a, b) => a + b)],
    [2, /^Je loopt naar het (\S+), gaat (\S+) en daarna weer (\S+)\./, m => WIND[(WIND.indexOf(m[1]) + (m[2] === 'rechtsaf' ? 1 : 3) + (m[3] === 'rechtsaf' ? 1 : 3)) % 4]],
    [3, /^Een pijl wijst naar (\S+)\. Waar wijst hij heen na een (kwart|halve) slag( linksom| rechtsom)?\?$/, m => PIJL[(PIJL.indexOf(m[1]) + (m[2] === 'halve' ? 2 : m[3] === ' linksom' ? 3 : 1)) % 4]],
    [3, /^Een pijl wijst naar (\S+)\. Waar wijst hij heen in een spiegel die er rechtop naast staat/, m => ({ links: 'rechts', rechts: 'links' })[m[1]] || m[1]],
    [3, /^Een rechthoek van (\d+) bij (\d+) cm wordt (\d) keer/, m => m[1] * m[3] + ' bij ' + m[2] * m[3] + ' cm'],
    [4, /Hoeveel zie je/, tabel([[/naar een raam toe/, 'meer'], [/achteruit van een raam/, 'minder'], [/naar de muur toe/, 'minder'], [/van de muur weg/, 'meer']])]],
  [ZEVEN[2]]: [
    [0, /^Begin met (\d+) en doe: x 2, \+ (\d+), x 2\./, m => 4 * m[1] + 2 * m[2]],
    [1, /^Begin met (\d+) en tel er steeds (\d+) bij op tot je boven (\d+) bent/, m => { let x = +m[1]; while (x <= +m[3]) x += +m[2]; return x; }],
    [2, /Wat wordt (.*) na een ronde\?$/, m => ronde(getallen(m[1]))],
    [3, /^Iemand begint met (\d+), doet x 3 en dan - (\d+), en krijgt (\d+)\. Klopt dat\?$/, m => m[1] * 3 - m[2] === +m[3] ? 'ja' : 'nee, het is ' + (m[1] * 3 - m[2])]],
  [ZEVEN[3]]: [
    [0, /^Waarmee meet je het best /, tabel([[/klaslokaal/, 'met een rolmaat'], [/water/, 'met een maatbeker'], [/rennen/, 'met een stopwatch'], [/koorts/, 'met een thermometer'], [/paperclip/, 'met een liniaal'], [/meel/, 'met een keukenweegschaal']])],
    [1, /^Wat is een goede schatting voor /, tabel([[/deur/, '2 meter'], [/melk/, '1 liter'], [/appel/, '150 gram'], [/potlood/, '15 cm'], [/fiets/, '15 kilo'], [/klaslokaal/, '22 graden']])],
    [2, /liniaal van (\d+) cm tot (\d+) cm/, m => m[2] - m[1] + ' cm'],
    [2, /^Een lege kom weegt (\d+) gram, en met meel erin (\d+) gram/, m => m[2] - m[1] + ' gram'],
    [3, /streepjes per (\d+) ml/, (m, o) => { const p = o.opties.filter(x => parseInt(x, 10) % m[1] === 0); assert.equal(p.length, 1); return p[0]; }]],
  [ZEVEN[4]]: [
    [0, /^Sam koopt om (\d+) uur /, m => m[1]],
    [1, /^Een strook van (\d+) is verdeeld in (\d+) gelijke stukken\. Hoeveel is (\d+) stukken/, m => m[1] / m[2] * m[3]],
    [2, /^Een klus kost (\d+) euro, en (\d+) euro per uur erbij\. Welke som hoort bij (\d+) uur/, m => m[1] + ' + ' + m[3] + ' x ' + m[2]],
    [3, /in (\d+) gelijke sprongen van (\d+) naar (\d+)\./, m => (m[3] - m[2]) / m[1]]],
  [ZEVEN[5]]: [
    [0, /^Een fietser rijdt (\d+) km in (\d+) uur/, m => m[1] / m[2]],
    [1, /^Een trein rijdt (\d+) km per uur\. Hoe ver komt hij in (.*)\?$/, m => m[1] / 60 * DUUR[m[2]] + ' km'],
    [2, /van (\d+) MB passen er op (\d+) GB, als 1 GB gelijk is aan 1000 MB\?$/, m => m[2] * 1000 / m[1]],
    [3, /^Wat is het meeste geheugen\?$/, (m, o) => { const w = (x) => parseInt(x, 10) * MAAT[x.split(' ')[1]]; return o.opties.slice().sort((a, b) => w(b) - w(a))[0]; }]],
  [ZEVEN[6]]: [
    [0, /grafiek die begint bij (\d+)\./, m => m[1] === '0' ? 'zo groot als het is' : 'groter dan het is'],
    [1, /^Eerst kwamen er (\d+) bezoekers en later (\d+)\./, m => m[2] / m[1] === 2 ? 'ja' : m[2] / m[1] < 2 ? 'nee, het is minder' : 'nee, het is meer'],
    [2, /Aan wie vraag je het\?$/, uitKeuze(/alle groepen|allerlei|door elkaar|met en zonder/)],
    [3, /^(\d+) van de (\d+) kinderen .* Welke kop klopt\?$/, m => 100 * m[1] / m[2] + ' procent fietst']]
};
const vind = (id, v) => NAREKENEN[id].findIndex(r => r[1].test(v));
const antwoord = (id, o) => { const [, patroon, leid] = NAREKENEN[id][vind(id, o.v)]; return String(leid(o.v.match(patroon), o)); };

test('de uitgave van 2026: 15 doelzinnen, geldend, en die van 2006 staat ernaast', () => {
  const u = uitgaveVoor('po', 'rekenen'); assert.equal(u.id, NIEUW);
  assert.deepEqual(u.eisen.map(e => e.code.replace('PO Kerndoel ', '')), '10A 10B 10C 11A 12A 13A 14A 15A 15B 15C 16A 16B 17A 18A 18B'.split(' '));
  assert.ok(u.eisen.every(e => /^De (school|leerling) /.test(e.tekst) && e.gaatOm.length >= 3 && e.kort.endsWith('.')));
  assert.equal(u.eisen[3].kort, 'De leerling toont inzicht bij het handelen met grootheden en eenheden.', 'ook een kernzin over twee regels staat er heel');
  assert.equal(u.eisen[1].gaatOm[0], 'stambreuken (1/3), echte breuken (2/5), gemengde getallen (1 1/2) en onechte breuken (12/4)');
  assert.deepEqual(u.eisen.filter(voorSchool).map(e => e.code), ['PO Kerndoel 17A', 'PO Kerndoel 18B']);
  assert.deepEqual(uitgavenVoor('po', 'rekenen').map(x => [x.id, juridischVan(x).status, juridischVan(x).sinds]), [[OUD, 'overgang', '2006'], [NIEUW, 'geldend', '2026-08']]);
  assert.equal(u.vastlegging, uitgaveVoor('po', 'taal').vastlegging, 'dezelfde bundel als Nederlands');
  for (const e of u.eisen) assert.equal(rtgDoelen(e).length > 0, !voorSchool(e), e.code);
  const raak = new Set(u.eisen.flatMap(rtgDoelen));
  assert.deepEqual(Object.values(DOELEN).filter(d => d.vak === 'rekenen' && d.groep && !raak.has(d.id)).map(d => d.id), ['rekenen.g8.kwadraten'], 'kwadraten en wortels vraagt geen kerndoel');
  assert.equal(new Set(UITGAVEN.flatMap(x => x.eisen.map(e => e.id))).size, UITGAVEN.reduce((n, x) => n + x.eisen.length, 0));
});

test('elk antwoord klopt als je het uit de vraag narekent, en elke vorm komt langs', () => {
  for (const id of ZEVEN) {
    const gezien = new Set(), n = DOELEN[id].vormen.length;
    for (let i = 0; i < 1500; i++) {
      const o = opgave(DOELEN[id].gen, i), ix = vind(id, o.v);
      assert.ok(ix >= 0, 'onbekende vraag: ' + o.v);
      assert.equal(o.a, antwoord(id, o), o.v + JSON.stringify(o.opties)); assert.equal(NAREKENEN[id][ix][0], i % n, o.v); gezien.add(ix);
      assert.ok(o.opties.includes(o.a)); assert.equal(new Set(o.opties).size, o.opties.length, 'geen dubbele keuzes: ' + JSON.stringify(o));
      assert.deepEqual(taallast(o.v, 'rekenen'), [], 'de vraag meet rekenen en geen lezen: ' + o.v);
    }
    assert.equal(gezien.size, NAREKENEN[id].length, id + ' laat een soort vraag weg');
  }
});

test('de school kiest de reeks, en de grondslag noemt ze allebei', () => {
  const klas = [{ fase: 'po-g3' }], kijk = (keuze) => officieel(klas, '2026-12-28', null, keuze);
  assert.equal(kijk().uitgave.id, NIEUW); assert.equal(kijk({ vak: 'rekenen', uitgave: OUD }).uitgave.id, OUD);
  assert.equal(kijk({ vak: 'rekenen', uitgave: 'bestaat-niet' }).uitgave.id, NIEUW);
  assert.equal(kijk({ vak: 'taal', uitgave: OUD }).vak, 'taal', 'een reeks van een ander vak telt niet');
  assert.deepEqual(kijk().uitgaven.map(x => x.jaar), ['2006', '2026']); assert.equal(kijk({ vak: 'taal' }).uitgaven.length, 1);
  assert.deepEqual(eisGrondslag(['rekenen.g7.schriftelijk-rekenen']), { uitgave: NIEUW, eisen: ['PO Kerndoel 10A'], koppeling: 'voorstel', ook: [{ uitgave: OUD, eisen: ['PO Kerndoel 30'] }] });
  assert.equal('ook' in eisGrondslag([ZEVEN[0]]), false, 'patronen staan alleen in de nieuwe reeks');
  const twee = eisGrondslag(['taal.g8.bronnen', ZEVEN[0]]); assert.equal(twee.uitgave, 'nl-po-taal@slo-2026-07'); assert.deepEqual(twee.ook, [{ uitgave: NIEUW, eisen: ['PO Kerndoel 13A'] }]);
});

test('haal een les, toets of opdracht weg en precies dat wordt gemeld', () => {
  const ids = [...new Set(uitgaveVoor('po', 'rekenen').eisen.flatMap(rtgDoelen))];
  const beeld = (weg, soort) => {
    const over = (s) => ids.filter(id => !(id === weg && s === soort));
    const k = { modules: [{ id: 'm', titel: 'm', zichtbaar: true, stukken: over('les').map((ref, i) => ({ id: 's' + i, soort: 'doel', ref, titel: ref })) }],
      opdrachten: over('opdracht').map(doel => ({ titel: doel, doel })), toetsen: over('toets').filter(id => oefenbaar(DOELEN[id])).map(id => ({ doelen: [id], vragen: [] })) };
    return officieel(['1', '2', '3', '4', '5', '6', '7', '8'].map(n => Object.assign({ fase: 'po-g' + n }, n === '1' ? k : {})), '2026-12-28');
  };
  assert.deepEqual(beeld().telling, { aangeboden: 13, 'voor-school': 2 });
  for (const [id, soort, stand] of [[ZEVEN[0], 'toets', 'toets-ontbreekt'], [ZEVEN[0], 'les', 'les-ontbreekt'], [VIJF[2], 'opdracht', 'opdracht-ontbreekt'], [VIJF[2], 'les', 'les-ontbreekt']]) {
    const mis = beeld(id, soort).eisen.filter(e => !['aangeboden', 'voor-school'].includes(e.stand));
    assert.deepEqual(mis.map(e => [e.stand, e.doelen.filter(d => d.mist.length).map(d => [d.id, d.mist])]), [[stand, [[id, [soort]]]]]);
  }
});

test('van kerndoel naar les, toets of opdracht, oordeel van de leraar en leerbewijs', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wiskunde-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const roep = async (pad, body, tok) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const goed = async (pad, body, tok) => { const r = await roep(pad, body, tok); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body)); return r.body; };
  try {
    const s = await goed('/api/foundation/school/school/maak', { naam: 'Rekenschool', plaats: 'Breda' });
    const of = (await goed('/api/office/login', { code: 'RTG-OFFICE' })).token;
    await goed('/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' }, of);
    const p = await goed('/api/foundation/school/personeel/aanmeld', { schoolCode: s.schoolCode, naam: 'Meester Daan', rol: 'leraar' });
    await goed('/api/foundation/school/personeel/besluit', { schoolCode: s.schoolCode, beheerToken: s.beheerToken, personeelId: p.personeelId, akkoord: true });
    const g = await goed('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Mila', naam: 'Ouder', pin: '1234' });
    const kindP = (await goed('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Mila', rol: 'kind', groep: 'kind', geboortedatum: '2016-05-05' })).profiel;
    const token = (await goed('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kindP.id })).token;
    const klassen = {};
    for (const groep of [5, 6, 7, 8]) {
      const klas = await goed('/api/foundation/school/leraar/klas/maak', { schoolCode: s.schoolCode, personeelToken: p.personeelToken, naam: 'Groep ' + groep, trap: 'po', fase: 'po-g' + groep });
      klassen[groep] = [{ klasCode: klas.code, personeelToken: p.personeelToken }, { code: g.code, token, klasCode: klas.code }];
      await goed('/api/foundation/school/koppel', klassen[groep][1]);
    }
    for (const id of ZEVEN.concat(VIJF)) {
      const d = DOELEN[id], maak = !oefenbaar(d), grond = eisGrondslag([id]), [wie, ik] = klassen[d.groep];
      const kl = (pad, body) => goed('/api/foundation/school' + pad, Object.assign({}, body, wie));
      const mist = async () => (await kl('/leerplan/officieel', { vak: 'rekenen' })).eisen.flatMap(e => e.doelen).find(x => x.id === id).mist;
      assert.equal(grond.uitgave, NIEUW);
      assert.deepEqual(await mist(), maak ? ['les', 'opdracht'] : ['les', 'oefening', 'toets']);
      await kl('/module/maak', { titel: d.naam, zichtbaar: true, stukken: [{ soort: 'doel', ref: id, titel: d.naam }] });
      assert.ok((await goed('/api/rtf/leerling/les', { code: g.code, token, doel: id }, token)).doel.uitleg.length >= 3);
      if (maak) {
        const c = await kl('/opdracht/rubric-concept', { doel: id });
        const o = (await kl('/opdracht/maak', { titel: c.titel, uitleg: c.opdracht, vak: c.vak, doel: id, rubric: c.rubric })).opdracht.id;
        await goed('/api/foundation/school/opdracht/inleveren', Object.assign({ opdrachtId: o, tekst: 'Zo heb ik het aangepakt.' }, ik));
        const w = (await kl('/opdracht/lijst', {})).opdrachten.find(x => x.id === o).inzendingen[0];
        assert.equal((await kl('/opdracht/beoordeel', { opdrachtId: o, inzendingId: w.id, cijfer: 8, feedback: 'Goed uitgelegd.' })).bewijs, true);
      } else {
        await kl('/opdracht/maak', { titel: 'Laat zien', uitleg: 'Leg uit hoe je het weet.', doel: id });
        const t = (await kl('/toets/maak', { soort: 'so', doelen: [id], aantal: 5 })).toets;
        let r = await goed('/api/foundation/school/toets/start', Object.assign({ toetsId: t.id }, ik));
        while (r.vraag) r = await goed('/api/foundation/school/toets/antwoord', Object.assign({ toetsId: t.id, antwoord: antwoord(id, { v: r.vraag, opties: r.opties }) }, ik));
        assert.deepEqual((await kl('/toets/cijfer', { toetsId: t.id, leerling: g.code + ':' + kindP.id, cijfer: 8 })).cijfer.grondslag, grond);
      }
      assert.deepEqual(await mist(), []);
      const bewijs = JSON.stringify(await goed('/api/rtf/leerling/bewijs', { code: g.code, token, doel: id }, token));
      assert.ok(bewijs.includes(grond.eisen[0]) && bewijs.includes(NIEUW), 'het leerbewijs van ' + id + ' noemt ' + grond.eisen[0]);
    }
    // een school die nog niet over is, vraagt de oude reeks op; de directie ook
    const oud = await goed('/api/foundation/school/leerplan/officieel', Object.assign({ vak: 'rekenen', uitgave: OUD }, klassen[6][0]));
    assert.deepEqual([oud.uitgave.id, oud.eisen.length], [OUD, 11]);
    const dir = await goed('/api/foundation/school/leerplan/school', { schoolCode: s.schoolCode, beheerToken: s.beheerToken, vak: 'rekenen', uitgave: OUD });
    assert.equal(dir.uitgave.id, OUD);
  } finally { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});
