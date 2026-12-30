/* DE CENTRALE DIENSTTARIEVEN STAAN STANDAARD OP NUL, ZIJN ALLEEN DOOR DE
   BOARDROOM AANPASBAAR MET REDEN EN AUDITLOG, EN RAKEN PARTNER_COMMISSIE NIET.
   RTG Thuis leest thuis.servicekosten_lid_pct live (standaard 0%) en toont geen
   verouderde "RTG Bank-rekening" of tegenspraak over partnercommissie meer. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { maakDienstTarieven } = require('../server/kern/commercie/tarieven');
const maakThuis = require('../server/kern/thuis');

function maakFakeDb() {
  const saves = { n: 0 };
  const db = { data: { thuisHuizen: {}, thuisBoekingen: [] } };
  const save = () => { saves.n++; };
  return { db, save, saves };
}

test('standaard staan alle diensttarieven op 0 zonder de opslag bij lezen te muteren', () => {
  const { db, save, saves } = maakFakeDb();
  const t = maakDienstTarieven({ db, save, nu: () => '2026-12-26T10:00:00.000Z' });
  const ov = t.overzicht();
  assert.equal(ov.ok, true);
  assert.equal(ov.versie, 0);
  assert.equal(ov.partnerCommissiePct, 0);
  assert.equal(ov.tarieven.length, Object.keys(t.DEFINITIES).length);
  for (const r of ov.tarieven) {
    /* Een uitzondering: € 5 voor het tekenen van een loonrun stelde de eigenaar zelf vast
       (30 december 2026). Elk ander tarief begint op nul. */
    const start = r.sleutel === 'payroll.handtekening_centen' ? 500 : 0;
    assert.equal(r.standaard, start);
    assert.equal(r.actief, start);
    assert.equal(r.gepland, null);
  }
  assert.equal(db.data.dienstTarieven, undefined, 'read-only overzicht mag geen collectie aanmaken');
  assert.equal(saves.n, 0);
});

test('wijzigen verhoogt versie, schrijft auditlog en weigert ongeldige of retroactieve invoer', () => {
  let nu = '2026-12-26T10:00:00.000Z';
  const { db, save, saves } = maakFakeDb();
  const t = maakDienstTarieven({ db, save, nu: () => nu });

  assert.equal(t.zet({ sleutel: 'onbekend', waarde: 1, reden: 'test', door: 'baas' }).status, 400);
  assert.equal(t.zet({ sleutel: 'partner_commissie', waarde: 10, reden: 'proberen', door: 'baas' }).status, 409);
  assert.equal(t.zet({ sleutel: 'thuis.servicekosten_lid_pct', waarde: -1, reden: 'negatief', door: 'baas' }).status, 400);
  assert.equal(t.zet({ sleutel: 'thuis.servicekosten_lid_pct', waarde: 99, reden: 'te hoog', door: 'baas' }).status, 400);
  assert.equal(t.zet({ sleutel: 'payment_service.vast_centen', waarde: 12.5, reden: 'half centje', door: 'baas' }).status, 400);
  assert.equal(t.zet({ sleutel: 'payment_service.vast_centen', waarde: 25, reden: 'ok', door: 'baas' }).status, 400);
  assert.equal(t.zet({ sleutel: 'payment_service.vast_centen', waarde: 25, reden: 'terugwerkend', ingangsDatum: '2026-12-25T00:00:00.000Z', door: 'baas' }).status, 400);
  assert.equal(saves.n, 0);

  const r1 = t.zet({ sleutel: 'payment_service.vast_centen', waarde: 25, reden: 'Pilot betaaldienst', door: 'eigenaar' });
  assert.equal(r1.ok, true);
  assert.equal(r1.entry.versie, 1);
  assert.equal(r1.entry.vorige, 0);
  assert.equal(r1.entry.nieuwe, 25);
  assert.equal(r1.entry.door, 'eigenaar');
  assert.equal(t.waarde('payment_service.vast_centen'), 25);

  const r2 = t.zet({
    sleutel: 'thuis.servicekosten_lid_pct',
    waarde: 2.5,
    reden: 'Aangekondigd voor 2027',
    ingangsDatum: '2027-01-01T00:00:00.000Z',
    door: 'eigenaar'
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.entry.toekomstig, true);
  assert.equal(t.waarde('thuis.servicekosten_lid_pct'), 0, 'toekomstig tarief mag nog niet actief zijn');

  nu = '2027-01-01T00:00:01.000Z';
  assert.equal(t.waarde('thuis.servicekosten_lid_pct'), 2.5, 'na ingangsdatum wordt het tarief actief');
  const ov = t.overzicht();
  assert.equal(ov.log.length, 2);
  assert.equal(ov.log[0].versie, 2);
});

test('RTG Thuis leest thuis.servicekosten_lid_pct live en bevat geen RTG Bank- of commissie-tegenspraak', () => {
  const { db, save } = maakFakeDb();
  const dt = maakDienstTarieven({ db, save, nu: () => '2026-12-26T10:00:00.000Z' });
  const crypto = require('node:crypto');
  const schoon = (v, n) => String(v || '').trim().slice(0, n || 120);
  const { thuis } = maakThuis({
    db, save, crypto, schoon,
    reiswijzer: () => null,
    landVind: () => null,
    findSupplier: (c) => ({ code: c, name: 'Huis BV' }),
    LANDEN: [{ code: 'NL', naam: 'Nederland', logiesBtw: 9 }],
    dienstTarieven: dt
  });
  const aan = thuis.thuisHuisZet('host1', {
    titel: 'Grachtenhuis', plaats: 'Amsterdam', land: 'NL', type: 'woning',
    prijs: 100, schoonmaak: 20, maxGasten: 2, instant: true, live: true
  });
  assert.equal(aan.ok, true);
  const id = aan.huis.id;

  const d0 = thuis.thuisDetail(id, '2027-02-01', '2027-02-03');
  assert.equal(d0.huis.prijsopbouw.serviceKosten, 0);
  assert.equal(d0.huis.prijsopbouw.totaal, 220);

  dt.zet({ sleutel: 'thuis.servicekosten_lid_pct', waarde: 5, reden: 'Toets tariefwijziging', door: 'eigenaar' });
  const d5 = thuis.thuisDetail(id, '2027-02-01', '2027-02-03');
  assert.equal(d5.huis.prijsopbouw.serviceKosten, 10);
  assert.equal(d5.huis.prijsopbouw.totaal, 230);

  const bordZaak = thuis.thuisHostBord('zaak:Z1');
  assert.match(bordZaak.uitbetaling, /rekent verblijven nog niet af/);
  assert.doesNotMatch(bordZaak.uitbetaling, /RTG Bank/);
  assert.doesNotMatch(bordZaak.uitbetaling, /gewone partnercommissie/);
  assert.match(bordZaak.uitbetaling, /5% servicekosten/);

  const zBord = thuis.thuisZakelijkBord('zaak:Z1');
  assert.match(zBord.uitleg, /rekent verblijven nog niet af/);
  assert.doesNotMatch(zBord.uitleg, /RTG Bank/);
  assert.match(zBord.uitleg, /5% servicekosten/);
  assert.match(zBord.uitleg, /geen commissie/);

  const dir = path.join(__dirname, '..', 'server', 'kern', 'thuis');
  for (const f of ['index.js', 'boeken.js', 'extra.js', 'zakelijk.js']) {
    const bron = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.doesNotMatch(bron, /RTG Bank/, f + ' bevat nog RTG Bank');
    assert.doesNotMatch(bron, /gewone partnercommissie/, f + ' bevat nog gewone partnercommissie');
  }
});

test('boardroom-routes voor tarieven zijn afgeschermd en gekoppeld in kantoren/tarieven.js', () => {
  const routes = {};
  const app = { post: (p, ...fns) => { routes[p] = fns; } };
  const boardroomAuth = (req, res, next) => next();
  const { db, save } = maakFakeDb();
  require('../server/routes/kantoren/tarieven')({ app, boardroomAuth, db, save });
  assert.ok(routes['/api/office/tarieven']);
  assert.ok(routes['/api/office/tarieven/zet']);
  assert.equal(routes['/api/office/tarieven'][0], boardroomAuth);
  assert.equal(routes['/api/office/tarieven/zet'][0], boardroomAuth);

  let code = 200;
  let body = null;
  const res = {
    status(c) { code = c; return this; },
    json(b) { body = b; return this; }
  };
  routes['/api/office/tarieven/zet'][1]({ body: { sleutel: 'ticketing_service.vast_centen', waarde: 50, reden: 'Toets' } }, res);
  assert.equal(code, 200);
  assert.equal(body.ok, true);
  assert.equal(body.entry.nieuwe, 50);
  assert.equal(body.entry.door, 'boardroom');
});
