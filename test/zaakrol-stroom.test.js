'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const staffSessie = require('../server/accounts/staff-sessie');
const monteerStroom = require('../server/routes/supplier/stroom');
const { maakSse } = require('../server/kern/sse');
const { meldingenVoor } = require('../server/kern/leverancier/personeelzicht');

/* Echte stroomroute, staff-sessiecontrole, personeelsfilter en SSE-afleverlaag.
   Alleen account-/sessieopslag, ticketoverdracht, bus en transport zijn fixtures.
   Het ticket levert een vast token; uitgifte en eenmaligheid vallen buiten deze
   proef. De echte stroomroute controleert zelf de bijbehorende sessie. Dit is
   geen HTTP-, SQL- of PostgreSQL-proef. Alle verbindingen sluiten via req.close,
   ook na een mislukte assertion, zodat de echte pingtimers worden opgeruimd. */
function omgeving(t) {
  const staff = { id: 4, supplier_code: 'AAA', member_id: 7, active: 1,
    name: 'Medewerker Vier', role: 'manager' };
  const lid = { id: 7, actief: 1, sessies_vanaf: 0 };
  const sessie = { role: 'supplier', code: 'AAA', staffId: 4, lid: 7,
    lidKey: 'user-7', lidInlogOp: 100, actor: 'Medewerker Vier',
    staffRole: 'manager', manager: true };
  const accounts = {
    legacyStaffPinToegestaan: () => false,
    getStaffById: id => id === staff.id && staff.active === 1 ? staff : null,
    getUserById: id => id === lid.id ? lid : null,
    isActief: u => !!u && u.actief === 1
  };
  accounts.controleerStaffSessie = s => staffSessie.controleer(accounts, s);
  const zaken = { AAA: { code: 'AAA' }, BBB: { code: 'BBB' } };
  const meldingen = {
    AAA: [
      { id: 'algemeen', title: 'Teambericht', read: false },
      { id: 'eigen', title: 'Eigen bericht', read: false, alleenVoor: { staffId: 4 } },
      { id: 'collega', title: 'Bericht collega', read: false, alleenVoor: { staffId: 9 } },
      { id: 'manager', title: 'Bericht manager', read: false, alleenVoor: { staffId: null } },
      { id: 'gelezen', title: 'Gelezen bericht', read: true }
    ],
    BBB: [{ id: 'andere-zaak', title: 'Ander zaakbericht', read: false }]
  };
  const routes = new Map(), ontvangers = new Map(), soorten = new Map();
  const sse = maakSse({ bus: { subscribe: (kanaal, fn) => ontvangers.set(kanaal, fn) } });
  const verbindingen = [];
  t.after(() => {
    for (const v of verbindingen) v.sluit();
    assert.equal(sse.sseClients.length, 0, 'alle geopende stroomclients zijn verwijderd');
  });
  monteerStroom({
    accounts, app: { get: (pad, fn) => routes.set(pad, fn) },
    findSupplier: code => zaken[code] || null,
    sessionFor: token => token === 'werk-token' ? sessie : null,
    sseClients: sse.sseClients, sseSend: sse.sseSend,
    sessiestroom: {
      soort: (naam, contract) => soorten.set(naam, contract),
      open: async (naam, ticket) => {
        assert.equal(naam, 'zaak');
        assert.equal(ticket, 'fixture-ticket');
        assert.equal(typeof soorten.get(naam).geldig, 'function');
        return { ok: true, token: 'werk-token' };
      }
    }
  }, (code, kijker) => meldingenVoor(meldingen[code], kijker).filter(n => !n.read));

  async function open() {
    const req = new EventEmitter();
    req.query = { ticket: 'fixture-ticket' };
    const stukken = [];
    let status, gesloten = false;
    const res = {
      status(n) { status = n; return this; },
      writeHead(n) { status = n; },
      write(tekst) {
        assert.equal(gesloten, false, 'geen transportwrite na sluiten');
        stukken.push(String(tekst));
        return true;
      },
      end() {
        if (gesloten) return;
        gesloten = true;
        req.emit('close');
      }
    };
    const v = { get status() { return status; }, tekst: () => stukken.join(''),
      events: () => leesEvents(stukken.join('')), sluit: () => res.end() };
    verbindingen.push(v);
    await routes.get('/api/supplier/stream')(req, res);
    return v;
  }
  function meld(code, id, staffId) {
    ontvangers.get('sse')({ doel: 'sup', match: code, event: 'notify',
      data: { id, title: 'Beschermd bericht' }, alleenVoor: { staffId } });
  }
  return { staff, sessie, open, meld, sse };
}

function leesEvents(tekst) {
  return tekst.split('\n\n').flatMap(blok => {
    const regels = blok.split('\n'), event = regels.find(r => r.startsWith('event: '));
    if (!event) return [];
    const data = regels.find(r => r.startsWith('data: '));
    assert.ok(data, 'elk geleverd event heeft een dataregel');
    return [{ event: event.slice(7), data: JSON.parse(data.slice(6)) }];
  });
}
const berichtIds = v => v.events().filter(e => e.event === 'notify').map(e => e.data.id);
const ongelezenIds = v => v.events().find(e => e.event === 'hello').data.unread.map(n => n.id);

test('Zaakrol-stroom: de eerste beschermde melding na degradatie bereikt de voormalige manager niet', async t => {
  const o = omgeving(t), oudeSessie = structuredClone(o.sessie), v = await o.open();
  assert.equal(v.status, 200);
  o.meld('AAA', 'collega-voor-degradatie', 9);
  assert.deepEqual(berichtIds(v), ['collega-voor-degradatie'], 'de actuele manager ontving het eerdere bericht');

  o.staff.role = 'staff';
  const voor = v.tekst();
  // Geen tussenbericht of losse geldig()-aanroep: dit is direct het eerste bericht.
  o.meld('AAA', 'collega-eerste-na-degradatie', 9);
  const eersteExtra = v.tekst().slice(voor.length);
  o.meld('AAA', 'eigen-na-degradatie', 4);
  assert.deepEqual({ eersteExtra, berichten: berichtIds(v) },
    { eersteExtra: '', berichten: ['collega-voor-degradatie', 'eigen-na-degradatie'] },
    'geen eerste-berichtlek; de nog actieve medewerker houdt wel zijn eigen melding');
  assert.deepEqual(o.sessie, oudeSessie, 'het token en de oude sessieclaims zijn niet aangepast');
});

test('Zaakrol-stroom: openen na degradatie geeft alleen eigen en gewone ongelezen meldingen', async t => {
  const o = omgeving(t), oudeSessie = structuredClone(o.sessie);
  o.staff.role = 'staff';
  const v = await o.open();
  assert.equal(v.status, 200, 'de actieve medewerker mag zijn eigen stroom openen');
  assert.deepEqual(ongelezenIds(v), ['algemeen', 'eigen'],
    'het echte hello-bericht bevat geen collega- of manager-ongelezen');
  assert.deepEqual(o.sessie, oudeSessie, 'de oude managersessie bleef dezelfde');
});

test('Zaakrol-stroom: de actuele manager ontvangt eigen en beschermde zaakmeldingen, nooit die van een andere zaak', async t => {
  const o = omgeving(t), v = await o.open();
  assert.equal(v.status, 200);
  assert.deepEqual(ongelezenIds(v), ['algemeen', 'eigen', 'collega', 'manager']);
  o.meld('AAA', 'eigen-live', 4);
  o.meld('AAA', 'collega-live', 9);
  const voor = v.tekst();
  o.meld('BBB', 'vreemde-zaak-live', 4);
  assert.equal(v.tekst(), voor, 'ook dezelfde staffId opent geen bericht van een andere zaak');
  assert.deepEqual(berichtIds(v), ['eigen-live', 'collega-live']);
});

test('Zaakrol-stroom: een personeelsplek bij een andere zaak opent geen stroom of ongelezen overzicht', async t => {
  const o = omgeving(t);
  o.staff.supplier_code = 'BBB';
  const v = await o.open();
  assert.equal(v.status, 401);
  assert.equal(v.tekst(), '', 'geen hello of andere inhoud van zaak AAA');
  assert.equal(o.sse.sseClients.length, 0);
});

test('Zaakrol-stroom: een promotie telt al voor de eerste beschermde melding met hetzelfde oude token', async t => {
  const o = omgeving(t);
  o.staff.role = 'staff';
  o.sessie.staffRole = 'staff'; o.sessie.manager = false;
  const oud = structuredClone(o.sessie), v = await o.open();
  assert.deepEqual(ongelezenIds(v), ['algemeen', 'eigen']);
  o.staff.role = 'manager';
  o.meld('AAA', 'collega-eerste-na-promotie', 9);
  assert.deepEqual(berichtIds(v), ['collega-eerste-na-promotie']);
  assert.deepEqual(o.sessie, oud, 'geen tokenvervanging nodig en geen sessieclaim bijgewerkt');
});

test('Zaakrol-stroom: een geldige nieuwe zaak, personeelsplek of accountbinding verhuist de oude stroom niet', async t => {
  for (const [naam, wijzig] of [
    ['zaak', o => { o.staff.supplier_code = 'BBB'; o.sessie.code = 'BBB'; }],
    ['personeelsplek', o => { o.staff.id = 9; o.sessie.staffId = 9; }],
    ['accountbinding', o => { o.sessie.lidKey = null; }]
  ]) {
    const o = omgeving(t), oud = await o.open(), voor = oud.tekst();
    wijzig(o);
    const nieuw = await o.open();
    assert.equal(nieuw.status, 200, naam + ': de nieuwe context is op zichzelf geldig');
    o.meld('AAA', 'oude-context-' + naam, 4);
    assert.equal(oud.tekst(), voor, naam + ': niets naar de verbinding met de oude binding');
    assert.equal(o.sse.sseClients.length, 1, naam + ': alleen de nieuwe verbinding blijft bestaan');
    o.meld(o.sessie.code, 'nieuwe-context-' + naam, o.sessie.staffId);
    assert.ok(berichtIds(nieuw).includes('nieuwe-context-' + naam), naam + ': de nieuwe verbinding blijft bruikbaar');
    assert.equal(oud.tekst(), voor, naam + ': de oude verbinding verhuisde niet mee');
  }
});

test('Zaakrol-stroom: een ontbrekende of onbekende rol geeft geen manager-ongelezen of collegamelding', async t => {
  for (const rol of [undefined, 'directie']) {
    const o = omgeving(t);
    o.staff.role = rol;
    const v = await o.open();
    assert.equal(v.status, 200);
    assert.deepEqual(ongelezenIds(v), ['algemeen', 'eigen']);
    o.meld('AAA', 'collega-onbekende-rol', 9);
    o.meld('AAA', 'eigen-onbekende-rol', 4);
    assert.deepEqual(berichtIds(v), ['eigen-onbekende-rol']);
  }
});
