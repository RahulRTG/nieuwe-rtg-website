/* De Delivery-afdeling van een zaak (server/kern/marketing/delivery.js,
   MARKETING.md par. 6.6) en haar stuk van de smalle ingang
   (server/opzet/kanalentoegang.js `klussen`): een kickoff per lopende klus,
   een wekelijkse stand pas na een goedgekeurde kickoff, alleen wat de agenda
   weet, en niets klaargezet zonder goedkeuring.
   Draai: node --test test/marketing-delivery.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const V = require('../server/kern/marketing/vorm');
const tekst = require('../server/kern/marketing/delivery')({ dossier: {}, balie: {} });

const DAG = 86400000;
const K = (id, stadium, wanneer = null, klant = 'Stille Reiger') => ({ id, klant, omschrijving: 'Dakgoot ' + id, stadium, wanneer });

function wereld({ klussen = [], vorm = 'u' } = {}) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const uitgevoerd = [];
  const uitgangen = { klussen: (code, v) => { uitgevoerd.push([code, v.soort, v.klus.id]); return { ok: true, uitkomst: 'klaargezet' }; } };
  const m = maak({ db, save: () => {}, uitgangen, delivery: { klussen: (code) => (code === 'ZAAK' ? klussen : []) } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: vorm }, publiek: 'Klanten.', uitgangen: ['website'] }, 'mgr');
  return { m, uitgevoerd, balie: () => m.balie.lijst('ZAAK').voorstellen };
}
const keur = (w, v) => w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'mgr');

test('1. een kickoff per lopende klus; uitgevoerd werk en klussen zonder klant niet; niets uitgevoerd; geen dubbel', () => {
  const w = wereld({ klussen: [K('a', 'akkoord'), K('b', 'ingepland', '2027-01-08'), K('c', 'uitgevoerd'), K('d', 'gefactureerd'), K('e', 'akkoord', null, null)] });
  const r = w.m.delivery.kickoffs('ZAAK');
  assert.deepEqual(r, { ok: true, gemaakt: 2, overgeslagen: 0 });
  const [b, a] = w.balie();
  assert.equal(a.soort, 'kickoff');
  assert.equal(a.uitgang, 'klussen');
  assert.equal(a.bron.agent, 'kickoff-writer');
  assert.deepEqual(a.klus, { id: 'a', klant: 'Stille Reiger', omschrijving: 'Dakgoot a' });
  assert.match(a.concept, /We nemen contact met u op om een datum af te spreken\./);
  assert.match(b.concept, /In onze agenda staat de klus op 8-1-2027\./);
  assert.equal(b.klus.wanneer, '2027-01-08', 'de dag waarop het bericht rust, voor de controle bij het klaarzetten');
  assert.deepEqual(w.uitgevoerd, []);
  assert.deepEqual(w.m.delivery.kickoffs('ZAAK'), { ok: true, gemaakt: 0, overgeslagen: 2, waarom: '2 overgeslagen omdat er al een bericht over op de balie wacht.' }, 'niet twee keer voor dezelfde klus');
});

test('2. na goedkeuren is de kickoff klaar; een afgewezen kickoff mag opnieuw', () => {
  const w = wereld({ klussen: [K('a', 'akkoord'), K('b', 'akkoord')] });
  w.m.delivery.kickoffs('ZAAK');
  const [vb, va] = w.balie();
  assert.equal(keur(w, va).voorstel.uitgevoerd, true);
  assert.deepEqual(w.uitgevoerd, [['ZAAK', 'kickoff', 'a']]);
  w.m.balie.beslis('ZAAK', { id: vb.id, actie: 'afwijzen' }, 'mgr');
  assert.deepEqual(w.m.delivery.kickoffs('ZAAK'), { ok: true, gemaakt: 1, overgeslagen: 0 }, 'a is klaar, b mag opnieuw');
});

test('2b. liet de klant zijn gegevens wissen, dan komt er voor zijn klus of project niets meer op de balie', () => {
  const gedaan = () => ({ ok: true, uitkomst: 'klaargezet' });
  const m = maak({ db: { data: {} }, save: () => {}, meelezers: () => ['W1'], uitgangen: { klussen: gedaan, projecten: gedaan },
    delivery: { klussen: () => [K('a', 'akkoord'), K('b', 'akkoord', null, 'Rode Vos')], projecten: () => [{ id: 'W1:p1', werkruimte: 'W1', klant: 'Stille Reiger', naam: 'Uitrol' }] } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['website'] }, 'mgr');
  const balie = () => m.balie.lijst('ZAAK').voorstellen, later = Date.now() + 8 * DAG;
  m.delivery.kickoffs('ZAAK'); m.delivery.updates('ZAAK');
  for (const v of balie()) m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr');
  assert.equal(m.balie.vergeet({ codenaam: 'Stille Reiger', key: 'user-1', isVan: (wie) => wie === 'Stille Reiger' }), 2);
  const voor = balie().length;
  m.delivery.kickoffs('ZAAK', later); m.delivery.updates('ZAAK', later);
  const nieuw = balie().slice(0, balie().length - voor);
  assert.deepEqual(nieuw.map((v) => [v.soort, v.klus && v.klus.klant]), [['update', 'Rode Vos']], 'alleen de klus van de ander loopt door');
  assert.equal(JSON.stringify(balie()).includes('Stille Reiger'), false);
});

test('3. een update pas een week na de goedgekeurde kickoff, en daarna hooguit eens per week', () => {
  const w = wereld({ vorm: 'je', klussen: [K('a', 'ingepland', '2027-02-01'), K('b', 'akkoord')] });
  assert.deepEqual(w.m.delivery.updates('ZAAK'), { ok: true, gemaakt: 0, overgeslagen: 0 }, 'zonder kickoff geen update');
  w.m.delivery.kickoffs('ZAAK');
  keur(w, w.balie().find((v) => v.klus.id === 'a'));
  assert.deepEqual(w.m.delivery.updates('ZAAK'), { ok: true, gemaakt: 0, overgeslagen: 1, waarom: '1 overgeslagen omdat de laatste stand minder dan een week oud is.' }, 'nog geen week');
  const later = Date.now() + 8 * DAG;
  assert.deepEqual(w.m.delivery.updates('ZAAK', later), { ok: true, gemaakt: 1, overgeslagen: 0 });
  const u = w.balie().find((v) => v.soort === 'update');
  assert.deepEqual(u.klus, { id: 'a', klant: 'Stille Reiger', omschrijving: 'Dakgoot a', wanneer: '2027-02-01' });
  assert.match(u.concept, /^Hoi,\n\nEen korte stand van je klus \(Dakgoot a\)\.\nHij staat in onze agenda op 1-2-2027\./);
  assert.equal(w.m.delivery.updates('ZAAK', later).overgeslagen, 1, 'er wacht er al een');
  keur(w, u);
  assert.equal(w.m.delivery.updates('ZAAK', Date.now() + 3 * DAG).gemaakt, 0, 'de laatste is minder dan een week oud');
  assert.equal(w.m.delivery.updates('ZAAK', Date.now() + 8 * DAG).gemaakt, 1, 'een week na de laatste update weer');
});

test('4. de berichten beloven geen voortgang en halen de huisregels', () => {
  for (const vorm of ['u', 'je']) {
    for (const k of [K('a', 'akkoord'), K('b', 'ingepland', '2027-03-15')]) {
      for (const t of [tekst.kickoffTekst(k, vorm), tekst.updateTekst(k, vorm)]) {
        assert.doesNotMatch(t, /procent|%|bijna klaar|al ver|op schema|korting|snel/i);
        assert.deepEqual(V.toets(t, null, 'update'), []);
      }
    }
  }
  assert.match(tekst.updateTekst(K('a', 'akkoord'), 'u'), /Er staat nog geen datum vast; we komen daar bij u op terug\./);
});

test('5. alleen de Delivery-afdeling maakt een kickoff of update, en die wordt niet hergebruikt', () => {
  const w = wereld({ klussen: [K('a', 'akkoord')] });
  for (const soort of ['kickoff', 'update']) {
    const r = w.m.balie.voorstel('ZAAK', { soort, uitgang: 'klussen', concept: 'Hallo' }, 'mgr');
    assert.equal(r.status, 400, soort);
    assert.match(r.error, /alleen de Delivery-afdeling/);
  }
  assert.equal(w.m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'klussen', concept: 'Hallo' }, 'mgr').status, 400);
  w.m.delivery.kickoffs('ZAAK');
  const v = w.balie()[0];
  keur(w, v);
  const h = w.m.repurposer.hergebruik('ZAAK', { id: v.id, uitgangen: ['salon'] }, 'mgr');
  assert.equal(h.status, 409);
  assert.match(h.error, /Alleen een post, een mail of een stuk van de site/);
});

test('6. de ingang leest de lopende klussen van de zaak via de klusketen, op codenaam', () => {
  const ingang = require('../server/opzet/kanalentoegang-afdelingen');
  const db = { data: { suppliers: [{ code: 'ZAAK' }], facturen: [], vakOffertes: [
    { id: 'o1', supplierCode: 'ZAAK', customerCodename: 'Stille Reiger', omschrijving: 'Dakgoot', status: 'akkoord', boekingRef: 'R-1', prijs: 300, at: '2026-12-01T00:00:00Z' },
    { id: 'o2', supplierCode: 'ZAAK', customerCodename: 'Stille Reiger', status: 'aangeboden', boekingRef: 'R-2', at: '2026-12-01T00:00:00Z' },
    { id: 'o3', supplierCode: 'ANDER', customerCodename: 'Stille Reiger', status: 'akkoord', boekingRef: 'R-3', at: '2026-12-01T00:00:00Z' }
  ] } };
  const k = ingang({ db: () => db, boekingenVanZaak: (c) => (c === 'ZAAK' ? [{ ref: 'R-1', wanneer: '2027-01-08T09:00', status: 'bevestigd' }] : []) });
  const uit = k.klussen('ZAAK', Date.parse('2026-12-20T10:00:00Z'));
  assert.deepEqual(uit.map((x) => [x.id, x.klant, x.stadium, x.wanneer]), [['o1', 'Stille Reiger', 'ingepland', '2027-01-08']]);
  assert.deepEqual(ingang({ db: () => null }).klussen('ZAAK'), []);
  /* Het scherm toont er 25; de afdeling krijgt ze allemaal, anders lijkt de 26e afgelopen. */
  db.data.vakOffertes = Array.from({ length: 30 }, (_, i) => ({ id: 'n' + i, supplierCode: 'ZAAK', customerCodename: 'Klant ' + i, omschrijving: 'Klus', status: 'akkoord', boekingRef: 'N-' + i, at: '2026-12-01T00:00:00Z' }));
  assert.equal(k.klussen('ZAAK', Date.parse('2026-12-20T10:00:00Z')).length, 30);
});

test('7. kickoffs en updates samen: hooguit twintig per keer, en wat bleef liggen staat erbij', () => {
  const w = wereld({ klussen: Array.from({ length: 23 }, (_, i) => K('k' + i, 'akkoord')) });
  const r = w.m.delivery.kickoffs('ZAAK');
  assert.deepEqual([r.gemaakt, r.overgeslagen], [20, 3]);
  assert.match(r.waarom, /^3 overgeslagen omdat er hooguit 20 per keer bij komen/);
});

test('8. wie alles afwijst en nog eens klikt, krijgt eerst wat nog niet aan de beurt was; klussen en projecten samen', () => {
  const kick = wereld({ klussen: Array.from({ length: 23 }, (_, i) => K('k' + i, 'akkoord')) });
  const wachtend = (balie) => balie().filter((v) => v.status === 'wacht').map((v) => (v.klus || v.project).id);
  const wijsAf = (m, balie) => { for (const v of balie()) if (v.status === 'wacht') m.balie.beslis('ZAAK', { id: v.id, actie: 'afwijzen' }, 'mgr'); };
  kick.m.delivery.kickoffs('ZAAK');
  const eerste = wachtend(kick.balie);
  wijsAf(kick.m, kick.balie);
  kick.m.delivery.kickoffs('ZAAK');
  const tweede = wachtend(kick.balie);
  assert.deepEqual([eerste.length, tweede.length, new Set([...eerste, ...tweede]).size], [20, 20, 23]);

  /* Updates: achttien klussen gaan voor vijf projecten. Drie projecten blijven liggen en horen daarna vooraan. */
  const klussen = Array.from({ length: 18 }, (_, i) => K('k' + i, 'akkoord')), projecten = Array.from({ length: 5 }, (_, i) => ({ id: 'W1:p' + i, werkruimte: 'W1', klant: 'Rode Vos', naam: 'Uitrol ' + i }));
  const m = maak({ db: { data: {} }, save: () => {}, meelezers: () => ['W1'], uitgangen: { klussen: () => ({ ok: true, uitkomst: 'klaargezet' }) }, delivery: { klussen: () => klussen, projecten: () => projecten } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['website'] }, 'mgr');
  const balie = () => m.balie.lijst('ZAAK').voorstellen, later = Date.now() + 8 * DAG;
  m.delivery.kickoffs('ZAAK');
  for (const v of balie()) m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr');
  m.delivery.updates('ZAAK', later);
  assert.deepEqual(wachtend(balie).filter((id) => id.startsWith('W1')).sort(), ['W1:p0', 'W1:p1']);
  wijsAf(m, balie);
  m.delivery.updates('ZAAK', later);
  assert.deepEqual(wachtend(balie).reverse().slice(0, 3), ['W1:p2', 'W1:p3', 'W1:p4'], 'zij gaan voor op de klussen die al zijn afgewezen');
  assert.equal(wachtend(balie).length, 20);
});
