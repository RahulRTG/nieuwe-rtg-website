/* Nederlands voor de basisschool: de kerndoelen van 2026, de veertien
   leerdoelen die erbij kwamen (kern/leerstof-data/taal-gebruik.js en
   taal-maken*.js) en de keten van eis tot leerbewijs.

   De antwoorden worden uit de VRAAG afgeleid en niet uit de generator. Wat een
   kind zelf maakt of zegt, heeft geen automatische toets: daar loopt de keten
   via een opdracht en het oordeel van de leraar.
   Draai los: node --test test/nederlands.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop } = require('./helper');
const { opgave } = require('../server/kern/leerstof-gen');
const { DOELEN } = require('../server/kern/leerstof');
const { oefenbaar, keurLeerstof } = require('../server/kern/leerstof-fabric');
const { uitgaveVoor, rtgDoelen, voorSchool, juridischVan, eisGrondslag } = require('../server/kern/leerstof-officieel');
const { officieel } = require('../server/kern/leerplan-officieel');

const T = (rij) => rij.split(' ').map(x => 'taal.' + x);
const VIJF = T('g5.verhaal g6.genres g7.feit-mening g7.taalvariatie g8.bronnen');
const NEGEN = T('g4.verhaal-maken g5.tekst-schrijven g5.leesvoorkeur g6.gesprek g6.terugkijken g6.mijn-taal g7.samenvatten g7.overleg g8.boek-en-jij');
const DAG = { 'Het is avond': "'s avonds", 'Het is vroeg in de ochtend': "'s ochtends vroeg", 'Het is midden in de nacht': 'midden in de nacht', 'Het is een koude winterdag': 'op een koude winterdag' };
const verhaal = (v) => { const m = v.match(/^(Het is [^.]+)\. (\S+) staat ([^.]+)\. \2 wil ([^.]+)\. (\S+) houdt de weg dicht, maar (\S+) weet een andere route\. (Dan [^.]+\.) /);
  assert.ok(m, v); return { tijd: m[1], held: m[2], plek: m[3], wens: m[4], tegen: m[5], helper: m[6], spanning: m[7] }; };
const RIJM = { mat: 'nat', paraplu: 'nu', van: 'kou', nacht: 'gracht', jee: 'mee', door: 'oor' }; // regeleinde -> rijmwoord, met de hand nagekeken
const HERKOMST = { cadeau: 'Frans', paraplu: 'Frans', restaurant: 'Frans', computer: 'Engels', team: 'Engels', weekend: 'Engels', pizza: 'Italiaans', spaghetti: 'Italiaans' };
const NU = { rijwiel: 'fiets', ijskast: 'koelkast', weldra: 'binnenkort', thans: 'nu', wederom: 'opnieuw', gelaat: 'gezicht', schoeisel: 'schoenen' };
const uitKeuze = (patroon) => (m, o) => { const raak = o.opties.filter(x => patroon.test(x)); assert.equal(raak.length, 1, 'precies een goed antwoord: ' + JSON.stringify(o)); return raak[0]; };

/* [vorm, patroon, antwoord]: de volgorde is die van `vormen` bij het leerdoel. */
const AFLEIDEN = {
  [VIJF[0]]: [
    [0, / Wat wil \S+\?$/, (m, o) => verhaal(o.v).wens],
    [1, / Wie helpt \S+\?$/, (m, o) => verhaal(o.v).helper],
    [1, / Wie maakt het \S+ moeilijk\?$/, (m, o) => verhaal(o.v).tegen],
    [2, / Waar en wanneer speelt dit\?$/, (m, o) => DAG[verhaal(o.v).tijd] + ' ' + verhaal(o.v).plek],
    [3, / Welke zin maakt het spannend\?$/, (m, o) => verhaal(o.v).spanning]],
  [VIJF[1]]: [
    [0, /^Wat voor tekst is dit\? "(.*)"$/, m => /^[A-Z]{3,}[^a-z]*(\(|:)/.test(m[1]) ? 'een toneeltekst' : m[1].includes(' / ') ? 'een gedicht' : 'een verhaal'],
    [1, /^Welk woord maakt het rijm af\? "(.*)"$/, m => { const k = Object.keys(RIJM).find(w => new RegExp('\\b' + w + '\\b,? (/|\\.\\.\\."?$)|\\b' + w + ' \\.\\.\\.').test(m[1])); return RIJM[k]; }],
    [2, /^Dit is beeldspraak: "(.*)" Wat wordt er bedoeld\?$/, uitKeuze(/heel hard|verliefd|bijna niets|makkelijk|lief/)],
    [3, /^Je bladert en ziet (.*)\. Wat is het waarschijnlijk\?$/, m => /ballon/.test(m[1]) ? 'een strip' : /hoofdletters/.test(m[1]) ? 'een toneeltekst' : /korte regels/.test(m[1]) ? 'een gedicht' : 'een leesboek']],
  [VIJF[2]]: [
    [0, /^Is dit een feit of een mening\? "(.*)"$/, m => /saai|eng|lekkerst|fijner|te lang|leukste/.test(m[1]) ? 'mening' : 'feit'],
    [1, /^Tekst 1: ".* begint om (\d+) uur\." Tekst 2: ".* (begint|is afgelopen) om (\d+) uur\."/, m => { assert.ok(+m[3] > +m[1]); return m[2] === 'begint' ? 'ze spreken elkaar tegen' : 'ze vullen elkaar aan'; }],
    [2, /^Je wilt weten (.*)\. Welke tekst helpt je het best\?$/, uitKeuze(/openingstijden|stappenplan|informatieve|recensie/)]],
  [VIJF[3]]: [
    [0, /^Het woord "(.*)" komt uit een andere taal/, m => HERKOMST[m[1]]],
    [1, /^Vroeger zeiden mensen vaak "(.*)"\./, m => NU[m[1]]],
    [2, /Wat voor taal is dat\?$/, (m, o) => /Vrienden|team/.test(o.v) ? 'groepstaal' : /Groningen|Brabant/.test(o.v) ? 'streektaal' : 'vaktaal']],
  [VIJF[4]]: [
    [0, /Wie kan je dat het best vertellen\?$/, uitKeuze(/tandarts|getest|bioloog|zelf leerling/)],
    [1, /Welke bron kies je\?$/, uitKeuze(/deze maand/)],
    [2, /^Bij welke zin moet je extra opletten/, uitKeuze(/!$/)],
    [3, /Welke bron vertrouw je het minst\?$/, (m, o) => { const b = [...o.v.matchAll(/Bron (\d)(, zonder naam erbij|, van [^:]+): "[^"]* is uit (\d+)\."/g)]; assert.equal(b.length, 3);
      const los = b.filter(x => b.filter(y => y[3] === x[3]).length === 1); assert.equal(los.length, 1); assert.match(los[0][2], /zonder naam/); return 'bron ' + los[0][1]; }]]
};
const vind = (id, o) => AFLEIDEN[id].findIndex(r => r[1].test(o.v));

test('de uitgave van 2026: 19 doelzinnen, geldend, en rekenen heet niet langer nieuw', () => {
  const u = uitgaveVoor('po', 'taal');
  assert.deepEqual(u.eisen.map(e => e.code.replace('PO Kerndoel ', '')), '1A 1B 2A 2B 2C 3A 3B 3C 4A 4B 5A 6A 6B 7A 7B 8A 8B 9A 9B'.split(' '));
  assert.ok(u.eisen.every(e => /^De (school|leerling) /.test(e.tekst) && e.gaatOm.length));
  assert.deepEqual(u.eisen.filter(voorSchool).map(e => e.code), ['PO Kerndoel 1A', 'PO Kerndoel 1B']);
  const j = juridischVan(u); assert.deepEqual([j.status, j.sinds, j.verplichtVanaf], ['geldend', '2026-08', '2031-08']);
  const r = juridischVan(uitgaveVoor('po', 'rekenen')); assert.deepEqual([r.status, r.vervaltUiterlijk], ['overgang', '2031-08']); assert.match(r.waarom, /kerndoelen uit 2006/);
  for (const e of u.eisen) assert.equal(rtgDoelen(e).length > 0, !voorSchool(e), e.code);
  const taal = Object.values(DOELEN).filter(d => d.vak === 'taal' && d.groep).map(d => d.id), raak = new Set(u.eisen.flatMap(rtgDoelen));
  assert.deepEqual(taal.filter(id => !raak.has(id)), [], 'elk taaldoel hangt aan een kerndoel');
});

test('elk antwoord volgt uit de vraag, en elke vorm komt langs', () => {
  for (const id of VIJF) {
    const gezien = new Set(), n = DOELEN[id].vormen.length;
    for (let i = 0; i < 1200; i++) {
      const o = opgave(DOELEN[id].gen, i), ix = vind(id, o);
      assert.ok(ix >= 0, 'onbekende vraag: ' + o.v);
      const [vorm, patroon, leid] = AFLEIDEN[id][ix];
      assert.equal(o.a, leid(o.v.match(patroon), o), o.v); assert.equal(vorm, i % n, o.v); gezien.add(ix);
      assert.ok(o.opties.includes(o.a)); assert.equal(new Set(o.opties).size, o.opties.length, 'geen dubbele keuzes: ' + JSON.stringify(o));
    }
    assert.equal(gezien.size, AFLEIDEN[id].length, id + ' laat een soort vraag weg');
  }
});

test('een leerdoel heeft opgaven of een opdracht, en niets wacht op een opdracht', () => {
  assert.deepEqual(Object.values(DOELEN).filter(d => !oefenbaar(d)).map(d => d.id).sort(), NEGEN.slice().sort());
  const d = (id, extra) => [id, Object.assign({ id, vak: 'taal', groep: 5, naam: id, les: 'les' }, extra)];
  const maken = { opdracht: 'Schrijf iets.', punten: ['een', 'twee'] }, gen = { soort: 'verhaal' };
  const keur = (...r) => () => keurLeerstof(Object.fromEntries(r));
  assert.throws(keur(d('a')), /opgaven of een opdracht/); assert.throws(keur(d('a', { gen, maken })), /niet allebei/);
  assert.throws(keur(d('a', { maken: { opdracht: 'x', punten: ['een'] } })), /zonder beoordelingspunten/);
  assert.throws(keur(d('a', { maken }), d('b', { gen, vereist: ['a'] })), /opdracht van de leraar/);
});

test('haal een les, toets of opdracht weg en precies dat wordt gemeld', () => {
  const u = uitgaveVoor('po', 'taal');
  const klas = (weg, soort) => {
    const ids = u.eisen.flatMap(rtgDoelen).filter((x, i, a) => a.indexOf(x) === i), over = (s) => ids.filter(id => !(id === weg && s === soort));
    // de hele school: het beeld van alle acht groepen samen
    return { trap: 'po', modules: [{ id: 'm', titel: 'm', zichtbaar: true, stukken: over('les').map((ref, i) => ({ id: 's' + i, soort: 'doel', ref, titel: ref })) }],
      opdrachten: over('opdracht').map(doel => ({ titel: doel, doel })), toetsen: over('toets').filter(id => oefenbaar(DOELEN[id])).map(id => ({ doelen: [id], vragen: [] })) };
  };
  const beeld = (k) => officieel(['1', '2', '3', '4', '5', '6', '7', '8'].map(n => (n === '1' ? { ...k, fase: 'po-g1' } : { trap: 'po', fase: 'po-g' + n })), '2026-12-28', null, 'taal');
  const heel = beeld(klas()); assert.deepEqual(heel.telling, { aangeboden: 17, 'voor-school': 2 }, JSON.stringify(heel.telling));
  for (const [id, soort, stand] of [[VIJF[4], 'toets', 'toets-ontbreekt'], [VIJF[4], 'les', 'les-ontbreekt'], [NEGEN[3], 'opdracht', 'opdracht-ontbreekt'], [NEGEN[3], 'les', 'les-ontbreekt']]) {
    const mis = beeld(klas(id, soort)).eisen.filter(e => !['aangeboden', 'voor-school'].includes(e.stand));
    assert.deepEqual(mis.map(e => [e.stand, e.doelen.filter(d => d.mist.length).map(d => [d.id, d.mist])]), [[stand, [[id, [soort]]]]]);
  }
});

test('van kerndoel naar les, oefening of opdracht, oordeel van de leraar en leerbewijs', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-taal-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const roep = async (pad, body, tok) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const goed = async (pad, body, tok) => { const r = await roep(pad, body, tok); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body)); return r.body; };
  try {
    const s = await goed('/api/foundation/school/school/maak', { naam: 'Taalschool', plaats: 'Breda' });
    const of = (await goed('/api/office/login', { code: 'RTG-OFFICE' })).token;
    await goed('/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' }, of);
    const p = await goed('/api/foundation/school/personeel/aanmeld', { schoolCode: s.schoolCode, naam: 'Juf Noor', rol: 'leraar' });
    await goed('/api/foundation/school/personeel/besluit', { schoolCode: s.schoolCode, beheerToken: s.beheerToken, personeelId: p.personeelId, akkoord: true });
    const g = await goed('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Sem', naam: 'Ouder', pin: '1234' });
    const kindP = (await goed('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Sem', rol: 'kind', groep: 'kind', geboortedatum: '2016-05-05' })).profiel;
    const token = (await goed('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kindP.id })).token;
    let wie, ik; // de klas van het leerdoel: een klas hoeft alleen te geven wat in haar eigen jaar hoort
    const kl = (pad, body) => goed('/api/foundation/school' + pad, Object.assign({}, body, wie));
    const eisen = async () => (await kl('/leerplan/officieel', { vak: 'taal' })).eisen;
    const mist = async (id) => (await eisen()).flatMap(e => e.doelen).find(d => d.id === id).mist;
    const klassen = {};
    for (const groep of [4, 5, 6, 7, 8]) {
      const klas = await goed('/api/foundation/school/leraar/klas/maak', { schoolCode: s.schoolCode, personeelToken: p.personeelToken, naam: 'Groep ' + groep, trap: 'po', fase: 'po-g' + groep });
      klassen[groep] = [{ klasCode: klas.code, personeelToken: p.personeelToken }, { code: g.code, token, klasCode: klas.code }];
      [wie, ik] = klassen[groep]; await goed('/api/foundation/school/koppel', ik);
    }
    assert.equal((await eisen())[0].stand, 'voor-school');
    assert.equal((await kl('/leerplan/officieel', {})).vak, 'rekenen', 'zonder keuze blijft het antwoord wat het was');
    const bieb = (await goed('/api/foundation/school/toets/bibliotheek', wie)).groepen.flatMap(x => x.doelen);

    for (const id of VIJF.concat(NEGEN)) {
      const d = DOELEN[id], maak = !oefenbaar(d), eis = eisGrondslag([id]).eisen;
      [wie, ik] = klassen[d.groep];
      assert.equal(bieb.find(x => x.id === id).oefenbaar, !maak);
      assert.deepEqual(await mist(id), maak ? ['les', 'opdracht'] : ['les', 'oefening', 'toets']);
      await kl('/module/maak', { titel: d.naam, zichtbaar: true, stukken: [{ soort: 'doel', ref: id, titel: d.naam }] });
      const les = await goed('/api/rtf/leerling/les', { code: g.code, token, doel: id }, token);
      assert.equal(les.doel.oefenbaar, !maak); assert.equal(les.doel.uitleg.length, 3);

      if (maak) {
        assert.equal((await roep('/api/rtf/leerling/oefen', { code: g.code, token, doel: id }, token)).status, 409);
        assert.equal((await roep('/api/foundation/school/toets/maak', Object.assign({ soort: 'so', doelen: [id] }, wie))).status, 400);
        assert.equal((await roep('/api/foundation/school/toets/keuring', Object.assign({ doelen: [id] }, wie))).status, 400);
        assert.equal((await roep('/api/foundation/school/huiswerk/maak', Object.assign({ titel: 'x', vak: 'taal', doel: id }, wie))).status, 400);
        const c = await goed('/api/foundation/school/opdracht/rubric-concept', Object.assign({ doel: id }, wie));
        assert.deepEqual(c.rubric.map(x => x.naam), d.maken.punten); assert.equal(c.opdracht, d.maken.opdracht); assert.equal(c.let, d.maken.let || null);
        const o = (await kl('/opdracht/maak', { titel: c.titel, uitleg: c.opdracht, vak: c.vak, doel: id, rubric: c.rubric })).opdracht.id;
        assert.deepEqual(await mist(id), []);
        await goed('/api/foundation/school/opdracht/inleveren', Object.assign({ opdrachtId: o, tekst: 'Dit heb ik zelf gemaakt.' }, ik));
        const w = (await goed('/api/foundation/school/opdracht/lijst', wie)).opdrachten.find(x => x.id === o).inzendingen[0];
        const zonder = await goed('/api/rtf/leerling/paspoort', { code: g.code, token }, token);
        assert.ok(!JSON.stringify(zonder.behaald || {}).includes(id), 'inleveren alleen is geen bewijs');
        assert.equal((await goed('/api/foundation/school/opdracht/beoordeel', Object.assign({ opdrachtId: o, inzendingId: w.id, cijfer: 8, feedback: 'Mooi.' }, wie))).bewijs, true);
      } else {
        await kl('/huiswerk/maak', { titel: 'Oefenen', vak: 'taal', doel: id });
        await kl('/opdracht/maak', { titel: 'Laat zien', uitleg: 'Leg uit hoe je het weet.', doel: id });
        const t = (await kl('/toets/maak', { soort: 'so', doelen: [id], aantal: 5 })).toets;
        assert.deepEqual(await mist(id), []);
        let r = await goed('/api/foundation/school/toets/start', Object.assign({ toetsId: t.id }, ik)), n = 0;
        while (r.vraag) { const o = { v: r.vraag, opties: r.opties }, [, patroon, leid] = AFLEIDEN[id][vind(id, o)]; n++;
          r = await goed('/api/foundation/school/toets/antwoord', Object.assign({ toetsId: t.id, antwoord: leid(o.v.match(patroon), o) }, ik)); }
        assert.equal(n, t.vragen);
        const c = (await kl('/toets/cijfer', { toetsId: t.id, leerling: g.code + ':' + kindP.id, cijfer: 8 })).cijfer; assert.deepEqual(c.grondslag.eisen, eis);
      }
      assert.ok(JSON.stringify(await goed('/api/rtf/leerling/bewijs', { code: g.code, token, doel: id }, token)).includes(eis[0]), 'het leerbewijs van ' + id + ' noemt ' + eis[0]);
    }
    assert.ok(!(await goed('/api/rtf/leerling/herhalen', { code: g.code, token }, token)).lijst?.some(x => NEGEN.includes(x.doel)));
  } finally { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});
