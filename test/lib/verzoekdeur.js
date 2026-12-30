/* DE VERZOEKGRENS VAN POSTGRESQL OP EEN ECHTE HTTP-SERVER (server/db/postgres-verzoeken.js), met daarachter
   de opslaglaag van ./verzoekopslag.js: alles is echt, behalve de databaseverbinding. Voor
   test/blijvend.test.js, test/weigering-telt.test.js, test/weigering-laat-staan.test.js en
   test/een-keer.test.js.

   `bewaard(k)` is wat er in de DATABASE staat, en daar gaat een toets over: wat alleen in het geheugen van
   de server staat, is na een herstart weg. `zet(doe)` verandert de stand zoals een ander verzoek dat doet,
   met een eigen vastlegging. */
'use strict';
const web = require('../../server/web');
/* De eigen opslaglaag van de server eerst. Bij het laden meldt die zich aan voor de vastlegging na een weigering
   (server/db/achtergrondverzoek.js); laadt een module haar pas halverwege een toets, dan ging het buiten de
   nagespeelde database om en was de toets groen op het geheugen. */
require('../../server/db');
const state = require('../../server/db/state');
const context = require('../../server/db/verzoekcontext');
const maakGrens = require('../../server/db/postgres-verzoeken');
const { opslag } = require('./verzoekopslag');

const save = () => context.noteerSave();

/* De motor telt elke vastlegging van een verzoek en kan haar weigeren. `traag` laat haar even duren, zodat
   verzoeken die tegelijk komen elkaar ook echt treffen. */
function maakMotor(pg) {
  const m = { ...pg, commits: [], faal: null, traag: 0,
    async commitVerzoek(data, wijzigingen, ...rest) {
      if (m.traag) await new Promise(r => setTimeout(r, m.traag));
      if (m.faal && m.faal(wijzigingen)) throw Object.assign(new Error('proef: de database weigert'), { code: m.code || 'PROEF' });
      const uit = await pg.commitVerzoek(data, wijzigingen, ...rest);
      m.commits.push(wijzigingen.map(w => w.sleutel).sort());
      return uit;
    },
    pool: { query: async () => ({ rows: [{ ok: 1 }] }) },
    laadAlles: async () => state.getRuweData(), openstaandeWijzigingen: () => [] };
  return m;
}

async function opzet(t, basis, routes) {
  const o = opslag(basis), motor = maakMotor(o.motor);
  const grens = maakGrens({ store: 'postgres', db: state.db, state, motor: () => motor, slot: o.slot, basisKlaar: () => true });
  o.stand.opFout = grens.ongezond;
  grens.gestart();
  const app = web(); app.use(grens.middleware()); app.use(web.json());
  routes(app, o.stap, o);
  const srv = await new Promise((ja, nee) => { const s = app.listen(0, '127.0.0.1', () => ja(s)); s.on('error', nee); });
  t.after(() => new Promise(r => { grens.stop(); srv.close(r); }));
  const basisUrl = `http://127.0.0.1:${srv.address().port}`;
  const post = async (pad, body) => {
    const r = await fetch(basisUrl + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const zet = doe => o.verzoek(() => { doe(state.db.data); save(); });
  return { motor, post, zet, adres: basisUrl, stap: o.stap, data: () => state.getRuweData(), bewaard: o.bewaard, storingen: o.storingen };
}

/* Een handler of een database die er even over doet, zodat twee verzoeken elkaar echt kruisen. Dit is nabootsing: een toets
   wacht hier zelf nooit op, die wacht op de antwoorden. */
const duurt = ms => new Promise(r => setTimeout(r, ms));

module.exports = { opzet, save, state, context, duurt };
