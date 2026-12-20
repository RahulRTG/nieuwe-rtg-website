/* De finance-regels van de marketingochtend (server/kern/marketing/finance-ochtend.js,
   MARKETING.md par. 6.5): Month-End Close en Spend Tracking als lezing. Een
   afsluiting die niet sluit en een vervallen leveranciersfactuur vragen
   aandacht; een bron die faalt zegt dat en wordt geen nul.
   Draai: node --test test/marketing-finance-ochtend.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const fo = require('../server/kern/marketing/finance-ochtend');
const ingang = require('../server/opzet/kanalentoegang-afdelingen');

const dekking = (bewezenPct, uitzonderingPct, ontbrekendPct, totaalCenten = 10000) => ({ totaalCenten, bewezenPct, uitzonderingPct, ontbrekendPct });

test('1. de afsluiting: sluitend, niet sluitend, leeg en onleesbaar', () => {
  const af = fo.afsluitingRegel({ ok: true, periode: '2026-11', af: true, dekking: dekking(100, 0, 0) });
  assert.deepEqual(af, { id: 'afsluiting', graad: 'gemeten', aandacht: false, tekst: 'De afsluiting van 2026-11 sluit: 100% bewezen. Bewezen is dekking, geen juistheid.' });
  const niet = fo.afsluitingRegel({ ok: true, periode: '2026-11', af: false, dekking: dekking(62.5, 12.25, 25.25) });
  assert.equal(niet.aandacht, true);
  assert.equal(niet.tekst, 'De afsluiting van 2026-11 sluit nog niet: 62,5% bewezen, 12,3% wijkt af en 25,3% valt onder geen controle.');
  assert.equal(fo.afsluitingRegel({ ok: true, periode: '2026-11', af: true, dekking: dekking(0, 0, 0, 0) }).tekst, 'In 2026-11 is er niets om af te sluiten.');
  for (const x of [null, { error: 'stuk' }]) assert.deepEqual(fo.afsluitingRegel(x), { id: 'afsluiting', graad: 'onbekend', aandacht: false, tekst: 'De afsluiting van vorige maand: nu niet te lezen.' });
});

test('2. de uitgaven: vervallen vraagt aandacht, de week is een optelsom', () => {
  const v = fo.uitgavenRegel({ vervallenAantal: 2, vervallenBedrag: 1250.5, vooruit: { week: { aantal: 1, bedrag: 99 } } });
  assert.deepEqual(v, { id: 'uitgaven', graad: 'gemeten', aandacht: true, aantal: 2,
    tekst: '2 facturen van leveranciers zijn vervallen (€ 1250,50). Deze week vervalt er nog € 99,00.' });
  assert.equal(fo.uitgavenRegel({ vervallenAantal: 1, vervallenBedrag: 10, vooruit: { week: { aantal: 0, bedrag: 0 } } }).tekst, '1 factuur van een leverancier is vervallen (€ 10,00).');
  const rust = fo.uitgavenRegel({ vervallenAantal: 0, vooruit: { week: { aantal: 0, bedrag: 0 } } });
  assert.deepEqual(rust, { id: 'uitgaven', graad: 'gemeten', aandacht: false, aantal: 0, tekst: 'Geen vervallen facturen van leveranciers.' });
  assert.equal(fo.uitgavenRegel(null).graad, 'onbekend');
});

test('3. in de ochtend: de regels staan erbij, een falende bron wordt geen nul, en er wordt niets geschreven', () => {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  let geschreven = 0;
  const m = maak({ db, save: () => { geschreven++; }, uitgangen: {}, financeOchtend: {
    afsluiting: () => { throw new Error('stuk'); },
    uitgaven: (code) => (code === 'ZAAK' ? { vervallenAantal: 1, vervallenBedrag: 40, vooruit: { week: { aantal: 0, bedrag: 0 } } } : null)
  } });
  const o = m.ochtend.lees('ZAAK');
  const r = Object.fromEntries(o.regels.map((x) => [x.id, x]));
  assert.equal(r.afsluiting.graad, 'onbekend');
  assert.equal(r.uitgaven.aandacht, true);
  assert.equal(o.alles, false);
  assert.match(o.kop, /aandacht/);
  assert.equal(geschreven, 0);
  assert.ok(!maak({ db, save: () => {}, uitgangen: {} }).ochtend.lees('ZAAK').regels.some((x) => x.id === 'afsluiting'), 'zonder bron geen regel');
});

test('4. de ingang vraagt de afsluiting van vorige maand en leest alleen de eigen crediteuren', () => {
  let gevraagd = null;
  const k = ingang({
    aansluiting: () => ({ sluiting: (zaak, periode) => { gevraagd = [zaak.code, periode]; return { ok: true }; } }),
    db: () => ({ data: { suppliers: [{ code: 'ZAAK' }], facturen: [
      { id: 'f1', koper: { supplierCode: 'ZAAK' }, verkoper: { code: 'LEV' }, betaald: false, totaal: 50, vervaldatum: '2026-12-01' },
      { id: 'f2', koper: { supplierCode: 'ANDER' }, verkoper: { code: 'LEV' }, betaald: false, totaal: 70, vervaldatum: '2026-12-01' }
    ] } })
  });
  assert.deepEqual(k.afsluiting('ZAAK', Date.parse('2027-01-03T10:00:00Z')), { ok: true });
  assert.deepEqual(gevraagd, ['ZAAK', '2026-12']);
  const c = k.uitgaven('ZAAK', Date.parse('2026-12-20T10:00:00Z'));
  assert.equal(c.aantal, 1);
  assert.equal(c.vervallenAantal, 1);
  assert.equal(ingang({ db: () => null }).afsluiting('ZAAK'), null);
  assert.equal(ingang({ db: () => null }).uitgaven('ZAAK'), null);
});
