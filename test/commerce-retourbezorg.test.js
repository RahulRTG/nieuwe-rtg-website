/* DE BEZORGKOSTEN BIJ EEN VOLLEDIGE RETOUR (besluit van de eigenaar, 1 januari 2027;
   server/kern/commerce/retourbezorg.js). De hele bestelling binnen de bedenktijd terug, dan
   ook de bezorgkosten: een keer, en nooit bij een halve of te late retour.

   Draai los: node --test test/commerce-retourbezorg.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maakRetour = require('../server/kern/commerce/retour');
const { laatsteDag } = require('../server/kern/commerce/retourbezorg');
const { bezorging, modeomzet, modeverkopen } = require('../server/kern/modebezorg/verkoopvorm');
const winkelbron = require('../server/kern/mall/bestelbronnen');

const DAG = 86400000, GELEVERD = Date.parse('2026-12-01T12:00:00Z');   // dinsdag; de veertiende dag is dinsdag 15 december
function wereld({ kosten = 6.95, items } = {}) {
  const h = { nu: GELEVERD + DAG, betaald: [] };
  h.b = { ref: 'MODE1', key: 'k', supplierCode: 'W', supplierName: 'Winkel', status: 'afgeleverd', afgeleverdAt: new Date(GELEVERD).toISOString(), at: new Date(GELEVERD).toISOString(),
    betaling: { op: new Date(GELEVERD).toISOString() }, koperPas: 'rtg', waarde: 120, kosten,
    items: items || [{ artikelId: 'A', vsku: 's', naam: 'Jas', prijs: 40, aantal: 2 }, { artikelId: 'B', vsku: 'm', naam: 'Trui', prijs: 40, aantal: 1 }] };
  h.R = maakRetour({ db: { data: {} }, save() {}, nu: () => h.nu, btwUit: c => ({ tariefProcent: 21, btwCenten: Math.round(c * 21 / 121), nettoCenten: 0 }),
    zaakVan: () => ({}), bezorgingVan: (ref, code) => bezorging([h.b], ref, code) });
  h.R.koppelPay(async o => { h.betaald.push(o.partnerCenten); return { ok: true }; });
  h.vraag = (art, vsku, aantal, o = {}) => h.R.vraag({ sleutel: 'k', codenaam: 'VOS', orderRef: 'MODE1', grond: 'bedenktijd', centen: 4000 * aantal, bekend: { aantal, vsku },
    koopbaar: { id: 'artikel:W:' + art, titel: art, bron: 'boutiek', aanbieder: { code: 'W' }, werkwoorden: ['retour'] }, ...o }).retour.id;
  h.klaar = (id, uitkomst = 'geld-terug', o = {}) => {
    for (const s of [{ naar: 'aanvaard', door: 'verkoper' }, { naar: 'onderweg', door: 'koper' }, { naar: 'beoordeeld', door: 'verkoper', staat: 'ongebruikt' }]) assert.ok(h.R.zet({ id, ...s }).ok);
    const r = h.R.zet({ id, naar: 'afgehandeld', door: 'verkoper', uitkomst, ...o }); assert.ok(r.ok, r.error);
    return [r.retour.besluit.centen, r.retour.besluit.bezorgCenten || 0];
  };
  return h;
}

test('alles terug: het laatst afgehandelde artikel neemt de bezorgkosten mee, met btw, en RTG Pay betaalt dat uit', async () => {
  const h = wereld(), a = h.vraag('A', 's', 2), b = h.vraag('B', 'm', 1);
  assert.deepEqual(h.klaar(b), [4000, 0], 'het andere artikel loopt nog');
  assert.deepEqual(h.klaar(a), [8695, 695]);
  assert.equal(h.R.bij(a).besluit.btwCenten, Math.round(8695 * 21 / 121));
  await h.R.voerUit({ id: a, verkoper: 'W' }); await h.R.voerUit({ id: a, verkoper: 'W' });
  assert.deepEqual(h.betaald, [8695]);
});

test('een deel terug, of voor een deel een vervanging: geen bezorgkosten', () => {
  const half = wereld(); assert.deepEqual(half.klaar(half.vraag('A', 's', 1)), [4000, 0]); assert.deepEqual(half.klaar(half.vraag('B', 'm', 1)), [4000, 0]);
  const ruil = wereld(); ruil.klaar(ruil.vraag('B', 'm', 1), 'vervanging'); assert.deepEqual(ruil.klaar(ruil.vraag('A', 's', 2)), [8000, 0]);
});

test('ook bij een defect, en ook als de winkel voor slijtage inhoudt', () => {
  const h = wereld(), b = h.vraag('B', 'm', 1, { grond: 'defect' }); h.klaar(b);
  assert.deepEqual(h.klaar(h.vraag('A', 's', 2), 'deels-terug', { bedragCenten: 5000, reden: 'Gedragen' }), [5695, 695]);
});

test('de bedenktijd: de laatste dag telt mee, een dag later niet, en een laat besluit van de winkel telt niet tegen het lid', () => {
  const items = [{ artikelId: 'A', vsku: 's', naam: 'Jas', prijs: 40, aantal: 1 }];
  const op = wereld({ items }); op.nu = GELEVERD + 14 * DAG; const id = op.vraag('A', 's', 1); op.nu += 20 * DAG; assert.deepEqual(op.klaar(id), [4695, 695]);
  const laat = wereld({ items }); laat.nu = GELEVERD + 15 * DAG; assert.deepEqual(laat.klaar(laat.vraag('A', 's', 1)), [4000, 0]);
  assert.deepEqual(['2026-12-05', '2026-12-06', '2026-12-07'].map(d => laatsteDag(d + 'T12:00:00Z')), ['2026-12-21', '2026-12-21', '2026-12-21'], 'zaterdag en zondag schuiven naar maandag');
});

test('gratis bezorgd, een andere zaak of een andere bestelling: er is niets om mee te nemen', () => {
  const items = [{ artikelId: 'A', vsku: 's', naam: 'Jas', prijs: 40, aantal: 1 }];
  const gratis = wereld({ kosten: 0, items }); assert.deepEqual(gratis.klaar(gratis.vraag('A', 's', 1)), [4000, 0]);
  const h = wereld({ items }); assert.deepEqual(h.klaar(h.vraag('A', 's', 1, { orderRef: 'MODE2' })), [4000, 0]);
  assert.equal(bezorging([h.b], 'MODE1', 'ANDER'), null);
});

test('de boekhouding trekt de bezorgkosten af, de commissie rekent er niet mee', () => {
  const h = wereld(); h.b.retouren = [{ id: 'r', centen: 5695, bezorgCenten: 695, op: h.b.at }];
  assert.equal(modeverkopen([h.b], 'W')[0].v.terugbetaling.bedrag, 50);
  assert.equal(modeomzet([h.b], 'W')[1].items[0].price, -56.95);
});

test('twee losse stukken van dezelfde maat staan als een regel van twee in de bestelling', () => {
  const los = { artikelId: 'A', vsku: 's', naam: 'Jas', prijs: 40 }, regels = winkelbron({ haalLopend: () => ({ bezorging: () => [{ ref: 'MODE1', supplierCode: 'W', supplierName: 'Winkel', status: 'afgeleverd', items: [los, { ...los }] }], apart: () => [] }) },
    x => x, { winkels: () => [], bonnen: () => [], ritten: () => [] }).find(x => x[0] === 'boutiek')[1]('k');
  assert.deepEqual(regels[0].delen.map(d => [d.vsku, d.aantal, d.centen]), [['s', 2, 8000]]);
});
