/* RTG Werk OS: BankingOS aan de kant van de INSTELLING.

   Een bank is hier een organisatie met een eigen werkruimte, zoals elke andere klant van het
   Werk OS. Zij hoeft geen lid of partner te zijn. Alles staat IN haar werkruimte, dus de
   scheiding tussen instellingen, de uitvoer bij vertrek en de vernietiging gelden vanzelf.

   Het gedeelde beheer-token doet niet mee: een besluit over geld staat op naam. */
'use strict';
const keten = require('../kern/bankingos/besluiten');
const { beeld, stuk, stuurPdf, VERKOPER } = require('../kern/bankingos/afrekening');
const uitvoer = require('../kern/bankingos/uitvoer');
const V = require('../kern/bankingos/voorwaarden');
const { datumIn } = require('../kern/tijdzone');
const klok = require('../lib/klok');
const BESLIST = ['aanvaard', 'weiger', 'beeindig', 'nulmeting-besluit', 'besluit', 'geschil-besluit'];

module.exports = sctx => {
  const { app, kern, rid, werkPoort, praktijk, log } = sctx, nu = () => new Date(klok.nu()).toISOString();
  const kernlaag = keten({ rid, nu, maandNu: () => datumIn(nu()).slice(0, 7) });
  const stuur = (res, r) => res.status(r.status || 200).json(r);
  const facturen = () => kern.facturatie.voorSupplier(VERKOPER, 1e6).verkocht;

  function poort(req, res, recht) {
    res.set('Cache-Control', 'private, no-store');
    const g = werkPoort(req, res); if (!g) return null;
    /* Lezen vraagt hetzelfde recht als meten: hier staan kostenposten en bewijsstukken. */
    const mag = g.rechten.includes(recht || 'geld') && !(recht && g.alleenLezen);
    if (g.directie || g.l.extern || !mag) {
      stuur(res, { ...V.fout('Dit vraagt een persoonlijk account met het recht "' + (recht || 'geld') + '".', 403), recht: recht || 'geld' }); return null;
    }
    return g;
  }
  const een = (g, b) => {
    const o = kernlaag.vind(g.w, String(b.overeenkomstId || ''));
    return o || V.fout('Deze overeenkomst is niet gevonden.', 404);
  };

  app.post('/api/bedrijf/bankingos/beeld', (req, res) => {
    const g = poort(req, res); if (!g) return;
    const namen = Object.fromEntries(Object.values(g.w.leden || {}).map(l => ['lid:' + l.id, l.naam]));
    stuur(res, { ok: true, rechten: g.rechten, ik: 'lid:' + g.l.id, namen,
      overeenkomsten: Object.values(g.w.bankingos || {}).map(o => ({ ...o, journaal: o.journaal.slice(0, 50),
        hash: V.hash(o), getekend: V.getekend(o), stand: beeld(o, facturen()) })) });
  });
  /* Eén deur voor alle handelingen. Wie iets mag, staat per soort vast; de kern bewaakt
     daarna de volgorde en dat het drie verschillende mensen zijn. */
  app.post('/api/bedrijf/bankingos/doe', async (req, res) => {
    let r;
    await kern.bijeen(() => {
      const b = (Object.hasOwn(req, 'body') && req.body) || {};
      const soort = Object.hasOwn(kernlaag.doe, String(b.soort)) ? String(b.soort) : null;
      const g = poort(req, res, BESLIST.includes(soort) ? 'geld.goedkeuren' : 'geld'); if (!g) return;
      if (!soort) { r = V.fout('Deze handeling bestaat niet.'); return; }
      r = praktijk.wijzig(g, 'bankingos-' + soort, b, () => {
        const uit = kernlaag.doe[soort](g.w, 'lid:' + g.l.id, b);
        if (uit.error) return uit;
        log(g.w, g.l, 'bankingos:' + soort, b.overeenkomstId);
        return { ...uit, versie: g.w.bankingos[b.overeenkomstId].versie };
      });
    }, { duurzaam: true });
    if (r) stuur(res, r);
  });
  app.post('/api/bedrijf/bankingos/factuur', (req, res) => {
    const g = poort(req, res); if (!g) return;
    const b = req.body || {}, o = een(g, b); if (o.error) return stuur(res, o);
    const r = stuk(o, kern.facturatie, b.factuurId);
    return r.error ? stuur(res, r) : stuurPdf(res, r);
  });
  app.post('/api/bedrijf/bankingos/uitvoer', (req, res) => {
    const g = poort(req, res); if (!g) return;
    const b = req.body || {}, o = een(g, b); if (o.error) return stuur(res, o);
    if (b.vorm !== 'csv') return stuur(res, { ok: true, uitvoer: uitvoer.json(o, beeld(o, facturen())) });
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="bankingos-' + o.id + '.csv"');
    res.send('\ufeff' + uitvoer.rekenblad(o));
  });
};
