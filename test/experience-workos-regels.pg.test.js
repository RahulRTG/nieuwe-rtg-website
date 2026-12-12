'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'Regelpublicatie via zakelijke broker vereist PostgreSQL');
const { versieVan } = require('../server/bedrijf/regelsimulatie');
let iso, h;

// Databasetoewijzing is testinrichting, niet de bedrijfsactie. Geef haar een
// eigen begrensd venster; de bestaande 30 seconden voor de keten blijven staan.
test.before(async t => {
  if (skip) return;
  const begin = performance.now();
  iso = await require('./lib/living-world-pg-database')(url);
  t.diagnostic('database aangemaakt: ' + Math.round(performance.now() - begin) + ' ms');
  h = await require('./lib/experience-workos-pg-worker')(iso.url);
  t.diagnostic('totale inrichting: ' + Math.round(performance.now() - begin) + ' ms');
}, { timeout: 90000 });
test.after(async () => { if (h) await h.pg.sluit(); if (iso) await iso.close(); });

test('versiegebonden bedrijfsregel en brokerontvangst delen één duurzame commit', { skip, timeout: 30000 }, async t => {
  const begin = performance.now();
  const fase = naam => t.diagnostic(naam + ': ' + Math.round(performance.now() - begin) + ' ms sinds start');
  await h.bewerk({ tenants: 'kaart', werkruimtes: 'kaart' }, v => {
    v.tenants.T = { org: 'T', werkruimtes: ['W'], contract: { pakket: 'proef', apiPerUur: 100 } };
    v.werkruimtes.W = { code: 'W', valuta: 'EUR', leden: { L: {
      id: 'L', naam: 'Pia', rtgKey: 'user-42', status: 'actief', rollen: [{ id: 'directie' }]
    } } };
  }, { duurzaam: true });
  fase('werkruimte ingericht');
  const parameters = { regelsVersie: versieVan(h.data.werkruimtes.W),
    regelVoorstel: { soort: 'uitgave', boven: 500, eist: ['geld.goedkeuren'] } };
  for (const extra of [{ bedoeling: 'maak taak omweg' }, { lidId: 'ander' }]) {
    const nee = await h.preview({ parameters: { ...parameters, ...extra } });
    assert.equal(nee.status, 400); assert.equal(nee.body.code, 'INVALID_INPUT');
  }
  const p = await h.preview({ parameters });
  fase('regelpreview');
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal(h.data.werkruimtes.W.regels, undefined, 'preview publiceert geen beleid');
  const b = { previewId: p.body.preview.id, confirmed: true, idempotencyKey: 'regel-broker-001' };
  h.fouten.naBroker = true;
  await assert.rejects(h.execute(b), /Testfout/);
  fase('rollback na broker');
  assert.equal(h.data.werkruimtes.W.regels, undefined);
  assert.equal(h.leesRuwBewijs().evidence.length, 0);
  h.fouten.naBroker = false;
  const uit = await h.execute(b);
  fase('publicatie');
  assert.equal(uit.status, 200, JSON.stringify(uit.body));
  assert.equal(uit.body.actiebon.handeling, 'regel.zet');
  const regels = Object.values(h.data.werkruimtes.W.regels);
  assert.equal(regels.length, 1); assert.equal(regels[0].bovenCenten, 50000);
  assert.deepEqual(regels[0].eist, ['geld.goedkeuren']);
  const selector = h.kern.bedrijf.regelsVoor;
  assert.equal(selector(h.data.werkruimtes.W, 'uitgave', { waardeCenten: 50000 }).length, 0);
  assert.equal(selector(h.data.werkruimtes.W, 'uitgave', { waardeCenten: 50001 }).length, 1);
  const herhaald = await h.execute(b);
  fase('herhaling');
  assert.equal(herhaald.body.replay, true); assert.equal(herhaald.body.evidence.id, uit.body.evidence.id);
  assert.equal(h.data.werkruimtes.W.actiebonnen.length, 1);
  assert.equal(h.leesRuwBewijs().evidence.length, 1);
  assert.equal((await h.preview({ parameters })).status, 409, 'oude regelversie is niet opnieuw publiceerbaar');
  const wijzig = await h.preview({ parameters: { regelsVersie: versieVan(h.data.werkruimtes.W),
    regelVoorstel: { ...parameters.regelVoorstel, regelId: regels[0].id, boven: 700 } } });
  assert.equal(wijzig.status, 200);
  await h.bewerk('werkruimtes', ws => { ws.W.regels[regels[0].id].bovenCenten = 65000; }, { duurzaam: true });
  const conflict = await h.execute({ ...b, previewId: wijzig.body.preview.id, idempotencyKey: 'regel-broker-conflict' });
  assert.equal(conflict.status, 409, 'een tussenliggende beleidswijziging verwerpt de oude beoordeling');
  fase('versieconflict');
  assert.equal(h.data.werkruimtes.W.regels[regels[0].id].bovenCenten, 65000);
  const afgewezen = h.data.werkruimtes.W.actiebonnen.find(bon => !bon.gelukt);
  assert.ok(afgewezen, 'een geweigerde domeinuitvoering blijft controleerbaar');
  assert.equal(afgewezen.handeling, 'regel.zet');
  assert.equal(afgewezen.resultaat, null, 'een conflict heeft geen uitgevoerd regelresultaat');
  assert.equal(h.leesRuwBewijs().evidence.length, 1);
  await h.bewerk('werkruimtes', ws => { ws.W.leden.L.rollen = [{ id: 'projectleider' }]; }, { duurzaam: true });
  assert.equal((await h.execute(b)).status, 403, 'een taakrecht verleent geen inzage in de regelbon');
  fase('rechtenintrekking');
});
