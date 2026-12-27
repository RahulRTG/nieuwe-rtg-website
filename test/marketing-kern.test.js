/* Het marketingteam van een zaak, de motor (server/kern/marketing/,
   MARKETING.md par. 1 en 2). Deze toets houdt vast:
     - het merkdossier is versiegebonden en append-only, en een verouderde
       versie geeft 409 in plaats van stil te overschrijven;
     - de huisregels staan vast en houden goedkeuren tegen;
     - een voorstel verandert NIETS buiten de balie (MARKETING.md par. 4, de
       proef die dit eerlijk houdt);
     - een besluit is een eindpunt, en een niet-aangesloten uitgang zegt dat.
   Draai: node --test test/marketing-kern.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const V = require('../server/kern/marketing/vorm');

const DOSSIER = {
  versie: 0,
  voice: { aanspreekvorm: 'u', welWoorden: ['ingetogen'], nietWoorden: ['goedkoop'], voorbeelden: ['Welkom terug.'] },
  regels: ['Geen kortingen noemen.'], publiek: 'Gasten die rust zoeken.', uitgangen: ['website', 'rtmail', 'extern']
};

function wereld(uitgangen) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }], posts: [], rtmail: { berichten: [] } } };
  let saves = 0;
  const m = maak({ db, save: () => { saves++; }, uitgangen });
  return { db, m, saves: () => saves };
}

test('1. een nieuw dossier begint op versie 0 en draagt de vaste huisregels', () => {
  const { m } = wereld();
  const r = m.dossier.lees('ZAAK');
  assert.equal(r.versie, 0);
  assert.equal(r.dossier, null);
  assert.deepEqual(r.huisregels.map((h) => h.id), V.HUISREGELS.map((h) => h.id));
});

test('2. lezen schept niets in de opslag', () => {
  const { db, m } = wereld();
  m.dossier.lees('ZAAK');
  m.balie.lijst('ZAAK');
  assert.equal('merkdossiers' in db.data, false);
  assert.equal('marketingbalie' in db.data, false);
});

test('3. zetten schrijft een nieuwe versie en laat de vorige staan', () => {
  const { db, m } = wereld();
  assert.equal(m.dossier.zet('ZAAK', DOSSIER, 'mgr').versie, 1);
  assert.equal(m.dossier.zet('ZAAK', { ...DOSSIER, versie: 1, publiek: 'Anders.' }, 'mgr').versie, 2);
  const versies = db.data.merkdossiers.ZAAK.versies;
  assert.equal(versies.length, 2);
  assert.equal(versies[0].publiek, 'Gasten die rust zoeken.');
  assert.equal(m.dossier.lees('ZAAK').dossier.publiek, 'Anders.');
});

test('4. een verouderde versie geeft 409 en schrijft niets', () => {
  const { db, m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const r = m.dossier.zet('ZAAK', { ...DOSSIER, versie: 0 }, 'ander');
  assert.equal(r.status, 409);
  assert.equal(db.data.merkdossiers.ZAAK.versies.length, 1);
});

test('5. aanspreekvorm en minstens een bekende uitgang zijn verplicht', () => {
  const { m } = wereld();
  assert.equal(m.dossier.zet('ZAAK', { ...DOSSIER, voice: { aanspreekvorm: 'jij' } }).status, 400);
  assert.equal(m.dossier.zet('ZAAK', { ...DOSSIER, uitgangen: ['tiktok'] }).status, 400);
});

test('6. zonder dossier geen voorstel, en alleen langs een uitgang uit het dossier', () => {
  const { m } = wereld();
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Hallo' }).status, 409);
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'salon', concept: 'Hallo' }).status, 400);
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'reclame', uitgang: 'website', concept: 'Hallo' }).status, 400);
  const r = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Hallo' });
  assert.equal(r.ok, true);
  assert.equal(r.voorstel.bron.dossierversie, 1);
  assert.equal(r.voorstel.status, 'wacht');
});

test('7. een voorstel verandert niets buiten de balie en zijn journaal', () => {
  const { db, m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const voor = JSON.parse(JSON.stringify(db.data));
  m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Een rustige avond.' });
  const na = db.data;
  const veranderd = Object.keys({ ...voor, ...na }).filter((k) => JSON.stringify(voor[k]) !== JSON.stringify(na[k]));
  assert.deepEqual(veranderd.sort(), ['marketingbalie', 'marketingjournaal']);
});

test('8. de huisregels houden goedkeuren tegen; aanpassen haalt de treffer weg', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Laatste kans: alleen vandaag!' }).voorstel;
  assert.deepEqual(v.treffers.map((t) => t.id), ['geen-urgentie']);
  const r = m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'mgr');
  assert.equal(r.status, 422);
  assert.equal(m.balie.lijst('ZAAK').voorstellen[0].status, 'wacht');
  const aangepast = m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', gezienConcept: v.concept, concept: 'Een rustige avond bij ons.' }, 'mgr');
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: aangepast.voorstel.concept }, 'mgr').ok, true);
});

test('9. woorden die de zaak zelf niet gebruikt, houden goedkeuren ook tegen', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Lekker goedkoop eten.' }).voorstel;
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).status, 422);
});

test('10. een woordgroep telt alleen als los woord', () => {
  assert.equal(V.toets('Een paspoort is nodig.', null).length, 0);
  assert.equal(V.toets('Nog maar twee plekken', null).length, 1);
});

test('11. een besluit is een eindpunt', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Welkom.' }).voorstel;
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'afwijzen' }).ok, true);
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }).status, 409);
  assert.equal(m.balie.beslis('ZAAK', { id: 'bestaat-niet', actie: 'afwijzen' }).status, 404);
});

test('12. een niet-aangesloten uitgang zegt dat hij niets uitvoerde', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const w = m.balie.voorstel('ZAAK', { soort: 'pagina', uitgang: 'website', concept: 'Over ons.' }).voorstel;
  const e = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'extern', concept: 'Onze zomer.' }).voorstel;
  const rw = m.balie.beslis('ZAAK', { id: w.id, actie: 'goedkeuren', gezienConcept: w.concept }).voorstel;
  const re = m.balie.beslis('ZAAK', { id: e.id, actie: 'goedkeuren', gezienConcept: e.concept }).voorstel;
  assert.equal(rw.uitgevoerd, false);
  assert.match(rw.uitgangReden, /niet aangesloten/);
  assert.equal(re.uitgevoerd, false);
  assert.match(re.uitgangReden, /zelf te plaatsen/);
});

test('13. een aangesloten uitgang krijgt het voorstel pas na goedkeuring', () => {
  const ontvangen = [];
  const { m } = wereld({ rtmail: (code, v) => { ontvangen.push([code, v.concept]); return { ok: true }; } });
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Een rustige avond.' }).voorstel;
  assert.equal(ontvangen.length, 0);
  const r = m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'mgr');
  assert.equal(r.voorstel.uitgevoerd, true);
  assert.deepEqual(ontvangen, [['ZAAK', 'Een rustige avond.']]);
});

test('14. twee zaken zien elkaars balie niet', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Welkom.' }).voorstel;
  assert.equal(m.balie.lijst('ANDER').voorstellen.length, 0);
  assert.equal(m.balie.beslis('ANDER', { id: v.id, actie: 'goedkeuren' }).status, 404);
});

test('15. de agents schrijven een opzet in de aanspreekvorm van het dossier', async () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const u = await m.agents.schrijf('ZAAK', { agent: 'mail', onderwerp: 'Het wintermenu', kern: 'Wij koken met de winter.', oproep: 'Reserveer via de site.' }, 'mgr');
  assert.equal(u.werkwijze, 'opzet');
  assert.equal(u.voorstel.soort, 'mail');
  assert.equal(u.voorstel.uitgang, 'rtmail');
  assert.equal(u.voorstel.bron.agent, 'Email Writer');
  assert.equal(u.voorstel.concept,
    'Onderwerp: Het wintermenu\n\nBeste gast,\n\nWij koken met de winter.\n\nReserveer via de site.\n\nMet vriendelijke groet,');
  m.dossier.zet('ZAAK', { ...DOSSIER, versie: 1, voice: { aanspreekvorm: 'je' } }, 'mgr');
  const je = await m.agents.schrijf('ZAAK', { agent: 'mail', onderwerp: 'O', kern: 'K' }, 'mgr');
  assert.equal(je.voorstel.concept, 'Onderwerp: O\n\nHoi,\n\nK\n\nTot snel,');
  assert.equal(je.voorstel.bron.dossierversie, 2);
  const p = await m.agents.schrijf('ZAAK', { agent: 'post', uitgang: 'extern', onderwerp: 'O', kern: 'K', oproep: 'Kom langs.' }, 'mgr');
  assert.equal(p.voorstel.concept, 'O\n\nK\n\nKom langs.');
  assert.equal(p.voorstel.soort, 'post');
});

test('16. een agent blijft bij zijn uitgang en heeft onderwerp, kern en dossier nodig', async () => {
  const { db, m } = wereld();
  assert.equal((await m.agents.schrijf('ZAAK', { agent: 'post', onderwerp: 'O', kern: 'K' }, 'mgr')).status, 409);
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  assert.equal((await m.agents.schrijf('ZAAK', { agent: 'onbekend', onderwerp: 'O', kern: 'K' }, 'mgr')).status, 400);
  assert.equal((await m.agents.schrijf('ZAAK', { agent: 'toString', onderwerp: 'O', kern: 'K' }, 'mgr')).status, 400);
  assert.equal((await m.agents.schrijf('ZAAK', { agent: 'mail', uitgang: 'website', onderwerp: 'O', kern: 'K' }, 'mgr')).status, 400);
  assert.equal((await m.agents.schrijf('ZAAK', { agent: 'mail', onderwerp: 'O' }, 'mgr')).status, 400);
  assert.equal((await m.agents.schrijf('ZAAK', { agent: 'mail', kern: 'K' }, 'mgr')).status, 400);
  /* De post-agent kiest standaard De Salon, en die staat niet in dit dossier: de balie weigert. */
  assert.equal((await m.agents.schrijf('ZAAK', { agent: 'post', onderwerp: 'O', kern: 'K' }, 'mgr')).status, 400);
  assert.equal('marketingbalie' in db.data, false);
  const ok = await m.agents.schrijf('ZAAK', { agent: 'pagina', onderwerp: 'O', kern: 'K' }, 'mgr');
  assert.equal(ok.voorstel.concept, '# O\n\nK');
  assert.deepEqual(Object.keys(m.agents.AGENTS), ['post', 'mail', 'pagina']);
});

test('17. elke stap staat in een geketend journaal, en een stille wijziging breekt het', () => {
  const keten = require('../server/lib/keten');
  const { db, m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Een rustige avond.' }, 'mgr').voorstel;
  const aangepast = m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', gezienConcept: v.concept, concept: 'Een stille avond.' }, 'mgr');
  m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: aangepast.voorstel.concept }, 'mgr');
  const rij = db.data.marketingjournaal.ZAAK;
  assert.deepEqual(rij.map((r) => r.stap || r.soort), ['goedgekeurd', 'aangepast', 'voorstel', 'dossier']);
  assert.equal(rij[0].concept, rij[1].concept, 'goedgekeurd draagt de afdruk van het aangepaste concept');
  assert.notEqual(rij[1].concept, rij[2].concept);
  assert.ok(!JSON.stringify(rij).includes('stille avond'), 'het journaal bewaart geen concepttekst');
  const stand = m.balie.lijst('ZAAK').journaal;
  assert.deepEqual(stand, { regels: 4, top: rij[0].hash, klopt: true });
  rij[2].door = 'iemand anders';
  assert.equal(keten.verifieer(rij).ok, false);
  assert.equal(m.balie.lijst('ZAAK').journaal.klopt, false);
  const w = wereld();
  w.m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const a = w.m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'x y' }, 'mgr').voorstel;
  w.m.balie.beslis('ZAAK', { id: a.id, actie: 'afwijzen' }, 'mgr');
  assert.equal(w.db.data.marketingjournaal.ZAAK[0].stap, 'afgewezen');
  assert.equal(w.m.balie.lijst('ANDERE').journaal.regels, 0);
});

/* gezienConcept is de exacte tekst uit de eigen lezing, ook bij aanpassen. */
for (const actie of ['goedkeuren', 'aanpassen']) {
  test('Marketing: een verouderde lezing mag niet ' + actie, () => {
    const ontvangen = [];
    const { m } = wereld({ rtmail: (code, v) => { ontvangen.push(v.concept); return { ok: true }; } });
    m.dossier.zet('ZAAK', DOSSIER, 'manager A');
    const id = m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Het menu van januari.' }, 'manager A').voorstel.id;
    const lees = () => structuredClone(m.balie.lijst('ZAAK').voorstellen.find(v => v.id === id));
    const a = lees(), b = lees();
    assert.ok(m.balie.beslis('ZAAK', { id, actie: 'aanpassen', gezienConcept: b.concept,
      concept: 'Het menu van februari.' }, 'manager B').ok);
    const gewijzigd = lees();
    const oud = m.balie.beslis('ZAAK', { id, actie, gezienConcept: a.concept,
      ...(actie === 'aanpassen' ? { concept: 'Het menu van maart.' } : {}) }, 'manager A');
    assert.deepEqual(ontvangen, [], 'een oud scherm geeft nooit een andere tekst aan de uitgang');
    assert.deepEqual(lees(), gewijzigd, 'een oud scherm overschrijft of behandelt het gewijzigde voorstel niet');
    assert.equal(oud.status, 409);
    const actueel = lees();
    const goed = m.balie.beslis('ZAAK', { id, actie: 'goedkeuren', gezienConcept: actueel.concept }, 'manager A');
    assert.ok(goed.ok, 'na opnieuw lezen kan exact die tekst worden goedgekeurd');
    assert.deepEqual(ontvangen, ['Het menu van februari.']);
  });
}

test('Marketing: goedkeuren zonder bekeken concept publiceert niets', () => {
  const ontvangen = [];
  const { m } = wereld({ rtmail: (code, v) => { ontvangen.push(v.concept); return { ok: true }; } });
  m.dossier.zet('ZAAK', DOSSIER, 'manager');
  const v = m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Een avond aan tafel.' }).voorstel;
  const uit = m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'manager');
  assert.deepEqual(ontvangen, [], 'id en actie bewijzen niet welke tekst de manager zag');
  assert.equal(uit.status, 409);
  assert.equal(m.balie.lijst('ZAAK').voorstellen[0].status, 'wacht');
});

test('Marketing: ontbrekende of anders gespelde gelezen tekst verandert niets', () => {
  const { db, m, saves } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'manager');
  const v = m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Een avond aan tafel.' }).voorstel;
  const voor = structuredClone(db.data), savesVoor = saves();
  for (const actie of ['aanpassen', 'goedkeuren']) {
    for (const gezienConcept of [undefined, null, '', ' Een avond aan tafel.', 'Een avond aan tafel. ']) {
      const uit = m.balie.beslis('ZAAK', { id: v.id, actie, gezienConcept, concept: 'Een nieuwe tekst.' }, 'manager');
      assert.equal(uit.status, 409);
      assert.deepEqual(db.data, voor);
      assert.equal(saves(), savesVoor);
    }
  }
});

test('Marketing: een inmiddels uitgezet dossierkanaal houdt het voorstel op wacht', () => {
  const ontvangen = [];
  const { m } = wereld({ rtmail: (code, v) => { ontvangen.push(v.concept); return { ok: true }; } });
  m.dossier.zet('ZAAK', DOSSIER, 'manager');
  const id = m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Het nieuwe menu.' }).voorstel.id;
  const lees = () => structuredClone(m.balie.lijst('ZAAK').voorstellen.find(v => v.id === id));
  const gezien = lees();
  assert.equal(m.dossier.zet('ZAAK', { ...DOSSIER, versie: 1, uitgangen: ['website'] }, 'manager').versie, 2);
  const uit = m.balie.beslis('ZAAK', { id, actie: 'goedkeuren', gezienConcept: gezien.concept }, 'manager');
  assert.deepEqual(ontvangen, [], 'een oud voorstel kan de actuele kanaalkeuze niet passeren');
  assert.equal(uit.status, 409);
  assert.equal(lees().status, 'wacht');
  assert.equal(lees().concept, gezien.concept);
  m.dossier.zet('ZAAK', { ...DOSSIER, versie: 2 }, 'manager');
  assert.ok(m.balie.beslis('ZAAK', { id, actie: 'goedkeuren', gezienConcept: lees().concept }, 'manager').ok);
  assert.deepEqual(ontvangen, ['Het nieuwe menu.']);
});
