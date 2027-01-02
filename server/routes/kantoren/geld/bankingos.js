/* Kantoren, deel "geld/bankingos": wat RTG bij een externe instelling kan. Drie dingen:
   het overzicht zien, een overeenkomst aanbieden, en afrekenen wat de instelling heeft
   vastgesteld. Meten, controleren en goedkeuren staan hier niet: dat kan RTG niet.

   HET OVERZICHT BEVAT BEDRAGEN EN STANDEN, geen kostenposten, bewijsstukken, afstemmingen
   of namen van medewerkers. Die zijn van de instelling en blijven in haar werkruimte. */
'use strict';
const V = require('../../../kern/bankingos/voorwaarden');
const { noteerIn } = require('../../../lib/keten');
const afrekening = require('../../../kern/bankingos/afrekening');
const opslag = require('../../../kern/tenant/opslag');
const klok = require('../../../lib/klok');
const crypto = require('crypto');
const { wie: envelopWie } = require('../../../opzet/envelop');

module.exports = ctx => {
  const { app, officeAuth, boardroomAuth, veilig, afdelingen, kern, db } = ctx;
  const wie = req => 'rtg:' + (envelopWie(req) || 'boardroom'), nu = () => new Date(klok.nu()).toISOString();
  const stuur = (res, r) => res.status(r.status || 200).json(r);
  /* De werkruimte en de factuur in één vastlegging, en alleen bij een organisatie die open is. */
  const commit = (code, werk) => kern.facturatie.metCollecties({ werkruimtes: 'kaart', tenants: 'kaart' }, {}, (w, motor) => {
    const ruimte = Object.hasOwn(w.werkruimtes, code) ? w.werkruimtes[code] : null;
    const tenants = Object.values(w.tenants).filter(t => (t.werkruimtes || []).includes(code));
    if (!ruimte || tenants.length !== 1) return V.fout('Koppel de werkruimte van de instelling eerst aan haar eigen organisatie.', 409);
    return werk(ruimte, motor, w, tenants[0]);
  });

  app.post('/api/office/bankingos', officeAuth, (req, res) => veilig(res, () => {
    res.set('Cache-Control', 'private, no-store');
    const uit = [], facturen = kern.facturatie.voorSupplier(afrekening.VERKOPER, 1e6).verkocht;
    for (const w of Object.values(opslag({ db }).werkruimtesKijk())) for (const o of Object.values(w.bankingos || {})) {
      const stand = afrekening.beeld(o, facturen);
      uit.push({ id: o.id, werkruimte: w.code, instelling: o.voorwaarden.koper.naam, naam: o.voorwaarden.naam, bps: o.voorwaarden.bps,
        van: o.voorwaarden.van, tot: o.einde || o.voorwaarden.tot, getekend: V.getekend(o), geweigerd: o.geweigerd ? o.geweigerd.reden : null,
        projecten: Object.keys(o.projecten).length, geschillen: Object.values(o.projecten).flatMap(p => p.perioden).filter(q => q.geschil).length, stand });
    }
    return { status: 200, ok: true, overeenkomsten: uit, let: 'Niet vastgesteld is geen omzet. Alleen wat de instelling zelf heeft goedgekeurd is af te rekenen.' };
  }));

  app.post('/api/office/bankingos/factuur', officeAuth, (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const b = req.body || {}, code = String(b.werkruimte || ''), id = String(b.id || ''), alle = opslag({ db }).werkruimtesKijk();
    const bak = (Object.hasOwn(alle, code) && alle[code].bankingos) || {};
    const r = Object.hasOwn(bak, id) ? afrekening.stuk(bak[id], kern.facturatie, b.factuurId) : V.fout('Deze overeenkomst is niet gevonden.', 404);
    return r.error ? stuur(res, r) : afrekening.stuurPdf(res, r);
  });

  app.post('/api/office/bankingos/voorstel', boardroomAuth, async (req, res) => {
    const b = req.body || {}, code = String(b.werkruimte || '').trim().toUpperCase(), door = wie(req);
    const l = V.lees(b.voorwaarden); if (l.error) return stuur(res, l);
    const r = await commit(code, ruimte => {
      const bak = ruimte.bankingos || {}, lopend = Object.values(bak);
      if (lopend.length >= 50) return V.fout('Hoogstens 50 overeenkomsten per instelling.', 429);
      /* Hetzelfde voorstel twee keer insturen legt er één neer. */
      const al = lopend.find(o => !o.aanvaard && !o.geweigerd && JSON.stringify(o.voorwaarden) === JSON.stringify(l.voorwaarden));
      if (al) return { ok: true, id: al.id, herhaald: true };
      const o = { id: crypto.randomBytes(6).toString('hex'), werkruimte: code, voorwaarden: l.voorwaarden, versie: 1,
        aanvaard: null, geweigerd: null, einde: null, projecten: {}, journaal: [] };
      o.aangeboden = { door, at: nu(), hash: V.hash(o) };
      noteerIn(o.journaal, { wie: door, wat: 'overeenkomst aangeboden', waarover: o.id, reden: null, at: nu() });
      ruimte.bankingos = { ...bak, [o.id]: o };
      return { ok: true, id: o.id };
    });
    if (r.ok && !r.herhaald) afdelingen.audit(door, 'BankingOS: overeenkomst ' + r.id + ' aangeboden aan werkruimte ' + code + ' (' + l.voorwaarden.bps / 100 + '%)');
    stuur(res, r);
  });

  app.post('/api/office/bankingos/afrekenen', boardroomAuth, async (req, res) => {
    const b = req.body || {}, door = wie(req);
    if (!Number.isSafeInteger(b.gezienCenten)) return stuur(res, V.fout('Bekijk eerst het bedrag en bevestig dat.'));
    const r = await commit(String(b.werkruimte || '').trim().toUpperCase(), (ruimte, motor, w) => {
      const id = String(b.id || ''), o = ruimte.bankingos && Object.hasOwn(ruimte.bankingos, id) ? ruimte.bankingos[id] : null;
      if (!o) return V.fout('Deze overeenkomst is niet gevonden.', 404);
      const uit = afrekening.boek({ o, facturen: w.facturen, motor, gezien: b.gezienCenten, actor: door, at: nu() });
      if (uit.geboekt) { noteerIn(o.journaal, { wie: door, wat: uit.soort + ' ' + uit.nummer, waarover: o.id, reden: null, at: nu() }); o.versie++; }
      return uit;
    });
    if (r.geboekt) afdelingen.audit(door, 'BankingOS: ' + r.soort + ' ' + r.nummer + ' voor overeenkomst ' + b.id);
    stuur(res, r);
  });
};
