/* Kindproces voor test/opslagsleutel.test.js en test/opslagsleutel.pg.test.js; een
   eigen proces, want de opslag en de kluis lezen hun omgeving bij het laden.

     vul    vult elke opslagplaats met haar EIGEN schrijver, onder RTG_ENC_KEY
     lees   leest alles met de eigen lezers terug

   Allebei geven ze op de laatste regel de inhoud als JSON, zodat een toets kan
   vergelijken wat erin ging met wat er na een sleutelwissel uitkomt. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

process.env.TX_RAM_ORDERS = '2'; // zo ligt de rest van de orders alleen in het grootboek
process.env.TX_KOP = '1';
process.env.RTG_OPSLAG_BLOKKEN = '1';
const MAP = process.env.RTG_DATA_DIR, UPLOADS = path.join(MAP, 'uploads');
const kluis = require('../../server/kluis');
const d = require('../../server/db');
const { db, save } = d;
const slaap = ms => new Promise(r => setTimeout(r, ms));
const lijstIn = m => { try { return fs.readdirSync(path.join(MAP, m)).sort(); } catch (e) { return []; } };

const media = require('../../server/media').maakMedia({ dir: MAP, env: process.env });
const bestanden = require('../../server/kern/bestanden').maakBestanden({ db, save, bijeen: d.bijeen, inBundel: d.inBundel,
  bewerkCollectie: d.bewerkCollectie, store: d.STORE, crypto, dir: MAP, schoon: (s, n) => String(s).slice(0, n), codenaamVan: k => 'Code ' + k,
  antivirus: { verwerk: () => ({ verdict: 'schoon' }) } });
const post = () => require('../../server/kern/mailbijlage')({ db, save, crypto, dir: MAP, antivirus: { verwerk: () => ({ verdict: 'schoon' }) } });
const journaal = require('../../server/kern/journaalbestand').maakJournaalbestand({ dir: path.join(MAP, 'journaal') });
// in een database heeft dit spoor eigen rijen, in de andere opslagsoorten staat het in de collectie
const spoor = () => require('../../server/kern/command/journaal').maakJournaal({ db, save, crypto,
  auditOpslag: save.audit?.open('apiSpoor'), vak: () => (db.data.apiSpoor = db.data.apiSpoor || {}) });
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMCAoHf3ZQAAAAASUVORK5CYII=';

/* Een database is klaar als ook het grootboek ernaast openstaat. In PostgreSQL gaat de
   schrijfpoort na een save buiten een verzoek even dicht, dus daar wacht ook elke save. */
async function klaar() {
  const ja = () => d.opslagKlaar() && (d.txLedgerActief() || !/^(sqlite|postgres)$/.test(d.STORE));
  for (let i = 0; i < 400 && !ja(); i++) await slaap(25);
  if (!ja()) throw new Error('de opslag wordt niet klaar');
}
const bewaar = () => { save(); return klaar(); };
// Wat een lid opdraagt bevestigt PostgreSQL alleen binnen een verzoek; dit is er een.
async function inVerzoek(werk) {
  if (d.STORE !== 'postgres') return werk();
  await klaar();
  const app = require('../../server/web')();
  app.use(d.postgresVerzoekMiddleware());
  app.post('/', (req, res, next) => Promise.resolve(werk()).then(() => res.json({}), next));
  const srv = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const antwoord = await fetch('http://127.0.0.1:' + srv.address().port, { method: 'POST' }), tekst = await antwoord.text();
  await new Promise(r => { srv.close(r); srv.closeAllConnections(); });
  if (!antwoord.ok) throw new Error('het verzoek is geweigerd: ' + antwoord.status + ' ' + tekst);
}
async function start() {
  await d.load();
  if (d.STORE === 'postgres') await d.startPostgres();
  if (d.STORE === 'sqlite') d.startSqliteSync();
  await klaar();
}

const steun = require('../../server/kern/welzijn-steun-opslag');
const steunProfiel = () => ({ g: { id: 'g1', code: 'PROEF' }, p: { id: 'p1', at: '2026-01-01T00:00:00.000Z' } });

async function vul() {
  for (let i = 0; i < 12; i++) db.data['proef' + i] = { nr: i, tekst: 'collectie ' + i };
  db.data.rtfos = { casussen: [{ id: 'cas1', contact: kluis.versleutel('Tel. 06 van casus 1') }, { id: 'cas2', contact: null },
    { id: 'cas3', contact: kluis.versleutel('Adres van casus 3') }] };
  const lid = steunProfiel(), K = steun(kluis), r = 'historie-revisie-0001';
  lid.p.steun = { versie: 1, revisie: r, consentRevisie: 'toestemming-rev-0001',
    toestemming: K.encode(lid, 'toestemming', { doel: steun.contract.DOEL, revisie: 'toestemming-rev-0001', soort: 'zelf', door: 'p1', verzoekId: 'verzoek-nummer-0001', hash: 'h' }),
    inhoud: K.encode(lid, 'historie', { doel: steun.contract.DOEL, revisie: r, import: null, bewijzen: [],
      regels: [{ id: 'steun-regel-nummer-1', dag: '2026-01-02', woord: 'zwaar', bron: 'nieuw' }] }) };
  db.data.foundation = { ...db.data.foundation, gezinnen: { PROEF: { ...lid.g, profielen: { p1: lid.p } } } };
  // groot genoeg om in blokken te gaan (server/db/kv-delen.js)
  db.data.payIdem = Object.fromEntries(Array.from({ length: 6000 }, (_, i) => ['idem-' + i, { ref: 'betaling-' + i, tekst: 'x'.repeat(40) }]));
  db.data.orders = []; db.data.paySaldi = { extern: -100, lid: 100 }; db.data.payBoekingen = [];
  await bewaar();

  if (d.txLedgerActief()) {
    for (let i = 0; i < 6; i++) d.ordersVoegToe({ ref: 'RTG-O-' + i, supplierCode: 'KIKUNOI', customerKey: 'user-1', total: 10 + i,
      paid: true, status: 'geserveerd', at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString() });
    await bewaar(); await d.txVeegNu(); await klaar();
    const boeking = { id: 'E1', van: 'extern', naar: 'lid', centen: 10, soort: 'terug', ref: 'R1' };
    const r = await d.economischeBoekingEenmaal({ sleutel: 'payout-terug:' + 'a'.repeat(64), afdruk: 'b'.repeat(64),
      identiteit: { domein: 'pay', van: 'extern', naar: 'lid', centen: 10, soort: 'terug', ref: 'R1' }, collecties: ['paySaldi', 'payBoekingen'] },
    () => { db.data.paySaldi.extern -= 10; db.data.paySaldi.lid += 10; db.data.payBoekingen.unshift(boeking); save(); return { ok: true, boeking }; });
    if (!r.ok) throw new Error('de economische boeking is geweigerd: ' + JSON.stringify(r));
  }
  const s = spoor();
  for (let i = 0; i < 5; i++) s.noteer({ actor: 'proef', actie: 'stap ' + i });

  const ontvangst = require('../../server/storingen/opslag').openOpslag(MAP);
  for (let i = 0; i < 3; i++) ontvangst.bewaar('melding-' + i, Buffer.from('ruw ' + i), { storing: i });
  ontvangst.close();

  // zoals routes/auth/verificatie.js een identiteitsbewijs neerzet; het tweede is er een van voor de naambinding
  fs.mkdirSync(UPLOADS, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(UPLOADS, '7-1700000000000-x.png'), kluis.versleutelBestand(Buffer.from('scan van 7'), '7-1700000000000-x.png'), { mode: 0o600 });
  fs.writeFileSync(path.join(UPLOADS, '8-1700000000000.png'), kluis.versleutelBuf(Buffer.from('oude scan van 8')), { mode: 0o600 });
  await media.bewaar('data:image/png;base64,' + PNG);
  await media.bewaarBestandPrive(Buffer.from(PNG, 'base64'), 'image/png', 1e6);
  // een bestand uit de tijd dat er nog geen sleutel was
  fs.writeFileSync(path.join(MAP, 'media', '0'.repeat(32) + '.png'), Buffer.from(PNG, 'base64'), { mode: 0o600 });
  await inVerzoek(async () => {
    const f = await bestanden.bestandenUpload('lid-1', { naam: 'contract.txt', dataUrl: 'data:text/plain;base64,' + Buffer.from('een contract').toString('base64') });
    if (f.error) throw new Error(f.error);
  });
  post().verwerk('bericht-1', [{ naam: 'bijlage.txt', soort: 'text/plain', inhoud: Buffer.from('een bijlage') }], { van: 'buiten' });
  const { toOutbox } = require('../../server/mail-outbox')({ FROM: 'proef@rtg.test' });
  toOutbox('lid@voorbeeld.test', 'Uw link', 'https://voorbeeld.test/geheim');
  for (let i = 0; i < 4; i++) journaal.noteerRegel({ nr: i, wat: '/api/x' + i });
  journaal.spoelNu();
  // een afgerond ticket; het tweede bestand kreeg halverwege een regel een storing, het derde is van voor de sleutel
  const archief = path.join(MAP, 'archief'), { voegToe } = require('../../server/archiefregels');
  fs.mkdirSync(archief, { recursive: true, mode: 0o700 });
  voegToe(path.join(archief, 'orders-2026-01.jsonl'), [{ ref: 'A1', wens: 'geen noten' }, { ref: 'A2' }]);
  const om = path.join(archief, 'orders-2026-02.jsonl');
  fs.writeFileSync(om, kluis.versleutel('{"ref":"A3"}').slice(0, 40)); voegToe(om, [{ ref: 'A3' }]);
  fs.appendFileSync(om, kluis.versleutel('{"ref":"A4"}')); voegToe(om, [{ ref: 'A5' }]);
  fs.writeFileSync(path.join(archief, 'orders-2025-12.jsonl'), '{"ref":"A0","naam":"José"}\n');
  await bewaar();
}

async function lees() {
  const D = db.data, uit = { kv: {}, casus: [], bestand: {} };
  for (const k of Object.keys(D)) if (/^proef|^pay/.test(k)) uit.kv[k] = D[k];
  // te groot voor de uitvoer; de afdruk bewijst hetzelfde
  uit.kv.payIdem = require('crypto').createHash('sha256').update(JSON.stringify(D.payIdem || null)).digest('hex');
  uit.casus = D.rtfos.casussen.map(c => c.contact && kluis.ontsleutel(c.contact));
  const g = D.foundation.gezinnen.PROEF, p = g.profielen.p1;
  uit.steun = [steun(kluis).consent({ g, p }), steun(kluis).inhoud({ g, p })];
  if (d.txLedgerActief()) uit.orders = (await d.txLedgerVanKlant('orders', 'user-1', 50, 0)).map(o => o.ref + '=' + o.total).sort();
  if (d.STORE === 'sqlite' || d.STORE === 'postgres') {
    // een herhaling geeft het bewaarde antwoord terug, en rekent dus niets opnieuw
    uit.boeking = await d.economischeBoekingEenmaal({ sleutel: 'payout-terug:' + 'a'.repeat(64), afdruk: 'b'.repeat(64),
      identiteit: { domein: 'pay', van: 'extern', naar: 'lid', centen: 10, soort: 'terug', ref: 'R1' }, collecties: ['paySaldi', 'payBoekingen'] },
    () => { throw new Error('de boeking is niet teruggevonden'); });
  }
  uit.spoor = { stand: spoor().controleer(), acties: spoor().recent(10).map(r => r.actie) };
  const { DatabaseSync } = require('node:sqlite'), s = new DatabaseSync(path.join(MAP, 'storingen.db'), { readOnly: true });
  uit.ontvangsten = s.prepare('SELECT id, inhoud FROM ontvangsten ORDER BY id').all().map(r => [r.id, JSON.parse(kluis.ontsleutel(r.inhoud))]);
  s.close();
  for (const n of lijstIn('uploads')) uit.bestand['uploads/' + n] = kluis.ontsleutelBestand(fs.readFileSync(path.join(UPLOADS, n)), n).toString();
  for (const n of lijstIn('media')) uit.bestand['media/' + n] = (await media.leesBuf(n)).toString('base64');
  for (const it of bestanden.bestandenLijst('lid-1', { alleenLezen: true }).items) uit.bestand[it.naam] = bestanden.bestandenHaal('lid-1', it.id).dataUrl;
  for (const b of post().bij('bericht-1')) uit.bestand[b.naam] = post().open(b.id).inhoud.toString();
  for (const n of lijstIn('outbox')) uit.bestand['outbox/' + n] = kluis.ontsleutel(fs.readFileSync(path.join(MAP, 'outbox', n), 'utf8'));
  uit.journaal = journaal.lees(100);
  const archief = require('../../server/archiefregels');
  uit.archief = lijstIn('archief').map(n => [n, [...archief.lees(path.join(MAP, 'archief', n), zin => { throw new Error(zin); })]]);
  return uit;
}

(async () => {
  await start();
  if (process.argv[2] === 'vul') await vul();
  const uit = await lees();
  await d.flushBijAfsluiten();
  console.log('\n' + JSON.stringify(uit));
  process.exit(0);
})().catch(e => { console.error('GEWEIGERD: ' + e.stack); process.exit(3); });
