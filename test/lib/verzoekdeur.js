/* DE VERZOEKGRENS VAN POSTGRESQL OP EEN ECHTE HTTP-SERVER, MET EEN NAGEBOOTSTE MOTOR
   (server/db/postgres-verzoeken.js). Voor test/blijvend.test.js en test/weigering-telt.test.js;
   de laag eronder, met de vroege commits, staat in ./verzoekopslag.js. */
'use strict';
const web = require('../../server/web');
const state = require('../../server/db/state');
const context = require('../../server/db/verzoekcontext');
const maakGrens = require('../../server/db/postgres-verzoeken');

const save = () => context.noteerSave();
const kopie = v => JSON.parse(JSON.stringify(v));

/* Een motor die elke vastlegging telt en kan weigeren. `traag` laat een vastlegging even
   duren, zodat verzoeken die tegelijk komen elkaar ook echt treffen. */
function maakMotor() {
  const m = { commits: [], faal: null, traag: 0,
    async commitVerzoek(data, wijzigingen) {
      if (m.traag) await new Promise(r => setTimeout(r, m.traag));
      if (m.faal && m.faal(wijzigingen)) throw Object.assign(new Error('proef: de database weigert'), { code: m.code || 'PROEF' });
      for (const w of wijzigingen) data[w.sleutel] = JSON.parse(w.waardeJson);
      m.commits.push(wijzigingen.map(w => w.sleutel).sort());
      return { geschreven: wijzigingen.length };
    },
    pool: { query: async () => ({ rows: [{ ok: 1 }] }) },
    laadAlles: async () => state.getRuweData(), openstaandeWijzigingen: () => [] };
  return m;
}

async function opzet(t, basis, routes) {
  state.setRuweData(kopie(basis));
  const motor = maakMotor();
  const grens = maakGrens({ store: 'postgres', db: state.db, state, motor: () => motor,
    slot: fn => fn(), basisKlaar: () => true });
  grens.gestart();
  const app = web(); app.use(grens.middleware()); app.use(web.json());
  routes(app);
  const srv = await new Promise((ja, nee) => { const s = app.listen(0, '127.0.0.1', () => ja(s)); s.on('error', nee); });
  t.after(() => new Promise(r => { grens.stop(); srv.close(r); }));
  const basisUrl = `http://127.0.0.1:${srv.address().port}`;
  const post = async (pad, body) => {
    const r = await fetch(basisUrl + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { motor, post, data: () => state.getRuweData() };
}

module.exports = { opzet, save, state, context };
