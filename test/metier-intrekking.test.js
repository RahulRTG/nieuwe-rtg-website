'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = opties => {
  opties.db.writable = true;
  return require('../server/kern/metier/bewijs')({ ...opties,
    bewerkCollectie: require('../server/db/collectie-bewerken')({ store: 'json', db: opties.db,
      saveDuurzaam: () => ({ duurzaam: true }) }) });
};

for (const opnieuw of [false, true]) test('intrekking tijdens inzage blokkeert de oude aanvraag, herverlening=' + opnieuw, { timeout: 10000 }, async () => {
  let hervat, begonnen;
  const wacht = new Promise(r => { hervat = r; });
  const gestart = new Promise(r => { begonnen = r; });
  let naamLezingen = 0;
  const db = { data: {} };
  const k = maak({ db, save() {}, findSupplier: () => ({ name: 'Zaak' }),
    accounts: { getUserById: () => ({ id: 1 }), realNameOf() { naamLezingen++; return 'PRIVE-NAAM'; } },
    keyVanCodenaam: async () => ({ key: 'user-1', codename: 'Valk' }),
    inzagelog: { async noteerVast() { begonnen(); await wacht; return { ok: true }; } } });
  assert.equal((await k.geefVrij('user-1', 'ZAAK', 'Sollicitatie')).ok, true);
  const bezig = k.naamVoorZaak('ZAAK', 'Valk', { authority: () => true });
  await gestart;
  await k.trekIn('user-1', 'ZAAK');
  if (opnieuw) await k.geefVrij('user-1', 'ZAAK', 'Andere sollicitatie');
  hervat();
  const uit = await bezig;
  assert.equal(uit.status, 403);
  assert.equal(naamLezingen, 0, 'geen naam uit de kluis na intrekking');
  assert.doesNotMatch(JSON.stringify(uit), /PRIVE-NAAM/);
  assert.equal(k.mijnToestemmingen('user-1').inzage[0].gelukt, false);
  if (opnieuw) assert.equal((await k.naamVoorZaak('ZAAK', 'Valk', { authority: () => true })).naam, 'PRIVE-NAAM');
});


for (const context of [undefined, null, {}, { authority: () => false },
  { authority: () => ({ ok: true }) }, { authority: () => { throw Error('storing'); } }])
  test('zonder actuele werkgeversbevoegdheid geen naamlookup: ' + String(context?.authority), async () => {
    let zoek = 0;
    const k = maak({ db: { data: {} }, save() {}, keyVanCodenaam: async () => { zoek++; return null; } });
    assert.equal((await k.naamVoorZaak('ZAAK', 'Valk', context)).status, 403);
    assert.equal(zoek, 0);
  });

for (const grens of ['zoek', 'audit', 'vervanging']) test('werkgeversbevoegdheid ingetrokken tijdens ' + grens, { timeout: 10000 }, async () => {
  let hervat, begonnen, actief = true, naamLezingen = 0;
  const wacht = new Promise(r => { hervat = r; });
  const gestart = new Promise(r => { begonnen = r; });
  const pauze = async waar => { if ((grens === 'vervanging' ? 'audit' : grens) === waar) { begonnen(); await wacht; } };
  const k = maak({ db: { data: {} }, save() {}, findSupplier: () => ({ name: 'Zaak' }),
    accounts: { getUserById: () => ({ id: 1 }), realNameOf() { naamLezingen++; return 'PRIVE-NAAM'; } },
    keyVanCodenaam: async () => { await pauze('zoek'); return { key: 'user-1', codename: 'Valk' }; },
    inzagelog: { async noteerVast() { await pauze('audit'); return { ok: true }; } } });
  assert.equal((await k.geefVrij('user-1', 'ZAAK', 'Sollicitatie')).ok, true);
  const context = { authority: () => actief };
  const bezig = k.naamVoorZaak('ZAAK', 'Valk', context);
  await gestart;
  actief = false;
  if (grens === 'vervanging') context.authority = () => true;
  hervat();
  const uit = await bezig;
  assert.equal(uit.status, 403);
  assert.equal(naamLezingen, 0);
  assert.doesNotMatch(JSON.stringify(uit), /PRIVE-NAAM/);
  actief = true;
  assert.equal((await k.naamVoorZaak('ZAAK', 'Valk', context)).naam, 'PRIVE-NAAM');
  assert.equal(naamLezingen, 1, 'bevoegde nieuwe aanvraag blijft werken');
});
