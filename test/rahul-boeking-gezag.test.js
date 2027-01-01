/* Echte fluister/gesprek/intent/bevestig/gegevens/acties-keten met een expliciete
   ticket- en betaaleigenaarfixture. Bewijst alleen transport en verse callback,
   geen echte betaling, database, HTTP-poort of menselijke goedkeuring. */
'use strict';
// Expliciete toestemming voor de synthetische bron; bestaande HTTP-controles blijven gelden.
const { metBroncontrole } = require('../server/ai-context');
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/kern/fluister/acties');
const { bindGedeeld } = require('../server/kern/fluister/gesprekscontext');
function fixture(gegevens = false) {
  const profiel = { weetjes: [], focus: {}, gesprek: [], wacht: {
    soort: 'ticket', supplierCode: 'ZAAK', activiteitId: 'A', datum: '2027-01-04',
    tijd: '09:00', personen: 1, oms: 'Proefticket', at: new Date().toISOString() } };
  const betaald = [], gekocht = []; let gegevensKlaar = !gegevens;
  const ctx = { db: { data: {} }, save() {}, schoon: String, nu: () => new Date().toISOString(),
    van: () => profiel, kijk: () => profiel, teSnel: () => false, eur: c => String(c / 100),
    geheugenBron: () => bindGedeeld({ lees: () => profiel, ververs: async () => {} }),
    modelContextBron: () => assert.fail('handmatige ticketbevestiging leest geen modelcontext'),
    wieBen: () => 'Rahul', standVan: () => [], fluisterSeintjes: () => [], topFocus: () => [],
    acties: {
      koopTicket(sess, body) { gekocht.push({ sess, body }); return { ticket: { ref: 'T-1', price: 25, code: 'fixture' } }; },
      async betaalBoeking(sess, body, gezag) {
        betaald.push({ sess, body, gezag });
        return gezag?.actueel?.() === true ? { ok: true } : { status: 401, error: 'ingetrokken' };
      }
    },
    gegevensStart: () => gegevensKlaar ? { klaar: true } : { id: 'G-1', tekst: 'Wat is het contactkanaal?' },
    gegevensZeg: () => { gegevensKlaar = true; return { klaar: true }; }
  };
  const kern = maak(ctx), sess = { key: 'user-7', tier: 'rtg' };
  return { profiel, betaald, gekocht, sess,
    zeg: (q, gezag) => metBroncontrole(() => true, () => kern.fluisterZeg(sess.key, 'Lid Zeven', q, sess, undefined, gezag)) };
}
function geenFuncties(v) {
  assert.notEqual(typeof v, 'function', 'gezag mag niet in het gesprek of voorstel worden opgeslagen');
  if (v && typeof v === 'object') for (const x of Object.values(v)) geenFuncties(x);
}
test('ja neemt alleen de actuele interne callback mee tot dezelfde betaaleigenaar', async () => {
  const f = fixture(), gezag = { actueel: () => true };
  const r = await f.zeg('ja', gezag);
  assert.equal(r.gedaan, true); assert.equal(f.gekocht.length, 1); assert.equal(f.betaald.length, 1);
  assert.equal(f.betaald[0].gezag, gezag); assert.equal(f.betaald[0].sess, f.sess);
  assert.deepEqual(f.betaald[0].body, { ref: 'T-1' }); geenFuncties(f.profiel);
});
test('ontbrekend of ingetrokken gezag maakt geen ticket en geen betaling', async () => {
  for (const gezag of [undefined, { actueel: () => false }, { actueel: true }]) {
    const f = fixture(); const r = await f.zeg('ja', gezag);
    assert.equal(r.gedaan, false); assert.equal(f.gekocht.length, 0); assert.equal(f.betaald.length, 0);
  }
});
test('antwoord op gegevensvraag krijgt het nieuwe verzoekgezag, niet dat van het geparkeerde voorstel', async () => {
  const f = fixture(true), oud = { actueel: () => true }, nieuw = { actueel: () => true };
  const vraag = await f.zeg('ja', oud); assert.equal(vraag.gedaan, false);
  assert.ok(f.profiel.wachtGeg); assert.equal(f.betaald.length, 0); geenFuncties(f.profiel);
  oud.actueel = () => { assert.fail('oud verzoekgezag mag niet worden gebruikt'); };
  const uit = await f.zeg('mijn contactkanaal', nieuw);
  assert.equal(uit.gedaan, true); assert.equal(f.betaald[0].gezag, nieuw); geenFuncties(f.profiel);
});
test('ingetrokken toegang bij hervatten maakt de geparkeerde taak niet alsnog bindend', async () => {
  const f = fixture(true); await f.zeg('ja', { actueel: () => true });
  const uit = await f.zeg('mijn contactkanaal', { actueel: () => false });
  assert.equal(uit.gedaan, false); assert.equal(f.gekocht.length, 0); assert.equal(f.betaald.length, 0);
});
