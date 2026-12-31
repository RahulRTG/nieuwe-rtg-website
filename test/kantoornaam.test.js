/* WIE HET DEED, KOMT UIT DE SESSIE. Bij het aftekenen van een voornemen telde een getypte naam als
   tweede handtekening: wie zijn eigen aanvraag wilde goedkeuren, typte een ander. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const envelop = require('../server/opzet/envelop');

function monteer(module, kern, db) {
  const routes = {}, audit = [];
  const app = { post: (pad, ...h) => { routes[pad] = h.at(-1); } };
  const veilig = async (res, werk) => res.json(await werk());
  require('../server/routes/kantoren/geld/' + module)({ app, kern, veilig, db: db || { data: {} }, save() {},
    officeAuth() {}, boardroomAuth() {}, afdelingen: { audit: (wie, wat) => audit.push({ wie, wat }) } });
  return { audit, doe: async (pad, lijf, wie) => {
    const req = { body: lijf, get: () => '' }; let uit;
    if (wie) envelop.zet(req, { soort: 'kantoor', id: wie, identiteit: 'opNaam' });
    await routes[pad](req, { json: r => { uit = r; } });
    return uit;
  } };
}

test('een voornemen wordt afgetekend door de sessie, wat er ook getypt is', async () => {
  const gezien = [];
  const v = monteer('commercie', { voornemens: {
    tekenAf: (id, o) => { gezien.push(o.door); return o.door === 'user-1' ? { status: 400, error: 'dezelfde persoon' } : { ok: true, voornemen: { totaalCenten: 100 } }; },
    staak: (id, reden, wie) => { gezien.push(wie); return { ok: true }; } },
  handhavingSchaduw: { zetModus: (id, modus, wie) => { gezien.push(wie); return { ok: true }; } } });
  const zelf = await v.doe('/api/office/voornemen/teken', { id: 'v1', naam: 'Iemand Anders' }, 'user-1');
  assert.match(zelf.error, /dezelfde persoon/, 'de aanvrager tekent niet zijn eigen voornemen af');
  assert.equal((await v.doe('/api/office/voornemen/teken', { id: 'v1' }, 'user-2')).ok, true, 'een ander wel, zonder iets te typen');
  assert.equal((await v.doe('/api/office/voornemen/teken', { id: 'v1', naam: 'Iemand Anders' }, null)).status, 400, 'zonder sessie op naam tekent er niemand');
  await v.doe('/api/office/voornemen/staak', { id: 'v1', naam: 'Iemand Anders' }, 'user-2');
  await v.doe('/api/office/handhaving/zet', { id: 'r', modus: 'schaduw', naam: 'Iemand Anders' }, 'user-2');
  assert.deepEqual(gezien, ['user-1', 'user-2', 'user-2', 'user-2']);
  assert.ok(v.audit.length === 3 && v.audit.every(a => a.wie === 'user-2'), 'en het logboek noemt wie er was ingelogd');
});

test('een onderdeel dichtzetten en vrijgeven staat op naam van de sessie', async () => {
  const gezien = [];
  const g = monteer('capgezondheid', { capGezondheid: { quarantaine: (c, r, wie) => { gezien.push(wie); return { ok: true }; },
    geefVrij: (c, wie) => { gezien.push(wie); return { ok: true }; } } });
  await g.doe('/api/office/gezondheid/quarantaine', { cap: 'x', reden: 'proef', naam: 'Iemand Anders' }, 'user-3');
  await g.doe('/api/office/gezondheid/vrij', { cap: 'x', naam: 'Iemand Anders' }, 'user-3');
  assert.deepEqual(gezien.concat(g.audit.map(a => a.wie)), ['user-3', 'user-3', 'user-3', 'user-3']);
});
