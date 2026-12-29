'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { startServer, stopHard, stopNet, maakBetaaldRtgTestaccount } = require('../helper');
module.exports = async (extraEnv = {}) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ondernemen-'));
  const env = { RTG_DATA_DIR: tmp, SMTP_URL: '', PAYMENT_ENABLED: 'false', ...extraEnv };
  let server = await startServer({ env });
  async function api(pad, b = {}, token, headers = {}) {
    const r = await fetch(server.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers }, body: JSON.stringify(b) });
    return { status: r.status, body: await r.json() };
  }
  const maakRuimte = async naam => (await api('/api/bedrijf/werkruimte/maak', { naam, idem: crypto.randomUUID() })).body;
  /* De opbouw hieronder doet asserts terwijl de server al draait. Faalt er
     een, dan krijgt de toets nooit een object om af te sluiten en blijft de
     server hangen (de mutatieproef zag dat als een lekkende handle). Daarom
     stopt de fixture bij een fout in de opbouw zelf de server en gooit hij de
     fout door. */
  try {
  const ruimte = await maakRuimte('Ondernemerswerk');
  const beheer = { werkruimte: ruimte.werkruimte, beheerToken: ruimte.beheerToken };
  async function lid(naam, rollen, extra = {}) {
    const a = (await api('/api/bedrijf/lid/aanmeld', { werkruimte: ruimte.werkruimte, naam, ...extra })).body;
    assert.equal((await api('/api/bedrijf/lid/besluit', { ...beheer, lidId: a.lidId, akkoord: true })).status, 200);
    assert.equal((await api('/api/bedrijf/lid/rollen', { ...beheer, lidId: a.lidId, rollen })).status, 200);
    return { id: a.lidId, context: { werkruimte: ruimte.werkruimte, lidToken: a.lidToken } };
  }
  const eigenaar = await lid('Ondernemer', ['directie']);
  const doe = (soort, b = {}, context = eigenaar.context) => api('/api/bedrijf/praktijk/' + soort, { ...context, idem: crypto.randomUUID(), ...b });
  assert.equal((await doe('inrichten', { profiel: 'dienstverlening', land: 'NL', valuta: 'EUR', tijdzone: 'Europe/Amsterdam', versie: 0 })).status, 200);
  const aanbod = (await doe('aanbod', { naam: 'Workshop', soort: 'dienst', prijswijze: 'vast', bedragMinor: 12000, locatie: 'Haarlem' })).body.aanbodId;
  async function maakWerk(klant = 'Klant Een') {
    const id = (await doe('vraag', { aanbodId: aanbod, klant, vraag: 'Een workshop organiseren' })).body.projectId;
    assert.equal((await doe('stap', { projectId: id, versie: 1, stap: 'voorstel', bedragMinor: 12000, toelichting: 'Workshop inclusief locatie' })).status, 200);
    assert.equal((await doe('stap', { projectId: id, versie: 2, stap: 'akkoord', toelichting: 'Akkoord per telefoon' })).status, 200);
    return id;
  }
  const beeld = (b = {}, context = eigenaar.context) => api('/api/bedrijf/ondernemen', { ...context, ...b });
  return { api, beheer, eigenaar, doe, lid, maakWerk, beeld, maakRuimte,
    betaaldTestaccount: email => maakBetaaldRtgTestaccount(tmp, email), get base() { return server.base; },
    /* `extra` zet omgeving erbij, bijvoorbeeld een verzette klok (RTG_KLOK). */
    herstart: async (extra = {}) => { await stopHard(server.child); server = await startServer({ env: { ...env, ...extra } }); },
    /* De opslag op schijf, voor een toets die moet zien of iets echt weg is en niet
       alleen verborgen. Vraagt om een fixture met RTG_STORE 'json', en stopt de
       server netjes: pas dan staat gegarandeerd alles op schijf. */
    opslag: async () => { await stopNet(server.child); return fs.readFileSync(path.join(tmp, 'db.json'), 'utf8'); },
    /* En terugzetten, tussen opslag() en herstart(): voor een stand die alleen na een
       storing bestaat. */
    zetOpslag: tekst => fs.writeFileSync(path.join(tmp, 'db.json'), tekst),
    sluit: async () => { await stopHard(server.child); fs.rmSync(tmp, { recursive: true, force: true }); } };
  } catch (e) {
    await stopHard(server.child);
    fs.rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
};
