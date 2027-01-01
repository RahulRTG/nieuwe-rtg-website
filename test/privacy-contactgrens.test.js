/* De bestaande contactengine mag na een wacht geen ingetrokken sessie, oude
   PIN of verlopen code alsnog gebruiken. Zoeken respecteert actuele blokkades
   en weigert uitlevering wanneer de bronbevoegdheid onderweg vervalt. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const maak = require('../server/kern/sociaal');
function fixture(t) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-contactgrens-'));
  const dyncode = require('../server/kern/dyncode')({ crypto, dataDir:map });
  const begonnen = Promise.withResolvers(), hervat = Promise.withResolvers();
  let actief = true;
  const db = { data:{ connections:[], blocks:[], reports:[], memberChats:{}, contactPins:{} } };
  const kaart = h => ({ codename:'Lid ' + h, tier:'rtg' });
  const wacht = async () => { begonnen.resolve(); await hervat.promise; };
  const sociaal = maak({ db, save() {}, sseToCustomer() {}, crypto, media:{},
    rtf:{ profielInfoVanHandle:() => null, socialProfielen:() => [] },
    gidsHaal:kaart, gidsHaalWacht:async h => { await wacht(); return kaart(h); },
    gidsZoekCodenaam:async () => { await wacht(); return [{ key:'B', ...kaart('B') }]; },
    dyncodeGeef:() => dyncode });
  t.after(async () => { await sociaal.liveSluit(); fs.rmSync(map, { recursive:true, force:true }); });
  return { sociaal, db, dyncode, begonnen:begonnen.promise, hervat:() => hervat.resolve(),
    context:{ authority:() => actief }, intrek:() => { actief = false; } };
}
test('codenaam: intrekking tijdens bronlezing voorkomt opslag en verzoek', async t => {
  const f = fixture(t), p = f.sociaal.socialVerbind('A', 'B', false, null, f.context);
  await f.begonnen; f.intrek(); f.hervat();
  assert.equal((await p).status, 401); assert.deepEqual(f.db.data.connections, []);
});
for (const actie of ['sessie', 'pin', 'noodslot']) test('PIN: ' + actie + ' gewijzigd tijdens bronlezing weigert verbinding', async t => {
  const f = fixture(t), pin = f.sociaal.pinVan('B');
  const gezien = f.sociaal.pinZoek('A', pin);
  const p = f.sociaal.pinVerbind('A', pin, gezien.bevestiging, f.context);
  await f.begonnen;
  if (actie === 'sessie') f.intrek();
  if (actie === 'pin') f.sociaal.pinVernieuw('B');
  if (actie === 'noodslot') f.sociaal.pinUit('B', true, { bevroren:true });
  f.hervat(); assert.equal((await p).status, 401); assert.deepEqual(f.db.data.connections, []);
});
test('levende code: sessie-intrekking tijdens bronlezing voorkomt verbinding', async t => {
  const f = fixture(t), code = await f.sociaal.liveMaak('B');
  const gezien = await f.sociaal.liveKijk('A', code.token);
  const p = f.sociaal.liveVerbind('A', code.token, gezien.bevestiging, f.context);
  await f.begonnen; f.intrek(); f.hervat();
  assert.equal((await p).status, 401); assert.deepEqual(f.db.data.connections, []);
});
test('een ongewijzigde bevoegdheid verbindt via dezelfde engine', async t => {
  const f = fixture(t), p = f.sociaal.socialVerbind('A', 'B', false, null, f.context);
  await f.begonnen; f.hervat();
  assert.equal((await p).ok, true); assert.equal(f.db.data.connections.length, 1);
});
test('zoeken levert geen personen na intrekking', async t => {
  const f = fixture(t), p = f.sociaal.socialZoek('A', 'Lid', f.context);
  await f.begonnen; f.intrek(); f.hervat(); assert.deepEqual(await p, []);
});
test('blokkeren tijdens zoeken sluit de treffer af', async t => {
  const f = fixture(t), p = f.sociaal.socialZoek('A', 'Lid', f.context);
  await f.begonnen; f.sociaal.blokkeer('A', 'B'); f.hervat(); assert.deepEqual(await p, []);
});
