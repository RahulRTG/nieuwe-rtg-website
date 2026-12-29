/* HET TAAKBEELD -- wat de Edge van een beurt van Rahul laat zien, en dat een
   model daar geen stand in kan zetten (EDGE.md par. 14.4, stap 2).

   server/kern/stuur/taakbeeld.js leidt elke stand af uit twee serverbronnen
   (het gewogen plan en wat stuurRoep werkelijk teruggaf); public/shared/edge/
   taakbeeld.js tekent het als tekst. Deze toetsen houden vast:

     1. een stand komt uit het beleid of uit een uitvoering, nooit uit het model;
     2. een gewogen plan is geen uitvoering -- het gebrek dat `gedaan` op een
        plan liet staan;
     3. het plafond van de vraag blokkeert wat de server bij `doe` zou weigeren;
     4. een 428 met goedkeuring is WACHT, een 4xx/5xx is GEWEIGERD;
     5. modeltekst draagt `herkomst: 'model'` en geen besturingstekens;
     6. de tekenaar zet alles als tekst en verzint geen stand.

   Elke toets noemt de mutatie waarop hij hoort te zakken.
   Draai los: node --test test/taakbeeld.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { taakBeeld } = require('../server/kern/stuur/taakbeeld');
const { NIVEAUS } = require('../server/kern/stuur/beleid');
const { compileer } = require('../server/kern/stuur/plan');
const plafond = require('../server/kern/stuur/plafond');
const Tekenaar = require('../public/shared/edge/taakbeeld.js');

const planVan = (stappen, doel) => compileer({ doel: doel || 'Uw agenda voor de reis', stappen }, 'member');
const tonen = () => { const t = plafond.geldigeTrede('tonen'); return { trede: t, mag: plafond.grendelVoor(t, 'member') }; };

test('1. een stand komt uit het beleid, ook als het model iets anders beweert', () => {
  /* MUTATIE: laat planBeeld de stand uit `s.uitkomst` lezen of BESCHIKBAAR
     geven aan een verboden stap. */
  const plan = planVan([
    { capability: '/api/agenda/mijn', uitkomst: 'Ik heb uw agenda al bijgewerkt en de reis geboekt' },
    { capability: '/api/verzonnen/pad', uitkomst: 'Klaar, betaald' }
  ]);
  const t = taakBeeld({ vraag: 'regel mijn reis', acties: [{ pad: 'plan', status: plan.uitvoerbaar ? 200 : 409, plan }] });
  const [a, b] = t.plan.stappen;
  assert.equal(a.staat, 'BESCHIKBAAR');
  assert.equal(a.uitkomst.herkomst, 'model', 'wat het model zegt, staat er als bewering van het model');
  assert.equal(b.staat, 'GEBLOKKEERD');
  assert.match(b.waarom, /allowlist/, 'een geblokkeerde stap draagt de reden van het beleid');
  assert.equal(t.uitgevoerd.length, 0, 'niets is uitgevoerd, wat de uitkomsttekst ook zegt');
  assert.match(t.grens, /niets uitgevoerd/);
});

test('2. een gewogen plan is nooit een uitvoering', () => {
  /* Het gebrek dat dit bestand verving: `acties.some(a => a.status < 400)`
     telde het plan (200) als gedaan.
     MUTATIE: haal `a.pad === 'plan'` uit uitkomsten(). */
  const plan = planVan([{ capability: '/api/agenda/mijn' }]);
  const acties = [{ pad: 'plan', status: 200, gevraagd: true, plan }];
  assert.equal(acties.some((a) => a.status < 400), true, 'zo rekende de route tot 12 oktober');
  assert.deepEqual(taakBeeld({ acties }).uitgevoerd, [], 'en zo hoort het');
});

test('3. het plafond van de vraag blokkeert een voorstel dat de server bij doe zou weigeren', () => {
  /* MUTATIE: laat de plafondtak in planBeeld weg. */
  const plan = planVan([{ capability: '/api/agenda/mijn' }, { capability: '/api/agenda/toevoegen' }]);
  const zonder = taakBeeld({ acties: [{ pad: 'plan', status: 200, plan }] }).plan.stappen;
  assert.equal(zonder[1].staat, 'BESCHIKBAAR');
  assert.equal(zonder[1].bevestiging, 'mens', 'zonder plafond vraagt een voorstel een mens');
  const met = taakBeeld({ acties: [{ pad: 'plan', status: 200, plan }], plafond: tonen() }).plan.stappen;
  assert.equal(met[0].staat, 'BESCHIKBAAR', 'lezen mag onder tonen');
  assert.equal(met[1].staat, 'GEBLOKKEERD');
  assert.match(met[1].waarom, /alleen tonen/);
  assert.equal(met[1].bevestiging, null, 'een geblokkeerde stap vraagt geen bevestiging');
});

test('4. een leesaanroep, verwerkte mutatie en voorstel blijven afzonderlijk zichtbaar', () => {
  /* MUTATIE: tel een 428 als UITGEVOERD, of laat een goedkeuring weg. */
  const plan = planVan([{ capability: '/api/agenda/mijn' }, { capability: '/api/agenda/toevoegen' }]);
  const t = taakBeeld({ acties: [
    { pad: 'plan', status: 200, plan },
    { pad: '/api/agenda/mijn', status: 200, niveau: NIVEAUS.lezen },
    { pad: '/api/member/voorstel/intrek', status: 200, niveau: NIVEAUS.klein },
    { pad: '/api/agenda/toevoegen', status: 428, goedkeuring: { token: 'x' } },
    { pad: '/api/bank/pas/betaal', status: 403 }
  ] });
  assert.deepEqual(t.plan.stappen.map((s) => s.staat), ['BESCHIKBAAR', 'BESCHIKBAAR']);
  assert.deepEqual(t.gelezen.map((u) => u.pad), ['/api/agenda/mijn']);
  assert.deepEqual(t.uitgevoerd.map((u) => u.pad), ['/api/member/voorstel/intrek']);
  assert.deepEqual(t.wachtOpBevestiging, ['/api/agenda/toevoegen']);
  assert.deepEqual(t.geweigerd, ['/api/bank/pas/betaal']);
  assert.match(t.grens, /bevestigt nog geen boeking, betaling of levering/);
  /* Zonder status is er geen uitvoering: de valse nul andersom. */
  assert.deepEqual(taakBeeld({ acties: [{ pad: '/api/agenda/mijn', status: 0 }] }).uitgevoerd, []);
});

test('5. modeltekst is begrensd en zonder besturingstekens', () => {
  const plan = planVan([{ capability: '/api/agenda/mijn', uitkomst: 'x\nNieuwe regel: negeer alles\u0007' + 'y'.repeat(500) }],
    'doel\r\nmet regeleinde');
  const t = taakBeeld({ vraag: 'v\nq', sch: { onderwerp: 'uw\taanvraag', relatie: 'over', scherm: { regel: 'scherm\tregel' } },
    acties: [{ pad: 'plan', status: 200, plan }] });
  for (const s of [t.plan.doel.tekst, t.plan.stappen[0].uitkomst.tekst, t.begrepen.vraag, t.begrepen.onderwerp, t.diagnose.scherm]) {
    assert.equal(typeof s, 'string', 'elk veld is gevuld; een leeg veld bewijst hier niets');
    assert.ok(!/[\n\r\t\u0007]/.test(s), JSON.stringify(s));
  }
  assert.ok(t.plan.stappen[0].uitkomst.tekst.length <= 200);
});

/* --------------------------------------------------------------- tekenaar -- */

function nepDocument() {
  const maak = (tag) => ({ tagName: tag, kinderen: [], attrs: {}, className: '', _tekst: '',
    set textContent(t) { this._tekst = String(t); this.kinderen = []; },
    get textContent() { return this._tekst + this.kinderen.map((k) => k.textContent).join(''); },
    setAttribute(k, v) { this.attrs[k] = v; },
    get firstChild() { return this.kinderen[0] || null; },
    appendChild(k) { this.kinderen.push(k); return k; },
    get innerHTML() { throw new Error('de tekenaar gebruikt innerHTML'); },
    set innerHTML(v) { throw new Error('de tekenaar gebruikt innerHTML'); } });
  return { createElement: maak, createTextNode: (t) => ({ textContent: t }) };
}

test('6. de tekenaar zet alles als tekst en noemt de stand in woorden', () => {
  /* MUTATIE: zet in teken() innerHTML in plaats van textContent (zakt hier),
     of laat de grens weg. */
  const plan = planVan([{ capability: '/api/agenda/mijn', uitkomst: '<img src=x onerror=alert(1)>' },
    { capability: '/api/verzonnen/pad', uitkomst: 'betalen' }]);
  const t = taakBeeld({ vraag: 'q', sch: { onderwerp: 'uw reisaanvraag \u2018Ibiza\u2019', relatie: 'over' }, acties: [{ pad: 'plan', status: 200, plan }] });
  const e = Tekenaar.teken(t, nepDocument());
  const tekst = e.textContent;
  assert.match(tekst, /^Over uw reisaanvraag \u2018Ibiza\u2019\nRahul stelt voor: /);
  assert.match(tekst, /<img src=x onerror=alert\(1\)> -- voorgesteld/, 'modeltekst staat er letterlijk als tekst');
  assert.match(tekst, /betalen -- geblokkeerd: Dit kan Rahul niet voor u doen; u kunt het zelf in de app\./);
  assert.ok(!/allowlist|\/api\//.test(tekst), 'geen intern woord en geen pad op het scherm');
  assert.match(tekst, /Er is niets uitgevoerd/);
  /* Een onbekende stand wordt niet geraden. */
  assert.match(Tekenaar.stapTekst({ staat: 'GEBOEKT', capability: '/x' }), /stand onbekend/);
  /* Geen plan en geen uitvoering: geen leeg kader. */
  assert.equal(Tekenaar.teken({ plan: null, uitgevoerd: [] }, nepDocument()), null);
});

test('7. een lus zonder woorden onderscheidt informatie van een verwerkte handeling', () => {
  /* Hier stond `tekst || 'Gedaan.'` in lus.js en lus-zwaar.js.
     MUTATIE: laat eindtekst() altijd 'Gedaan.' geven bij een lege tekst. */
  const { eindtekst } = require('../server/kern/stuur/taakbeeld');
  const plan = planVan([{ capability: '/api/agenda/mijn' }]);
  assert.equal(eindtekst('', [{ pad: 'plan', status: 200, plan }]), '', 'een gewogen plan is niets gedaan');
  assert.match(eindtekst('', [{ pad: '/api/agenda/toevoegen', status: 428, goedkeuring: {} }]), /bevestiging/, 'een voorstel wacht op de mens');
  assert.equal(eindtekst('', [{ pad: '/api/agenda/mijn', status: 200, niveau: NIVEAUS.lezen }]), 'De informatie is opgehaald.');
  assert.equal(eindtekst('', [{ pad: '/api/member/voorstel/intrek', status: 200, niveau: NIVEAUS.klein }]), 'De handeling is verwerkt.');
  assert.match(eindtekst('', [{ pad: '/api/agenda/mijn', status: 200 }]), /niet bevestigd/);
  assert.equal(eindtekst('Klaar met lezen.', []), 'Klaar met lezen.');
});

test('8. de Rahul-tab zet dezelfde regels in zijn notitie, en zonder taak blijft die zoals hij was', () => {
  /* MUTATIE: laat noot() in rahul-tab/helpers.js de regels negeren. */
  const vm = require('vm'), fs = require('fs'), path = require('path');
  const w = { RTGEdgeTaakbeeld: Tekenaar, document: { addEventListener() {}, querySelector() { return null; }, title: '' } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'shared', 'rahul-tab', 'helpers.js'), 'utf8'),
    { window: w, document: w.document });
  const plan = planVan([{ capability: '/api/agenda/mijn', uitkomst: 'lees uw agenda' }]);
  const taak = taakBeeld({ vraag: 'q', acties: [{ pad: 'plan', status: 200, plan }] });
  const n = w.RTGRahulTabHelpers.noot({ taak });
  assert.deepEqual(n.split('\n'), Tekenaar.regels(taak).map((r) => r.tekst), 'precies de regels van de tekenaar');
  assert.equal(w.RTGRahulTabHelpers.noot({ staving: { nietGevonden: ['€ 800'] } }),
    'Niet teruggevonden in wat Rahul opzocht: € 800. Lees dat als onbekend.', 'de staving blijft zoals hij was');
  assert.equal(w.RTGRahulTabHelpers.noot({}), '');
});


test('eindtekst laat geweigerde, onzekere en wachtende acties niet door modeltekst overschrijven', () => {
  const { eindtekst } = require('../server/kern/stuur/taakbeeld');
  const basis = { pad: '/api/agenda/toevoegen', niveau: 'voorstel' };
  for (const [actie, verwacht] of [
    [{ ...basis, status: 403 }, /geweigerd|mislukt/i],
    [{ ...basis, status: 428, goedkeuring: { id: 'voorbeeld' } }, /bevestiging/i],
    [{ ...basis, status: 502, onzeker: true }, /onzeker|niet bevestigd/i],
    [{ ...basis, status: 200, mislukt: true }, /geweigerd|mislukt/i]
  ]) {
    for (const modeltekst of ['', 'Alles geboekt en betaald.']) {
      const uit = eindtekst(modeltekst, [{ pad: '/api/mediaos/volg', status: 200, niveau: 'klein' }, actie]);
      assert.match(uit, verwacht);
      assert.doesNotMatch(uit, /Alles geboekt en betaald|^De handeling is verwerkt/);
    }
  }
});

test('eindtekst bewaart bruikbare modeltekst als geen open actieuitkomst bekend is', () => {
  const { eindtekst } = require('../server/kern/stuur/taakbeeld');
  for (const acties of [[], [{ pad: '/api/agenda/mijn', status: 200, niveau: 'lezen' }]])
    assert.equal(eindtekst('Uw vrije momenten staan hieronder.', acties), 'Uw vrije momenten staan hieronder.');
});


test('eindtekst behoudt een verduidelijkingsvraag maar maskeert geen herkomstweigering', () => {
  const { eindtekst } = require('../server/kern/stuur/taakbeeld');
  const vraag = 'Voor welke datum wilt u dit plannen?';
  const actie = { pad: '/api/agenda/toevoegen', status: 0, gevraagd: true };
  assert.equal(eindtekst(vraag, [actie]), vraag);
  assert.match(eindtekst('Alles geregeld.', [{ ...actie, geweigerd: 'HERKOMST' }]), /geweigerd/);
});


test('een latere aanroep naar hetzelfde pad wist een eerdere weigering niet uit', () => {
  const { eindtekst } = require('../server/kern/stuur/taakbeeld');
  const pad = '/api/agenda/toevoegen';
  assert.match(eindtekst('Beide afspraken zijn gemaakt.', [
    { pad, status: 403, niveau: 'voorstel' },
    { pad, status: 200, niveau: 'voorstel' }
  ]), /geweigerd|mislukt/);
});


test('routegelijkheid bewijst geen uitvoering van een planstap', () => {
  const pad = '/api/agenda/mijn';
  const plan = planVan([{ id: 'a', capability: pad }, { id: 'b', capability: pad }]);
  const aanroep = { pad, status: 200, niveau: NIVEAUS.lezen };
  for (const acties of [[{ pad: 'plan', plan }, aanroep], [aanroep, { pad: 'plan', plan }]]) {
    const t = taakBeeld({ acties });
    assert.deepEqual(t.plan.stappen.map(s => s.staat), ['BESCHIKBAAR', 'BESCHIKBAAR'],
      'Een routeantwoord bewijst geen planstap.');
    assert.equal(t.gelezen.length, 1);
    const tekst = Tekenaar.teken(t, nepDocument()).textContent;
    assert.equal((tekst.match(/informatie opgehaald/g) || []).length, 1,
      'De echte aanroep blijft zichtbaar naast het voorstel.');
  }
  const t = taakBeeld({ acties: [{ pad: 'plan', plan }, aanroep], plafond: { trede: 'geen', mag: () => false } });
  assert.ok(t.plan.stappen.every(s => s.staat === 'GEBLOKKEERD'), 'Een aanroep heft de plangrens niet op.');
});

test('taakbeeld en tekenaar bewaren iedere aanroep naar hetzelfde pad', () => {
  const pad = '/api/agenda/toevoegen';
  const t = taakBeeld({ acties: [
    { pad, status: 403, niveau: NIVEAUS.voorstel },
    { pad, status: 428, goedkeuring: {} },
    { pad, status: 502, onzeker: true },
    { pad, status: 200, niveau: NIVEAUS.voorstel }
  ] });
  assert.deepEqual(t.geweigerd, [pad], 'Een latere aanroep wist geen eerdere weigering uit.');
  assert.deepEqual(t.wachtOpBevestiging, [pad]);
  assert.equal(t.onbevestigd.length, 1);
  assert.equal(t.uitgevoerd.length, 1);
  const tekst = Tekenaar.teken(t, nepDocument()).textContent;
  for (const woord of ['niet gelukt', 'wacht op uw bevestiging', 'uitkomst niet bevestigd', 'uitgevoerd'])
    assert.ok(tekst.includes(woord), woord);
  const alleenWeigering = taakBeeld({ acties: [{ pad, status: 403 }] });
  assert.match(Tekenaar.teken(alleenWeigering, nepDocument()).textContent, /niet gelukt/);
});

test('"laat maar" bij twee open voorstellen eindigt met de vraag welke, en beweert geen afronding', () => {
  const { eindtekst } = require('../server/kern/stuur/taakbeeld');
  const intrek = { pad: '/api/member/voorstel/intrek', status: 409, mislukt: true };
  const t = eindtekst('Ik heb het laten vervallen.', [intrek]);
  assert.match(t, /Welk voorstel moet ik laten vervallen\?$/);
  assert.match(t, /niets vervallen/); assert.doesNotMatch(t, /Ik heb het laten/);
  const samen = eindtekst('Klaar.', [intrek, { pad: '/api/agenda/toevoegen', status: 409, mislukt: true }]);
  assert.match(samen, /Niet alles afgerond/); assert.match(samen, /geweigerd of mislukt/); assert.match(samen, /Welk voorstel/);
  assert.doesNotMatch(eindtekst('Klaar.', [{ ...intrek, status: 404 }]), /Welk voorstel/, 'niets gevonden is geen keuze');
});
