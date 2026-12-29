/* Twee SYNTHETISCHE instellingen op een echte server: elk een eigen organisatie, werkruimte
   en drie medewerkers. Geen bestaande bank, geen echte cijfers. */
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { startServer, stopHard } = require('../helper');

module.exports = async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bankingos-'));
  const env = { SMTP_URL: '', RTG_DATA_DIR: tmp, RTG_KLOK: '2027-06-15T10:00:00.000Z' };
  let srv = await startServer({ env });
  const api = async (pad, body, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    const tekst = await r.text(); let b; try { b = JSON.parse(tekst); } catch (e) { b = { tekst }; }
    return { status: r.status, body: b };
  };
  const ok = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
  const sluit = async (stopper = stopHard) => { await stopper(srv.child); fs.rmSync(tmp, { recursive: true, force: true }); };
  try {
    const inloggen = async () => (await ok('/api/techniek/inloggen', { login: 'roellie.i@gmail.com', wachtwoord: 'Imran' })).token;
    let eigenaar = await inloggen();
    async function instelling(org, naam) {
      const w = await ok('/api/bedrijf/werkruimte/maak', { naam, idem: crypto.randomUUID() });
      await ok('/api/techniek/tenant', { org, naam }, eigenaar);
      await ok('/api/techniek/tenant/bind', { org, soort: 'werkruimte', code: w.werkruimte }, eigenaar);
      const beheer = { werkruimte: w.werkruimte, beheerToken: w.beheerToken };
      const lid = async (n, rollen, extra = {}) => {
        const a = await ok('/api/bedrijf/lid/aanmeld', { werkruimte: w.werkruimte, naam: n, ...extra });
        await ok('/api/bedrijf/lid/besluit', { ...beheer, lidId: a.lidId, akkoord: true });
        await ok('/api/bedrijf/lid/rollen', { ...beheer, lidId: a.lidId, rollen });
        return { werkruimte: w.werkruimte, lidToken: a.lidToken };
      };
      const meter = await lid('Mila Meter', ['financieel']), controleur = await lid('Cas Controle', ['financieel']), directie = await lid('Dana Directie', ['directie']);
      const beeld = async (wie = meter) => (await ok('/api/bedrijf/bankingos/beeld', wie)).overeenkomsten;
      const doe = async (soort, wie, b) => {
        const o = (await beeld()).find(x => x.id === b.overeenkomstId);
        return api('/api/bedrijf/bankingos/doe', { ...wie, soort, versie: o ? o.versie : 0, idem: crypto.randomUUID(), ...b });
      };
      const goed = async (...a) => { const r = await doe(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body)); return r.body; };
      return { code: w.werkruimte, beheer, lid, meter, controleur, directie, beeld, doe, goed };
    }
    return { api, ok, get eigenaar() { return eigenaar; }, instelling, sluit, get base() { return srv.base; },
      herstart: async (klok) => { await stopHard(srv.child); srv = await startServer({ env: { ...env, ...(klok ? { RTG_KLOK: klok } : {}) } }); eigenaar = await inloggen(); } };
  } catch (e) { await sluit(); throw e; }
};

module.exports.VOORWAARDEN = { naam: 'Geautomatiseerde afstemming', scope: 'Afstemming van het betalingsverkeer', modules: ['afstemming', 'kostenanalyse'],
  rechtsgebied: 'Nederland', bps: 1500, van: '2027-01', tot: '2028-12', facturatie: 'maand', verificatie: 'Interne controlefunctie van de instelling',
  correctie: 'Cumulatief over de hele looptijd', geschillen: 'Overleg, daarna een onafhankelijke derde', beeindiging: 'Per maand', exit: 'Volledige uitvoer in JSON en CSV',
  koper: { naam: 'Synthetische Handelsbank NV', adres: 'Proefweg 1', plaats: 'Utrecht', land: 'NL', btwNummer: 'NL000000000B00' } };
module.exports.nulmeting = (centen, kostenbron = 'kp 410 / afstemming') => ({ van: '2026-01', tot: '2026-12', volume: 24, volumeEenheid: 'betalingen',
  methodiek: 'Werkelijke kosten per maand volgens het grootboek', posten: [{ id: 'pakket', naam: 'Afstempakket', centen, variabelBps: 0, kostenbron, bron: 'Jaarrekening 2026' }],
  kwaliteit: [{ id: 'fout', naam: 'Foutpercentage', richting: 'max', grens: 2 }] });
