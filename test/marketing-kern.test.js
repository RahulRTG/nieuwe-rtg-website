/* Het marketingteam van een zaak, de motor (server/kern/marketing/,
   MARKETING.md par. 1 en 2). Deze toets houdt vast:
     - het merkdossier is versiegebonden en append-only, en een verouderde
       versie geeft 409 in plaats van stil te overschrijven;
     - de huisregels staan vast en houden goedkeuren tegen;
     - een voorstel verandert NIETS buiten de balie (MARKETING.md par. 4, de
       proef die dit eerlijk houdt);
     - een geslaagd besluit is een eindpunt, en een uitgang die weigert of niet is
       aangesloten zet het voorstel met de reden terug op de balie.
   Hoe versies, momenten en terugnemen werken staat in marketing-besluit.test.js.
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
  const { m } = wereld({ website: () => ({ ok: true }) });
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Laatste kans: alleen vandaag!' }).voorstel;
  assert.deepEqual(v.treffers.map((t) => t.id), ['geen-urgentie']);
  const r = m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr');
  assert.equal(r.status, 422);
  assert.equal(m.balie.lijst('ZAAK').voorstellen[0].status, 'wacht');
  const na = m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', concept: 'Een rustige avond bij ons.' }, 'mgr').voorstel;
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', versie: na.versie }, 'mgr').voorstel.status, 'goedgekeurd');
});

test('9. woorden die de zaak zelf niet gebruikt, houden goedkeuren ook tegen', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Lekker goedkoop eten.' }).voorstel;
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }).status, 422);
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

test('12. een niet-aangesloten uitgang zegt dat, en het voorstel wacht weer; extern is van de ondernemer', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const w = m.balie.voorstel('ZAAK', { soort: 'pagina', uitgang: 'website', concept: 'Over ons.' }).voorstel;
  const e = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'extern', concept: 'Onze zomer.' }).voorstel;
  const rw = m.balie.beslis('ZAAK', { id: w.id, actie: 'goedkeuren' }).voorstel;
  const re = m.balie.beslis('ZAAK', { id: e.id, actie: 'goedkeuren' }).voorstel;
  assert.equal(rw.uitgevoerd, false);
  assert.equal(rw.status, 'wacht');
  assert.match(rw.uitgangReden, /niet aangesloten/);
  assert.equal(re.uitgevoerd, false);
  assert.equal(re.status, 'goedgekeurd');
  assert.match(re.uitgangReden, /zelf te plaatsen/);
});

test('13. een aangesloten uitgang krijgt het voorstel pas na goedkeuring', () => {
  const ontvangen = [];
  const { m } = wereld({ rtmail: (code, v) => { ontvangen.push([code, v.concept]); return { ok: true }; } });
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Een rustige avond.' }).voorstel;
  assert.equal(ontvangen.length, 0);
  const r = m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr');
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
  const { db, m } = wereld({ rtmail: () => ({ ok: true }) });
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Een rustige avond.' }, 'mgr').voorstel;
  m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', concept: 'Een stille avond.' }, 'mgr');
  m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', versie: 2 }, 'mgr');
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

test('18. wat u een agent meegeeft is te lang of gaat heel mee, en wat hij schreef zegt hoe het ontstond', async () => {
  const { db, m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const vraag = (b) => m.agents.schrijf('ZAAK', { agent: 'pagina', onderwerp: 'O', kern: 'K', ...b }, 'mgr');
  for (const [veld, max, wat] of [['onderwerp', 120, 'Het onderwerp'], ['kern', 1500, 'De kern van de boodschap'], ['oproep', 200, 'De oproep']]) {
    const r = await vraag({ [veld]: 'a'.repeat(max + 1) });
    assert.deepEqual([r.status, r.error], [400, wat + ' is hooguit ' + max + ' tekens; dit zijn er ' + (max + 1) + '. Er is niets bewaard.']);
  }
  assert.equal('marketingbalie' in db.data, false);
  const heel = await vraag({ kern: 'a'.repeat(1500) });
  assert.equal(heel.voorstel.concept, '# O\n\n' + 'a'.repeat(1500));
  assert.equal(heel.voorstel.bron.werkwijze, 'opzet');
  const zelf = m.balie.voorstel('ZAAK', { soort: 'pagina', uitgang: 'website', concept: '# O', werkwijze: 'lokaal model' }, 'mgr').voorstel;
  assert.equal(zelf.bron.werkwijze, undefined, 'eigen tekst: geen agent en geen model, ook niet als het verzoek dat zegt');
});

test('19. een te lang merkdossier wordt geweigerd met het getal, en verandert niets', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const zet = (b) => m.dossier.zet('ZAAK', { ...DOSSIER, versie: 1, ...b }, 'mgr');
  const voice = (v) => ({ voice: { aanspreekvorm: 'u', ...v } });
  const rij = (n, w) => Array.from({ length: n }, (x, i) => (w || 'woord') + i);
  for (const [body, zin] of [
    [voice({ voorbeelden: rij(11) }), /^Hooguit 10 voorbeeldzinnen; dit zijn er 11\. Er is niets bewaard\.$/],
    [voice({ nietWoorden: rij(31) }), /^Hooguit 30 woorden die u nooit gebruikt; dit zijn er 31\./],
    [voice({ welWoorden: ['kort', 'b'.repeat(41)] }), /^Een van de woorden die bij u passen is langer dan 40 tekens: "b{40}\.\.\."\./],
    [{ regels: rij(21) }, /^Hooguit 20 eigen regels; dit zijn er 21\./],
    [{ regels: ['c'.repeat(201)] }, /^Een van de eigen regels is langer dan 200 tekens/],
    [{ publiek: 'd'.repeat(1001) }, /^Voor wie u schrijft is hooguit 1000 tekens; dit zijn er 1001\./]
  ]) {
    const r = zet(body);
    assert.equal(r.status, 400);
    assert.match(r.error, zin);
  }
  assert.equal(m.dossier.lees('ZAAK').versie, 1);
  const past = zet({ regels: rij(20), publiek: 'd'.repeat(1000), ...voice({ voorbeelden: rij(10), nietWoorden: [...rij(30), ' ', ''] }) });
  assert.equal(past.versie, 2, 'precies op de grens past; een lege regel telt niet mee');
  assert.deepEqual([past.dossier.regels.length, past.dossier.voice.voorbeelden.length, past.dossier.voice.nietWoorden.length], [20, 10, 30]);
});
