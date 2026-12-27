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
  const { laatste, ...rest } = v.aanvraag;
  assert.deepEqual(rest, { id: 'a1', klant: 'Stille Reiger', omschrijving: 'Diner voor acht op zaterdag' });
  assert.match(laatste, /^[0-9a-f]{16}$/, 'en een merk van de vraag, om te zien of zij nog dezelfde is');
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

/* Tot 27 december 2026 onthield een voorstel niet welke vraag het lid stelde. Vroeg hij
   eerst om een massage en paste hij dat aan naar permanente make-up, dan stond daaronder
   "Dank voor uw vraag: massage". Hier de echte knop en de echte uitgang (server/routes/
   supplier/marketing-buiten.js), op een nagemaakte Mall die onder het voorstel verandert. */
const MASSAGE = { wat: 'Massage voor twee op zaterdag', plek: 'Ibiza', at: '2026-01-01T10:00:00.000Z' };
const ANDERS = { wat: 'Permanente make-up, liefst vandaag nog', plek: 'Palma', wanneer: '2027-01-05', at: '2099-01-01T10:00:00.000Z' };
function mall(...lijst) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } }, geplaatst = [], uitgangen = {}, save = () => {};
  const m = maak({ db, save, uitgangen });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'Gasten.', uitgangen: ['website'] }, 'mgr');
  const deur = require('../server/routes/supplier/marketing-buiten')({ db, save, managerOnly: () => true, findSupplier: () => null,
    zaakKanalen: { aanvragen: () => lijst, aanvraagReageer: async (code, id, tekst) => { geplaatst.push([id, tekst]); return { ok: true }; } } }, m, uitgangen);
  const v = () => m.balie.lijst('ZAAK').voorstellen[0];
  return { lijst, geplaatst, db, m, v, knop: () => new Promise((klaar) => deur.openers({ supplier: { code: 'ZAAK' } }, { json: klaar, status: () => ({ json: klaar }) })),
    pasAan: (velden) => Object.assign(lijst[0], velden), beslis: async (actie, versie, concept) => m.balie.beslis('ZAAK', { id: v().id, actie, versie, concept }, 'mgr') };
}

test('6. paste het lid zijn Mall-vraag aan, dan komt de goedgekeurde reactie er niet onder: het voorstel wacht, met de nieuwe vraag', async () => {
  const w = mall(A('a1', MASSAGE));
  await w.knop();
  assert.match(w.v().concept, /^Dank voor uw vraag: "Massage voor twee op zaterdag"\. .* mee helpen in Ibiza\./);
  w.pasAan(ANDERS);
  const nee = await w.beslis('goedkeuren', 1);
  assert.deepEqual([nee.ok, w.v().status, w.geplaatst], [true, 'wacht', []]);
  assert.equal(w.v().uitgangReden, 'de vraag in de Mall is nu: "Permanente make-up, liefst vandaag nog", in Palma, op 5-1-2027; er is niets geplaatst. Lees uw reactie na');
  assert.equal(w.v().aanvraag.omschrijving, ANDERS.wat);
  assert.match(w.v().concept, /^Dank voor uw vraag: "Permanente make-up, liefst vandaag nog"\. .* mee helpen in Palma\./, 'een opzet die niemand aanraakte haalt de nieuwe vraag aan');
  assert.equal((await w.beslis('goedkeuren', 1)).status, 409, 'een dubbele klik');
  assert.equal((await w.beslis('goedkeuren', 2)).voorstel.uitgevoerd, true);
  assert.equal(w.geplaatst.length, 1);
  assert.match(w.geplaatst[0][1], /Permanente make-up/);
});

test('7. de knop zet de nieuwe vraag op een wachtende reactie, en laat de tekst van de manager staan', async () => {
  const w = mall(A('a1', MASSAGE));
  await w.knop();
  await w.beslis('aanpassen', 1, 'Zaterdag om 14.00 uur hebben wij plek voor twee.');
  assert.equal((await w.knop()).overgeslagen, 1, 'tegenproef: dezelfde vraag, dan verandert er niets');
  w.pasAan(ANDERS);
  const r = await w.knop();
  assert.deepEqual([r.gemaakt, r.overgeslagen, r.bijgewerkt], [0, 0, 1]);
  assert.equal(r.waarom, '1 voorstel dat al wachtte kreeg de nieuwe vraag erbij; lees de tekst na voordat u goedkeurt.');
  assert.deepEqual([w.v().aanvraag.omschrijving, w.v().concept, w.v().versie], [ANDERS.wat, 'Zaterdag om 14.00 uur hebben wij plek voor twee.', 3]);
  assert.match(w.v().uitgangReden, /^de vraag is veranderd sinds dit voorstel er ligt; lees de tekst na/);
  assert.equal((await w.knop()).overgeslagen, 1);
});

test('8. ook een andere plaats, dag of prijs is een andere vraag; opnieuw openstellen niet', async () => {
  for (const [wat, velden, weg] of [['plaats', { plek: 'Palma' }, /, in Palma; er/], ['dag', { wanneer: '2027-01-05' }, /, in Ibiza, op 5-1-2027; er/],
    ['prijs', { budget: 80 }, /, budget € 80,00; er/], ['alleen heropend', { at: '2099-01-01T10:00:00.000Z' }, null]]) {
    const w = mall(A('a1', MASSAGE));
    await w.knop();
    w.pasAan(velden);
    await w.beslis('goedkeuren', 1);
    assert.equal(w.geplaatst.length, weg ? 0 : 1, wat);
    if (weg) assert.match(w.v().uitgangReden, weg, wat);
  }
  const lang = mall(A('a1', MASSAGE));
  await lang.knop();
  lang.pasAan({ wat: 'Een diner met '.repeat(21), plek: 'Sant Miquel de Balansat', wanneer: '2027-01-05', budget: 1250 });
  await lang.beslis('goedkeuren', 1);
  assert.match(lang.v().uitgangReden, /\.\.\.", in Sant Miquel de Balansat, op 5-1-2027, budget € 1\.250,00; er is niets geplaatst\. Lees uw reactie na$/);
  assert.ok(lang.v().uitgangReden.length <= 200);
});

test('9. een voorstel van voor die tijd kent geen merk: dan telt of de vraag na het voorstel nog is gewijzigd', async () => {
  for (const [at, gaat] of [['2026-01-01T10:00:00.000Z', true], ['2099-01-01T10:00:00.000Z', false]]) {
    const w = mall(A('a1', MASSAGE));
    await w.knop();
    delete w.db.data.marketingbalie.ZAAK[0].aanvraag.laatste;
    w.pasAan({ at, ...(gaat ? {} : { plek: 'Palma' }) });
    await w.beslis('goedkeuren', 1);
    assert.equal(w.geplaatst.length, gaat ? 1 : 0, at);
    if (!gaat) assert.equal((await w.beslis('goedkeuren', w.v().versie)).voorstel.uitgevoerd, true, 'daarna kent het zijn merk en gaat het gewoon');
  }
});

test('10. na afwijzen en vergeten staat er geen woord en geen merk van het lid meer', async () => {
  const w = mall(A('a1', MASSAGE));
  await w.knop();
  w.pasAan(ANDERS);
  await w.beslis('goedkeuren', 1);
  await w.beslis('afwijzen');
  assert.equal(w.m.balie.vergeet({ codenaam: 'Stille Reiger', key: 'user-1', isVan: (wie) => wie === 'Stille Reiger' }), 1);
  assert.deepEqual(w.v().aanvraag, { id: '', klant: '(verwijderd)', omschrijving: '' });
  assert.equal(/make-up|Massage|Palma/.test(JSON.stringify(w.db.data.marketingbalie)), false);
});

test('11. wie de openers afwijst en nog eens klikt, krijgt eerst de vragen die nog niet aan de beurt waren', async () => {
  const w = mall(...Array.from({ length: 22 }, (_, i) => A('a' + i, { wat: 'Vraag nummer ' + i })));
  const druk = async () => {
    await w.knop();
    const wacht = w.m.balie.lijst('ZAAK').voorstellen.filter((v) => v.status === 'wacht');
    for (const v of wacht) await w.m.balie.beslis('ZAAK', { id: v.id, actie: 'afwijzen' }, 'mgr');
    return wacht.map((v) => v.aanvraag.id).reverse();
  };
  assert.equal((await druk()).length, 20);
  w.lijst[4].wat = 'Een heel andere vraag';
  assert.deepEqual((await druk()).slice(0, 4), ['a4', 'a20', 'a21', 'a0'], 'een aangepaste vraag telt als nieuw');
});
