/* HET API-SPOOR STAPSGEWIJS (server/pg/spoorstand-api.js) geeft teken voor teken wat de gewone samenvoeging
   (server/pg/verzoekspoor-api.js) geeft: over willekeurige reeksen, met de ring, met een andere server ertussen en met
   een AVG-wissing die tegelijk loopt. Het echte journaal schrijft de regels. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakJournaal } = require('../server/kern/command/journaal');
const { mergeApiSpoor } = require('../server/pg/verzoekspoor-api');
const { commandHeel } = require('../server/lib/zegelketen');
const spoorstand = require('../server/pg/spoorstand-api');
const aanhang = require('../server/db/aanhang');

const kopie = (v) => JSON.parse(JSON.stringify(v));
const LEEG = '{"commandJournaal":[],"commandJournaalTotaal":0}';
/* Een vaste, herhaalbare worp. */
const worp = (zaad) => () => { zaad = (zaad * 1103515245 + 12345) % 2147483648; return zaad / 2147483648; };
const journaal = (vak, extra) => maakJournaal({ save: null, crypto, vak: () => vak, ...extra });
const regel = (wie, i) => ({ actor: wie, actie: 'POST /api/x/' + i, niveau: 'api', uitslag: '200', reden: 'proef "' + i + '" ünï' });

/* Wat een verzoek zou schrijven, langs beide wegen: los (kernen) en in een eigen werkkopie (ons). */
function verzoek(basis, regels) {
  const kernen = [], ons = kopie(basis);
  const los = journaal(basis, { erbij: { kan: () => true, zet: (k) => kernen.push(k) } });
  for (const r of regels) los.noteer(r);
  const ctx = { aanhang: new Map([['apiSpoor', { basis, kernen: kernen.slice() }]]) };
  aanhang.giet(ctx, { sleutel: 'apiSpoor', waarde: ons });
  return { kernen, ons };
}

test('dezelfde tekst als de gewone samenvoeging, over willekeurige reeksen en twee servers', () => {
  for (let zaad = 1; zaad <= 12; zaad++) {
    const r = worp(zaad), servers = [spoorstand.maak(), spoorstand.maak()];
    let db = LEEG;
    const standen = [db];
    for (let stap = 0; stap < 40; stap++) {
      const s = servers[r() < 0.5 ? 0 : 1];
      const basis = JSON.parse(standen[Math.max(0, standen.length - 1 - Math.floor(r() * 3))]);   // soms een oudere stand
      const { kernen, ons } = verzoek(basis, Array.from({ length: 1 + Math.floor(r() * 3) }, (_, i) => regel('user-' + Math.floor(r() * 4), stap * 10 + i)));
      const uit = s.schrijf(db, kernen, basis), oud = JSON.stringify(mergeApiSpoor(basis, ons, JSON.parse(db)));
      assert.equal(uit.dbJson, oud, 'zaad ' + zaad + ' stap ' + stap);
      assert.equal(JSON.stringify(uit.waarde), oud);
      if (r() < 0.1) continue;   // teruggedraaid: de stand mag niet mee zijn gegaan
      uit.vast(); db = uit.dbJson; standen.push(db);
      assert.equal(JSON.stringify(servers[0].lees(db)), db); assert.equal(servers[0].is(servers[0].lees(db), db), true);
    }
    assert.equal(commandHeel(JSON.parse(db).commandJournaal), true);
  }
});

test('de ring van vijfduizend: de oudste gaan eraf, de teller loopt door, en een andere server volgt', () => {
  const vol = JSON.parse(LEEG), j = journaal(vol);
  for (let i = 0; i < 4998; i++) j.noteer(regel('user-1', i));
  const a = spoorstand.maak(), b = spoorstand.maak();
  let db = JSON.stringify(vol); b.lees(db);
  for (let i = 0; i < 4; i++) {
    const basis = JSON.parse(db), { kernen, ons } = verzoek(basis, [regel('user-2', i), regel('user-3', i)]);
    const uit = a.schrijf(db, kernen, basis);
    assert.equal(uit.dbJson, JSON.stringify(mergeApiSpoor(basis, ons, basis)));
    uit.vast(); db = uit.dbJson;
    const bekend = b.stand().rijen, gelezen = b.lees(db);
    assert.equal(JSON.stringify(gelezen), db);
    assert.equal(gelezen.commandJournaal[100] === bekend[100 + bekend.length + 2 - gelezen.commandJournaal.length], true, 'bekende regels worden niet opnieuw ontleed');
  }
  const eind = JSON.parse(db);
  assert.equal(eind.commandJournaal.length, 5000); assert.equal(eind.commandJournaalTotaal, 5006);
});

test('wie zich intussen liet wissen, komt niet terug met een verzoek dat nog onderweg was', () => {
  const vak = JSON.parse(LEEG), j = journaal(vak);
  for (let i = 0; i < 6; i++) j.noteer(regel(i % 2 ? 'user-weg' : 'user-blijft', i));
  const basis = kopie(vak), s = spoorstand.maak(); s.lees(JSON.stringify(basis));
  j.wisActor('user-weg', 'proef'); j.noteer(regel('user-blijft', 7));
  const db = JSON.stringify(vak);
  const { kernen, ons } = verzoek(basis, [regel('user-weg', 8), regel('user-blijft', 9)]);
  const uit = s.schrijf(db, kernen, basis);
  assert.equal(uit.dbJson, JSON.stringify(mergeApiSpoor(basis, ons, JSON.parse(db))));
  assert.equal(uit.dbJson.includes('user-weg'), false);
  assert.deepEqual(uit.waarde.commandJournaal.slice(-2).map((x) => x.actor), ['gewist', 'user-blijft']);
  assert.equal(commandHeel(uit.waarde.commandJournaal), true);
});

test('een regel die in de database is bijgesteld, wordt nagerekend en weigert', () => {
  const vak = JSON.parse(LEEG), j = journaal(vak);
  for (let i = 0; i < 5; i++) j.noteer(regel('user-1', i));
  const s = spoorstand.maak(), db = JSON.stringify(vak); s.lees(db);
  const { kernen } = verzoek(vak, [regel('user-1', 9)]);
  const erbij = kopie(vak); journaal(erbij).noteer(regel('user-1', 5));   // zo ziet een echte regel erbij eruit
  for (const doe of [
    (v) => { v.commandJournaal[2].actor = 'x'; },
    (v) => { v.commandJournaal.push({ ...v.commandJournaal[4], id: 'nep' }); v.commandJournaalTotaal++; },
    (v) => { Object.assign(v, kopie(erbij)); v.commandJournaal[2].actor = 'user-9'; }]) {
    const nep = kopie(vak); doe(nep); s.lees(db);   // steeds vanaf de bekende stand
    assert.throws(() => s.schrijf(JSON.stringify(nep), kernen, vak), (e) => e.code === 'PG_AUDIT_KETEN_GEBROKEN');
  }
  const uit = s.schrijf(db, kernen, vak); uit.vast();
  uit.waarde.commandJournaal.length = 0;   // het gedeelde geheugen is van de server en kan veranderen
  assert.equal(JSON.stringify(s.lees(uit.dbJson)), uit.dbJson);
  assert.equal(JSON.parse(s.schrijf(db, kernen, vak).dbJson).commandJournaalTotaal, 6);
});

test('een andere vorm (extra veld, andere volgorde, leeg) gaat de lange weg met dezelfde uitkomst', () => {
  const vak = { commandJournaalTotaal: 0, extra: { a: 1 }, commandJournaal: [] }; journaal(vak).noteer(regel('user-1', 1));
  for (const basis of [vak, JSON.parse(LEEG)]) {
    const { kernen, ons } = verzoek(basis, [regel('user-2', 2)]), db = JSON.stringify(basis);
    const uit = spoorstand.maak().schrijf(db, kernen, basis);
    assert.equal(uit.dbJson, JSON.stringify(mergeApiSpoor(basis, ons, JSON.parse(db))));
    assert.equal(JSON.stringify(uit.waarde), uit.dbJson);
  }
});
