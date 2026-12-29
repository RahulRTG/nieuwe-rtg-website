'use strict';
/* Een eigen proces voor test/opslag-buiten-verzoek.pg.test.js, want server/db start maar een keer per proces op en laat
   zijn verbindingen open. Meldt op de laatste regel wat er in de database staat, wat deze server ziet, en wat er doorging. */
const opslag = require('../../server/db'), context = require('../../server/db/verzoekcontext');
const { Pool } = require('../../server/pgwire');

(async () => {
  opslag.load();
  const data = opslag.db.data, uit = {}, gevolg = [], regels = [];
  Object.assign(data, { taak: { t1: { stand: 'open' } }, lijst: { a: 1 }, teller: { n: 0 } });
  await opslag.startPostgres();
  console.error = (...a) => regels.push(a.join(' '));
  const ander = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 }), nu = () => opslag.db.data;
  const tot = async ja => { for (let i = 0; i < 400 && !(await ja()); i++) await new Promise(r => setTimeout(r, 20)); };
  const open = () => opslag.postgresSchrijfStand().writeHealthy === true;
  const rij = async k => (await ander.query('SELECT val, weg FROM kv WHERE key=$1', [k])).rows[0];
  // zoals elke server: een hoger nummer, en een seintje aan de rest
  const schrijf = async (k, val, weg) => { await ander.query("UPDATE kv SET val=$2, weg=$3, ver=nextval('kv_ver_seq') WHERE key=$1", [k, val, !!weg]);
    await ander.query("SELECT pg_notify('rtg_kv', $1)", [k]); };
  await tot(open);

  // een klok zet een stand, met een mail eraan; binnen de honderd milliseconden die het herstel wacht, zet een ander haar anders
  nu().taak.t1.stand = 'betaald'; opslag.save(); context.haakNaCommit(() => gevolg.push('mail'));
  await schrijf('taak', JSON.stringify({ t1: { stand: 'geannuleerd' } }));
  await tot(() => open() && nu().taak.t1.stand === 'geannuleerd');
  uit.anders = { database: JSON.parse((await rij('taak')).val).t1.stand, server: nu().taak.t1.stand, open: open(), gevolg: gevolg.slice(),
    gemeld: regels.some(r => /NIET vastgelegd \(taak\)/.test(r)) };

  // een ander wist de hele collectie (npm run kvwis) terwijl er hier iets in openstaat
  nu().lijst.a = 2; opslag.save();
  await schrijf('lijst', '', true);
  await tot(() => open() && nu().lijst === undefined);
  uit.gewist = { database: (await rij('lijst')).weg, server: nu().lijst === undefined, open: open() };

  nu().teller.n = 1; opslag.save(); context.haakNaCommit(() => gevolg.push('teller'));
  await tot(() => gevolg.length);
  uit.daarna = { database: JSON.parse((await rij('teller')).val).n, gevolg, open: open() };
  console.log(JSON.stringify(uit)); process.exit(0);
})().catch(e => { console.log('FOUT ' + e.stack); process.exit(1); });
