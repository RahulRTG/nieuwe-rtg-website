'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/metier/bewijs');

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
  assert.equal(k.geefVrij('user-1', 'ZAAK', 'Sollicitatie').ok, true);
  const bezig = k.naamVoorZaak('ZAAK', 'Valk');
  await gestart;
  k.trekIn('user-1', 'ZAAK');
  if (opnieuw) k.geefVrij('user-1', 'ZAAK', 'Andere sollicitatie');
  hervat();
  const uit = await bezig;
  assert.equal(uit.status, 403);
  assert.equal(naamLezingen, 0, 'geen naam uit de kluis na intrekking');
  assert.doesNotMatch(JSON.stringify(uit), /PRIVE-NAAM/);
  assert.equal(k.mijnToestemmingen('user-1').inzage[0].gelukt, false);
  if (opnieuw) assert.equal((await k.naamVoorZaak('ZAAK', 'Valk')).naam, 'PRIVE-NAAM');
});
