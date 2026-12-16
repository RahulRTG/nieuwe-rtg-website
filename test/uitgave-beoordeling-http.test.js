'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/ondernemen');
const PAD = { beeld: '/api/bedrijf/uitgave/beoordeling', intrekken: '/api/bedrijf/uitgave/goedkeuring/intrekken', maak: '/api/bedrijf/uitgave/maak', keur: '/api/bedrijf/keur', betaald: '/api/bedrijf/uitgave/betaald' };
let f, fi, betaler;
test.before(async () => { f = await fixture(); fi = await f.lid('Fiatteur', ['directie']); betaler = await f.lid('Betaler', ['directie']); });
test.after(async () => { if (f) await f.sluit(); });
const roep = (pad, b, wie = f.eigenaar.context) => f.api(PAD[pad], { ...wie, ...b });
const invoer = n => ({ omschrijving: 'Leveranciersfactuur ' + n, begunstigde: 'Leverancier', bedrag: 120, iban: 'NL91ABNA0417164300', factuur: 'INK-' + n, idem: crypto.randomUUID() });
async function maak(n) { const r = await roep('maak', invoer(n)); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.uitgave.id; }
async function keur(id, wie = fi.context) { const r = await roep('keur', { id, soort: 'uitgave', recht: 'geld.goedkeuren', idem: crypto.randomUUID() }, wie); assert.equal(r.status, 200, JSON.stringify(r.body)); }
async function beeld(id, wie = fi.context) { const r = await roep('beeld', { id }, wie); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; }
test('dubbele facturen stoppen over personen, nieuwe sleutels en een harde herstart', async () => {
  const b = invoer('dubbel'), [a, retry] = await Promise.all([roep('maak', b), roep('maak', b)]);
  assert.equal(a.status, 200); assert.equal(retry.body.uitgave.id, a.body.uitgave.id);
  await f.herstart();
  const dubbel = await roep('maak', { ...b, bedrag: 999, begunstigde: 'Anders gespeld', idem: crypto.randomUUID() }, fi.context);
  assert.equal(dubbel.status, 409); assert.equal(dubbel.body.uitgaveId, a.body.uitgave.id);
  const lijst = await f.api('/api/bedrijf/uitgaven', fi.context);
  assert.equal(lijst.body.uitgaven.filter(u => u.factuur === b.factuur).length, 1);
});
test('intrekking bewaart reden, blokkeert betalen en overleeft gelijktijdige herhaling en herstarts', async () => {
  const id = await maak('intrek'); await keur(id); const v = await beeld(id);
  const b = { id, goedkeuringId: v.goedkeuringen[0].id, versie: v.versie, reden: 'Levering blijkt nog niet compleet', akkoord: true, idem: crypto.randomUUID() };
  const [a, retry] = await Promise.all([roep('intrekken', b, fi.context), roep('intrekken', b, fi.context)]);
  assert.equal(a.status, 200, JSON.stringify(a.body)); assert.deepEqual(retry.body, a.body);
  assert.equal(a.body.uitgave.stand, 'wacht op goedkeuring');
  assert.equal((await roep('betaald', { id, kenmerk: 'onterecht' }, betaler.context)).status, 409);
  await f.herstart(); assert.deepEqual((await roep('intrekken', b, fi.context)).body, a.body);
  const na = await beeld(id); assert.equal(na.goedkeuringen[0].ingetrokken.reden, b.reden); assert.equal(na.uitgave.betaald, null);
  await keur(id); const opnieuw = await beeld(id); assert.equal(opnieuw.uitgave.stand, 'goedgekeurd'); assert.equal(opnieuw.goedkeuringen.length, 2);
  assert.equal((await roep('intrekken', { ...b, goedkeuringId: opnieuw.goedkeuringen[1].id, idem: crypto.randomUUID() }, fi.context)).status, 409);
  await f.herstart(); assert.equal((await beeld(id)).uitgave.stand, 'goedgekeurd');
});
test('rolintrekking, vreemde werkruimte en ingetrokken financiële rechten blijven vóór oude bonnen staan', async () => {
  const id = await maak('rechten'); await keur(id); const v = await beeld(id);
  const outsider = await f.lid('Administratie', ['financieel']);
  const b = { id, goedkeuringId: v.goedkeuringen[0].id, versie: v.versie, reden: 'Controle', akkoord: true, idem: crypto.randomUUID() };
  assert.equal((await roep('intrekken', b, outsider.context)).status, 403);
  const eigenGoed = await roep('intrekken', b, fi.context); assert.equal(eigenGoed.status, 200);
  await keur(id);
  assert.equal((await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: fi.id, rollen: ['projectleider'] })).status, 200);
  assert.equal((await roep('intrekken', b, fi.context)).status, 403);
  assert.equal((await roep('betaald', { id, kenmerk: 'geen-mandaat' }, betaler.context)).status, 409);
  assert.equal((await beeld(id, betaler.context)).uitgave.stand, 'wacht op goedkeuring');
  await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: fi.id, rollen: ['directie'] });
  assert.equal((await beeld(id)).uitgave.stand, 'wacht op goedkeuring', 'nieuwe roltoekenning herstelt geen oud akkoord');
  await keur(id); assert.equal((await beeld(id)).uitgave.stand, 'goedgekeurd');
  const elders = await f.maakRuimte('Ander bedrijf');
  assert.equal((await roep('beeld', { id }, { werkruimte: elders.werkruimte, beheerToken: elders.beheerToken })).status, 404);
});
test('intrekken vraagt actuele versie, reden en bevestiging en herschrijft geen betaalnotitie', async () => {
  const id = await maak('invoer'); await keur(id); const v = await beeld(id);
  const b = { id, goedkeuringId: v.goedkeuringen[0].id, versie: v.versie, reden: 'Factuur ter controle', akkoord: true };
  for (const extra of [{ akkoord: false }, { reden: '' }, { reden: 'x'.repeat(501) }, { versie: 'oud' }, { goedkeuringId: 'elders' }]) {
    const r = await roep('intrekken', { ...b, ...extra, idem: crypto.randomUUID() }, fi.context);
    assert.ok([400, 404, 409].includes(r.status), JSON.stringify(r.body));
    assert.equal((await beeld(id)).uitgave.stand, 'goedgekeurd');
  }
  assert.equal((await roep('betaald', { id, kenmerk: 'BANK-INVOER' }, betaler.context)).status, 200);
  const r = await roep('intrekken', { ...b, idem: crypto.randomUUID() }, fi.context);
  assert.equal(r.status, 409); assert.match(r.body.error, /betaling gestart of genoteerd/);
  assert.equal((await beeld(id)).uitgave.betaald.kenmerk, 'BANK-INVOER');
});
