/* Outreach en Research van het marketingteam per zaak (MARKETING.md par. 6.1,
   6.3 en 6.6a), zonder server: de motor met een nagebootste bron.
     - de Opener Writer reageert alleen op open Mall-vragen waarop de zaak nog
       niet reageerde, een keer per aanvraag, zonder prijs of datum;
     - goedkeuren gaat langs de uitgang, en tot dan wordt er niets gestuurd;
     - Research leest: marktcijfers als aantallen, briefs uit eigen gegevens.
   Draai: node --test test/marketing-outreach.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const outreachVan = require('../server/kern/marketing/outreach');
const researchVan = require('../server/kern/marketing/research');

const A = (id, extra) => Object.assign({ id, van: 'Stille Reiger', wat: 'Diner voor acht op zaterdag', plek: 'Ibiza', status: 'open', eigen: false }, extra);

function wereld(lijst, vorm = 'u') {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const gestuurd = [];
  const uitgangen = { aanvragen: async (code, v) => { gestuurd.push([code, v.aanvraag.id, v.concept]); return { ok: true, uitkomst: 'gezet' }; } };
  const m = maak({ db, save: () => {}, uitgangen });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: vorm }, publiek: 'Gasten.', uitgangen: ['website'] }, 'mgr');
  const o = outreachVan({ dossier: m.dossier, balie: m.balie, bron: { aanvragen: (c) => (c === 'ZAAK' ? lijst : []) } });
  return { m, o, gestuurd, balie: () => m.balie.lijst('ZAAK').voorstellen };
}

test('1. een opener per open aanvraag zonder eigen reactie; geen tweede; niets gestuurd', () => {
  const w = wereld([A('a1'), A('a2', { eigen: true }), A('a3', { status: 'in_behandeling' })]);
  const r = w.o.openers('ZAAK');
  assert.equal(r.gemaakt, 1);
  assert.match(r.grens, /Niemand wordt koud benaderd/);
  const v = w.balie()[0];
  assert.equal(v.soort, 'opener');
  assert.equal(v.uitgang, 'aanvragen');
  assert.equal(v.bron.agent, 'opener-writer');
  assert.deepEqual(v.aanvraag, { id: 'a1', klant: 'Stille Reiger', omschrijving: 'Diner voor acht op zaterdag' });
  assert.equal(v.concept, 'Dank voor uw vraag: "Diner voor acht op zaterdag". Daar kunnen wij u mee helpen in Ibiza. ' +
    'Als u voor ons kiest, nemen we contact op om het samen door te nemen. U kiest zelf welke reactie past.');
  assert.ok(!/€|\d+[.,]\d{2}/.test(v.concept), 'geen prijs');
  assert.deepEqual(w.gestuurd, []);
  assert.deepEqual(w.o.openers('ZAAK'), { ...r, gemaakt: 0, overgeslagen: 1, waarom: '1 overgeslagen omdat er al een reactie op de balie wacht.' }, 'niet twee keer voor dezelfde aanvraag');
  assert.match(outreachVan({}).openerTekst(A('x', { plek: null }), 'je'), /^Dank voor je vraag: .* mee helpen\. Als je voor ons kiest/);
});

test('1b. liet het lid zijn gegevens wissen, dan komt zijn aanvraag niet terug op de balie', () => {
  const w = wereld([A('a1'), A('a4', { van: 'Rode Vos' })]);
  assert.equal(w.o.openers('ZAAK').gemaakt, 2);
  assert.equal(w.m.balie.vergeet({ codenaam: 'Stille Reiger', key: 'user-1', isVan: (wie) => wie === 'Stille Reiger' }), 1);
  assert.deepEqual([w.o.openers('ZAAK').gemaakt, w.o.openers('ZAAK').overgeslagen], [0, 2], 'de een wacht nog, de ander is gewist');
  assert.equal(JSON.stringify(w.balie()).includes('Stille Reiger'), false);
});

test('2. goedkeuren gaat langs de uitgang, precies met dat concept; een opener komt niet uit een verzoek', async () => {
  const w = wereld([A('a1')]);
  w.o.openers('ZAAK');
  const v = w.balie()[0];
  await w.m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', concept: 'Graag, wij koken zaterdag voor acht.' }, 'mgr');
  const b = await w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', versie: 2 }, 'mgr');
  assert.equal(b.voorstel.uitgevoerd, true);
  assert.deepEqual(w.gestuurd, [['ZAAK', 'a1', 'Graag, wij koken zaterdag voor acht.']]);
  const los = w.m.balie.voorstel('ZAAK', { soort: 'opener', uitgang: 'aanvragen', concept: 'x' }, 'mgr');
  assert.equal(los.status, 400);
  assert.match(los.error, /alleen de Outreach-afdeling/);
  const her = w.m.repurposer.hergebruik('ZAAK', { id: v.id, uitgangen: ['website'] }, 'mgr');
  assert.match(her.error, /Alleen een post, een mail of een stuk van de site/);
});

test('3. Market Notes: de kansverkenning als aantallen, of eerlijk niet gemeten', () => {
  const r = researchVan({ pipeline: {}, bron: { markt: () => ({ ok: true, bronnen: [{ id: 'concurrentie', waarde: 4 }] }) } }).markt('ZAAK');
  assert.equal(r.gemeten, true);
  assert.equal(r.verkenning.bronnen[0].waarde, 4);
  assert.match(r.grens, /nooit namen/);
  const n = researchVan({ pipeline: {}, bron: { markt: () => ({ error: 'De zaak heeft geen genre.' }) } }).markt('ZAAK');
  assert.deepEqual(n, { ok: true, gemeten: false, reden: 'De zaak heeft geen genre.' });
  assert.equal(researchVan({ pipeline: {} }).markt('ZAAK').gemeten, false);
});

test('4. Meeting Briefs: alleen ingeplande klussen van de komende zeven dagen, met de eigen lezing', () => {
  const nu = Date.parse('2026-12-20T09:00:00Z');
  const gevraagd = [];
  const r = researchVan({
    pipeline: { belvoorbereiding: (code, klant) => { gevraagd.push([code, klant]); return { ok: true, klant }; } },
    bron: { klussen: () => [
      { klant: 'Late Uil', omschrijving: 'Badkamer', stadium: 'ingepland', wanneer: '2026-12-24' },
      { klant: 'Vroege Mus', omschrijving: 'Keuken', stadium: 'ingepland', wanneer: '2026-12-21' },
      { klant: 'Verre Kraai', omschrijving: 'Dak', stadium: 'ingepland', wanneer: '2027-01-15' },
      { klant: 'Oude Gans', omschrijving: 'Tuin', stadium: 'ingepland', wanneer: '2026-12-01' },
      { klant: 'Wachtende Reiger', omschrijving: 'Hek', stadium: 'akkoord', wanneer: null }] }
  }).briefs('ZAAK', nu);
  assert.deepEqual(r.briefs.map((b) => b.klant), ['Vroege Mus', 'Late Uil']);
  assert.deepEqual(gevraagd, [['ZAAK', 'Vroege Mus'], ['ZAAK', 'Late Uil']]);
  assert.equal(r.briefs[0].klus, 'Keuken');
  assert.match(r.grens, /niets bewaard/);
});

test('5. Meeting Briefs rekenen met de dag bij de zaak: avond hier is al morgen in Kyoto', () => {
  const nu = Date.parse('2026-12-20T20:00:00Z');   // 21:00 in Amsterdam, 21 december 05:00 in Tokio
  const klus = (klant, wanneer) => ({ klant, omschrijving: 'x', stadium: 'ingepland', wanneer });
  const klussen = () => [klus('Gisteren', '2026-12-20'), klus('Vandaag', '2026-12-21'), klus('Week', '2026-12-28'), klus('Verder', '2026-12-29')];
  const pipeline = { belvoorbereiding: (code, klant) => ({ ok: true, klant }) };
  const wie = (zone) => researchVan({ pipeline, bron: { klussen, zone } }).briefs('ZAAK', nu).briefs.map((b) => b.klant);
  assert.deepEqual(wie(() => 'Asia/Tokyo'), ['Vandaag', 'Week']);
  assert.deepEqual(wie(() => 'Europe/Amsterdam'), ['Gisteren', 'Vandaag']);
  assert.deepEqual(wie(undefined), ['Gisteren', 'Vandaag'], 'zonder zone de dag van het huis');
});
