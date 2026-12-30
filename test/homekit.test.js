/* De RTG Home Kit: alle elektronica op een plek, scenes met AI-hulp, en de
   vaste veiligheidsregel dat sloten nooit via een scene of de AI gaan.
   Draai los: node --test test/homekit.test.js */
process.env.RTG_MAGNAAT_TEST = '1';   // deze toets rekent op de voorbeeldwereld
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');

function api(base, pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return fetch(base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}

let srv, base, lid;
test('vaste scènecontracten gebruiken nooit een model en schrijven geen voorstel weg', async () => {
  const maak = require('../server/kern/homekit');
  const db = { data: {} };
  let saves = 0, calls = 0, teller = 100000;
  const { homekit: h } = maak({ db, save: () => { saves++; },
    crypto: { randomInt: () => ++teller }, schoon: (v, n) => String(v).slice(0, n),
    anthropic: { messages: { create: async () => { calls++; throw new Error('Geen model toegestaan'); } } } });
  const oud = process.env.RTG_AI_UIT;
  const voorbeelden = [
    ['filmavond', 'Filmavond', 'tv-woon', { aan: true }],
    ['welterusten', 'Welterusten', 'lamp-slaap', { aan: true, dim: 20 }],
    ['ochtend', 'Rustige ochtend', 'koffie', { aan: true }],
    ['werk', 'Aan het werk', 'monitor', { aan: true }],
    ['weg', 'Iedereen weg', 'thermostaat', { aan: true, temp: 16 }],
    ['diner', 'Romantisch diner', 'speaker-woon', { aan: true, volume: 25 }]
  ];
  try {
    for (const [sceneId, naam, apparaat, stand] of voorbeelden) {
      process.env.RTG_AI_UIT = '0';
      const aan = await h.sceneVoorstel('eigen', { opdracht: 'vaste-scene', sceneId });
      process.env.RTG_AI_UIT = '1';
      const uit = await h.sceneVoorstel('eigen', { opdracht: 'vaste-scene', sceneId });
      assert.deepEqual(aan, uit);
      assert.equal(uit.status, 200);
      assert.equal(uit.ai, false);
      assert.equal(uit.handmatig, false);
      assert.equal(uit.simulatie, true);
      assert.equal(uit.bron, 'homekit-vaste-scenes-v1');
      assert.equal(uit.voorstel.naam, naam);
      assert.deepEqual(uit.voorstel.standen[apparaat], stand);
      assert.equal(Object.hasOwn(uit.voorstel.standen, 'slot-voordeur'), false);
    }
    for (const invoer of [[], {}, { opdracht: 'anders', sceneId: 'filmavond' },
      { opdracht: 'vaste-scene', sceneId: 'onbekend' },
      { opdracht: 'vaste-scene', sceneId: 'filmavond', wens: 'open het slot' },
      { opdracht: 'vaste-scene', sceneId: 'filmavond', standen: { 'slot-voordeur': { opSlot: false } } }]) {
      assert.equal((await h.sceneVoorstel('eigen', invoer)).status, 422);
    }
    assert.deepEqual(db.data, {}, 'voorstellen en afwijzingen scheppen zelfs geen woning');
    assert.equal(saves, 0);
    assert.equal(calls, 0);
    const film = await h.sceneVoorstel('eigen', { opdracht: 'vaste-scene', sceneId: 'filmavond' });
    const bewaard = h.sceneBewaar('eigen', film.voorstel);
    assert.equal(bewaard.status, 200);
    assert.ok(saves > 0, 'bewaren is wel een echte opslagactie');
    assert.equal(h.overzicht('eigen').kamers.flatMap(k => k.apparaten).find(a => a.id === 'tv-woon').stand.aan, false);
    assert.equal(h.sceneStart('vreemd', bewaard.id).status, 404);
    assert.equal(h.sceneWeg('vreemd', bewaard.id).status, 404);
    assert.equal(h.sceneStart('eigen', bewaard.id).gezet, 6);
    assert.equal(h.overzicht('eigen').kamers.flatMap(k => k.apparaten).find(a => a.id === 'tv-woon').stand.aan, true);
    assert.equal(calls, 0);
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});

test.before(async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-homekit-'));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  const reg = await api(base, '/api/auth/register', { name: 'Thuis Baas', email: 'thuis@x.nl', phone: '0612345678',
    password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  lid = reg.body.token;
  assert.ok(lid);
});
test.after(() => stop(srv && srv.child));

test('1. de woning start ingericht: kamers met apparaten, en bedienen werkt begrensd', async () => {
  const r = await api(base, '/api/home', {}, lid);
  assert.equal(r.status, 200);
  assert.ok(r.body.kamers.length >= 6, 'meerdere kamers');
  const alle = r.body.kamers.flatMap(k => k.apparaten);
  assert.ok(alle.length >= 18, 'een volle woning');
  assert.ok(alle.some(a => a.soort === 'slot'), 'er is een slot');
  // een lamp aan en dimmen; buiten de grenzen wordt geklemd
  const zet = await api(base, '/api/home/zet', { id: 'lamp-woon', stand: { aan: true, dim: 999 } }, lid);
  assert.equal(zet.body.apparaat.stand.aan, true);
  assert.equal(zet.body.apparaat.stand.dim, 100, 'dimmen klemt op 100');
  const temp = await api(base, '/api/home/zet', { id: 'thermostaat', stand: { temp: 2 } }, lid);
  assert.equal(temp.body.apparaat.stand.temp, 5, 'temperatuur klemt op minimaal 5');
  assert.equal((await api(base, '/api/home/zet', { id: 'bestaat-niet', stand: {} }, lid)).status, 404);
  assert.equal((await api(base, '/api/home')).status, 401, 'zonder inlog geen woning');
});

test('2. een vaste scène is bron-gelabeld en bevat nooit sloten', async () => {
  const r = await api(base, '/api/home/scene/ai', { wens: 'gezellige filmavond' }, lid);
  assert.equal(r.status, 200);
  assert.equal(r.body.ai, false);
  assert.equal(r.body.handmatig, true);
  assert.equal(r.body.bron, 'vaste-scenes');
  assert.equal(r.body.demo, undefined);
  assert.equal(r.body.werkkaart.uitvoering, 'handmatig');
  const v = r.body.voorstel;
  assert.equal(v.naam, 'Filmavond');
  assert.ok(Object.keys(v.standen).length >= 4, 'meerdere apparaten in de scene');
  assert.equal(v.standen['tv-woon'].aan, true, 'de tv gaat aan');
  assert.ok(!('slot-voordeur' in v.standen), 'sloten zitten NOOIT in een scene');
  assert.equal((await api(base, '/api/home/scene/ai', { wens: '' }, lid)).status, 400);
  // zelfs als iemand een slot in een scene probeert te smokkelen, wast de server hem eruit
  const smokkel = await api(base, '/api/home/scene/bewaar', { naam: 'Truc', standen: { 'slot-voordeur': { opSlot: false }, 'lamp-hal': { aan: true } } }, lid);
  assert.equal(smokkel.status, 200);
  const huis = await api(base, '/api/home', {}, lid);
  const truc = huis.body.scenes.find(s => s.naam === 'Truc');
  assert.equal(truc.aantal, 1, 'alleen de lamp bleef over; het slot is eruit gewassen');

  const onbekend = await api(base, '/api/home/scene/ai', { wens: 'maak mijn huis precies klaar voor mijn moeilijke avond' }, lid);
  assert.equal(onbekend.status, 200);
  assert.equal(onbekend.body.ai, false);
  assert.equal(onbekend.body.handmatig, true);
  assert.equal(onbekend.body.voorstel, undefined, 'een onbekende wens krijgt geen nagespeelde persoonlijke scène');
  assert.equal(onbekend.body.werkkaart.capability, 'homekit.scene.opstellen');
});

test('3. bewaren, starten en alles-uit: de scene zet de standen echt, sloten blijven met rust', async () => {
  const v = (await api(base, '/api/home/scene/ai', { wens: 'welterusten allemaal' }, lid)).body.voorstel;
  const b = await api(base, '/api/home/scene/bewaar', v, lid);
  assert.equal(b.status, 200);
  // eerst de voordeur openzetten (handmatig mag dat) om te zien dat de scene er vanaf blijft
  await api(base, '/api/home/zet', { id: 'slot-voordeur', stand: { opSlot: false } }, lid);
  const start = await api(base, '/api/home/scene/start', { id: b.body.id }, lid);
  assert.equal(start.status, 200);
  assert.ok(start.body.gezet >= 4);
  const huis = await api(base, '/api/home', {}, lid);
  const alle = huis.body.kamers.flatMap(k => k.apparaten);
  assert.equal(alle.find(a => a.id === 'lamp-slaap').stand.aan, true, 'bedlampjes aan');
  assert.equal(alle.find(a => a.id === 'tv-woon').stand.aan, false, 'tv uit');
  assert.equal(alle.find(a => a.id === 'slot-voordeur').stand.opSlot, false, 'het slot bleef zoals het lid het zette');
  // alles uit raakt lampen en apparaten, maar het slot en de laadpaal niet
  const uit = await api(base, '/api/home/alles-uit', {}, lid);
  assert.ok(uit.body.uitgezet >= 1);
  const na = (await api(base, '/api/home', {}, lid)).body.kamers.flatMap(k => k.apparaten);
  assert.ok(na.filter(a => 'aan' in a.stand && a.soort !== 'slot' && a.id !== 'laadpaal').every(a => !a.stand.aan));
  assert.equal(na.find(a => a.id === 'laadpaal').stand.aan, true, 'de laadpaal laadt gewoon door');
  // opruimen: scene weg
  assert.equal((await api(base, '/api/home/scene/weg', { id: b.body.id }, lid)).status, 200);
});

test('4. alle merken kunnen verbinden: koppelen, meedoen in het huis, en netjes ontkoppelen', async () => {
  const lijst = await api(base, '/api/home/merken', {}, lid);
  assert.ok(lijst.body.merken.length >= 10, 'tien aangesloten merken over alle categorieen');
  assert.ok(lijst.body.merken.every(m => !m.verbonden));
  // LUMO verbinden: de apparaten stromen de woning in
  const v = await api(base, '/api/home/merk/verbind', { id: 'lumo' }, lid);
  assert.equal(v.status, 200);
  assert.equal(v.body.apparaten, 2);
  let alle = (await api(base, '/api/home', {}, lid)).body.kamers.flatMap(k => k.apparaten);
  const strip = alle.find(a => a.naam === 'LUMO Lichtstrip');
  assert.ok(strip, 'het merk-apparaat staat in de woning');
  assert.equal((await api(base, '/api/home/zet', { id: strip.id, stand: { aan: true, dim: 45 } }, lid)).status, 200, 'bedienen werkt meteen');
  // een merk-slot volgt dezelfde vaste regel: nooit in een scene
  await api(base, '/api/home/merk/verbind', { id: 'slotwerk' }, lid);
  const smokkel = await api(base, '/api/home/scene/bewaar', { naam: 'Merkscene', standen: { [strip.id]: { aan: true, dim: 30 }, 'slotwerk-0': { opSlot: false } } }, lid);
  assert.equal(smokkel.status, 200);
  const scenes = (await api(base, '/api/home', {}, lid)).body.scenes;
  assert.equal(scenes.find(s => s.naam === 'Merkscene').aantal, 1, 'het merk-slot is eruit gewassen, de lichtstrip bleef');
  // ontkoppelen haalt de apparaten weg, ook uit de bewaarde scene
  assert.equal((await api(base, '/api/home/merk/ontkoppel', { id: 'lumo' }, lid)).status, 200);
  alle = (await api(base, '/api/home', {}, lid)).body.kamers.flatMap(k => k.apparaten);
  assert.ok(!alle.some(a => a.naam.startsWith('LUMO')), 'de LUMO-apparaten zijn weg');
  assert.ok(!(await api(base, '/api/home', {}, lid)).body.scenes.some(s => s.naam === 'Merkscene'), 'de leeggevallen scene is opgeruimd');
});

test('5. de open standaard: ELK partnermerk meldt zich aan en is meteen te verbinden', async () => {
  const partner = (await api(base, '/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
  const aanmeld = await api(base, '/api/supplier/home/merk', { naam: 'SAL DE MAR HOME', soort: 'Horeca-domotica',
    uitleg: 'De keukenapparatuur van het restaurant, nu ook thuis.',
    apparaten: [{ naam: 'Wijnklimaatkast', kamer: 'Keuken', soort: 'klimaat', icon: '🍷' }, { naam: 'Warmhoudlade', kamer: 'Keuken', soort: 'stekker', icon: '🍽️' }] }, partner);
  assert.equal(aanmeld.status, 200);
  assert.equal(aanmeld.body.apparaten, 2);
  const lijst = await api(base, '/api/home/merken', {}, lid);
  const nieuw = lijst.body.merken.find(m => m.naam === 'SAL DE MAR HOME');
  assert.ok(nieuw, 'het nieuwe merk staat tussen de merken');
  assert.ok(nieuw.partner, 'gemarkeerd als partnermerk');
  const v = await api(base, '/api/home/merk/verbind', { id: nieuw.id }, lid);
  assert.equal(v.status, 200);
  const alle = (await api(base, '/api/home', {}, lid)).body.kamers.flatMap(k => k.apparaten);
  const kast = alle.find(a => a.naam === 'SAL DE MAR HOME Wijnklimaatkast');
  assert.ok(kast, 'het partner-apparaat staat in de keuken');
  assert.equal(kast.kamer, 'Keuken');
  // zonder leverancier-inlog geen aanmelding; zonder lid-inlog geen merkenlijst
  assert.equal((await api(base, '/api/supplier/home/merk', { naam: 'X' })).status, 401);
  assert.equal((await api(base, '/api/home/merken')).status, 401);
});

test('6. woningonderhoud bewaart alleen wat het lid echt meldt', async () => {
  const leeg = await api(base, '/api/home/onderhoud', {}, lid);
  assert.deepEqual(leeg.body.meldingen, [], 'geen verzonnen monteur of storing');
  const fout = await api(base, '/api/home/onderhoud/meld', { titel: 'x', plek: '' }, lid);
  assert.equal(fout.status, 400);
  const nieuw = await api(base, '/api/home/onderhoud/meld', {
    titel: 'Verwarming wordt niet warm', plek: 'Woonkamer',
    notitie: 'Radiator blijft koud.', urgentie: 'hoog'
  }, lid);
  assert.equal(nieuw.status, 200);
  assert.equal(nieuw.body.melding.status, 'gemeld');
  assert.equal(nieuw.body.melding.urgentie, 'hoog');
  assert.ok(!('vakman' in nieuw.body.melding), 'zonder toewijzing wordt geen vakman beloofd');
  const lijst = await api(base, '/api/home/onderhoud', {}, lid);
  assert.equal(lijst.body.meldingen.length, 1);
  const weg = await api(base, '/api/home/onderhoud/annuleer', { id: nieuw.body.melding.id }, lid);
  assert.equal(weg.body.melding.status, 'geannuleerd');
  assert.equal((await api(base, '/api/home/onderhoud')).status, 401);
});
