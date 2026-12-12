/* Afzonderlijk proces met de echte datastore en private diskbackend. Alleen
   de scanneradministratie gebruikt een los testregister; geen HTTP/Clam-proof. */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const d = require('../../server/db');
const { maakAppstore } = require('../../server/kern/appstore');
const dir = process.env.RTG_DATA_DIR, modus = process.argv[2];
const FOTO = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAADHRFWHRHUFMANTIuMSw0LjMwjiV2AAAAFUlEQVR4nGOokNP4D8IMJxZE/QdhAEXMCP2u5XZBAAAAAElFTkSuQmCC';
let sql;
async function trigger(aan) {
  if (d.STORE === 'postgres') {
    sql ||= new (require('../../server/pgwire').Pool)({ connectionString: process.env.DATABASE_URL, max: 1 });
    await sql.query('DROP TRIGGER IF EXISTS appmedia_proef_fout ON kv');
    if (aan) {
      await sql.query("CREATE OR REPLACE FUNCTION appmedia_proef_weiger() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'appmedia commit geweigerd'; END $$ LANGUAGE plpgsql");
      await sql.query("CREATE TRIGGER appmedia_proef_fout BEFORE INSERT OR UPDATE ON kv FOR EACH ROW WHEN (NEW.key='appstore') EXECUTE FUNCTION appmedia_proef_weiger()");
    }
  } else {
    sql ||= new (require('node:sqlite').DatabaseSync)(path.join(dir, 'store.db'));
    sql.exec('DROP TRIGGER IF EXISTS appmedia_proef_fout');
    if (aan) sql.exec("CREATE TRIGGER appmedia_proef_fout BEFORE INSERT ON kv WHEN NEW.key='appstore' BEGIN SELECT RAISE(ABORT,'appmedia commit geweigerd'); END");
  }
}
async function basis() {
  const db = { data: {}, writable: true }, antivirus = require('../../server/kern/antivirus')({ db, save() {} });
  const args = { db, save() {}, dir, store: 'ontwikkeling',
    bewerkCollectie: require('../../server/db/collectie-bewerken')({ store: 'ontwikkeling', db, save() {} }) };
  const a = maakAppstore({ ...args, antivirus }).appstore;
  a.uitgeverAanvragen({ org: 'O-MEDIA', naam: 'Teststudio', contact: 'proef@example.test' });
  a.uitgeverBesluit({ org: 'O-MEDIA', besluit: 'toegelaten', door: 'Testbeoordelaar', doorKey: 'user-2' });
  const werk = require('../../server/kern/appstore/samen-voorbeeld').voorbeeld('foto-proef');
  const r = a.inzenden({ org: 'O-MEDIA', inzender: { soort: 'persoon', id: 'user-1' }, ...werk });
  if (r.error) throw new Error(JSON.stringify(r));
  a.toegankelijk.noteer({ versieId: r.versie.id, stand: 'in-orde', fouten: 0, door: 'synthetische proef' });
  const p = a.besluit({ versieId: r.versie.id, besluit: 'gepubliceerd', door: 'Testbeoordelaar', doorKey: 'user-2' });
  if (p.error) throw new Error(p.error);
  const w = maakAppstore(args).appstoreWinkel;
  const uitnodiging = await a.distributie.nodigUit('O-MEDIA', 'foto-proef', 'alice', 3);
  if (uitnodiging.status !== 200) throw new Error(JSON.stringify(uitnodiging));
  const toegang = await a.distributie.aanvaard('alice', 'foto-proef', uitnodiging.code);
  if (toegang.status !== 200) throw new Error(JSON.stringify(toegang));
  const i = w.installeer('alice', 'foto-proef', ['samen.deelnemen', 'media.eigen']);
  if (i.error) throw new Error(i.error);
  await d.bewerkCollectie({ appstore: 'kaart' }, v => { v.appstore = JSON.parse(JSON.stringify(db.data.appstore)); });
}
async function run() {
  d.load();
  // Deze worker mag uitsluitend de apart aangemaakte proefdatabase gebruiken.
  if (d.STORE === 'postgres') {
    if (!/^\/(rtg_appmedia_|living_world_test_)[a-f0-9]+$/.test(new URL(process.env.DATABASE_URL).pathname)) throw new Error('Geen geïsoleerde appmedia-proefdatabase.');
    await d.startPostgres();
  }
  await trigger(false);
  if (!['inspecteer', 'herstel'].includes(modus)) await basis();
  const antivirus = require('../../server/kern/antivirus')({ db: { data: {} }, save() {} });
  antivirus.keurDataUrl = require('../../server/kern/uploadquarantaine').maakUploadquarantaine({ dir, antivirus, clamd: null }).keurDataUrl;
  const media = require('../../server/media').maakMedia({ dir, env: {} });
  const a = maakAppstore({ db: d.db, save: d.save, dir, antivirus, media, bewerkCollectie: d.bewerkCollectie, store: d.STORE }).appstore;
  a.appMedia.stop();
  const rijen = () => a.app('foto-proef').samen?.media || [];
  let antwoord;
  if (modus === 'herstel') {
    await d.bewerkCollectie({ appstore: 'kaart' }, v => {
      for (const m of v.appstore.apps['foto-proef'].samen.media) m.op = '2000-01-01T00:00:00.000Z';
    });
    await a.appMedia.herstel(); // bewust buiten een HTTP-verzoek
  } else if (modus !== 'inspecteer') {
    if (modus === 'reserveer-fout') {
      const scan = antivirus.keurDataUrl;
      antivirus.keurDataUrl = async (...args) => { const r = await scan(...args); await trigger(true); return r; };
    }
    const schrijf = media.schrijfPrive;
    media.schrijfPrive = async (...args) => {
      await schrijf(...args);
      if (modus === 'crash') { fs.writeSync(1, 'BYTES_GESCHREVEN\n'); process.kill(process.pid, 'SIGKILL'); }
      if (modus === 'ontvangst-fout') await trigger(true);
    };
    antwoord = await a.appMedia.kies('alice', 'foto-proef', { dataUrl: 'data:image/png;base64,' + FOTO, alt: 'Testfoto', verzoekId: 'crash-proef-foto' });
    if (modus === 'wis-fout') {
      if (antwoord.status !== 200) throw new Error(JSON.stringify(antwoord));
      const wis = media.wisPrive;
      media.wisPrive = async ref => { await wis(ref); await trigger(true); };
      antwoord = await a.appMedia.wis('alice', 'foto-proef', antwoord.media.id);
    }
  }
  const records = await Promise.all(rijen().map(async m => ({ id: m.id, stand: m.stand, ref: m.ref, bestaat: !!m.ref && await media.bestaat(m.ref) })));
  fs.writeSync(1, 'UITKOMST:' + JSON.stringify({ antwoord, records, bestanden: fs.existsSync(path.join(dir, 'media')) ? fs.readdirSync(path.join(dir, 'media')) : [] }) + '\n');
  if (sql?.end) await sql.end(); else sql?.close();
}
run().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
