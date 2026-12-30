/* Zakelijke aankopen (kern/aankoop): een medewerker koopt ergens op rekening van zijn
   bedrijf. Drie deuren op dezelfde laag, dus naast de domeinen:

   - het LID ziet voor welke bedrijven hij mag kopen, en zijn eigen aanvragen. De aankoop zelf
     loopt langs de gewone boeking (een kamer, een bestelling) met `zakelijk` erbij. Zonder
     eigen account is er geen personeelsplek, dus is de lijst dan leeg;
   - het BEDRIJF dat betaalt beslist, ziet wat er besteld is en welke factuur erbij hoort;
   - de VERKOPER crediteert, boekt af en antwoordt op een vraag over zijn factuur.

   Een zaak leest hier alleen wat haar kenmerk draagt. De zaak komt altijd uit het token. */
'use strict';
module.exports = (kern) => {
  const { app, auth, supplierAuth, managerOnly, logActivity, sseToSupplier, gegevensStop } = kern;
  const laag = () => kern.aankoop;
  const stuur = (res, r) => (r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r));
  const manager = doe => async (req, res) => { if (managerOnly(req, res)) await doe(req, res, req.body || {}); };

  app.post('/api/aankoop/werkgevers', auth, (req, res) => {
    res.json({ ok: true, werkgevers: laag().werkgevers(req.session.key, String((req.body || {}).zaak || '').toUpperCase()) });
  });
  /* De verkoper kiest of een bedrijf op rekening mag; de medewerker vraagt het. */
  app.post('/api/aankoop/toestemming', auth, (req, res) => {
    if (gegevensStop(req, res, 'bestelling')) return;
    const r = laag().rekeningVraag(req.session.key, req.body || {});
    if (r.ok && !r.herhaald) sseToSupplier(String(req.body.zaak).toUpperCase(), 'sync', { scope: 'aankoop' });
    stuur(res, r);
  });
  app.post('/api/aankoop/mijn', auth, (req, res) => { res.json(laag().mijn(req.session.key)); });

  app.post('/api/supplier/aankoop/overzicht', supplierAuth, manager((req, res, b) => {
    const beleid = laag().beleid(req.supplier.code);
    res.json({ ...laag().voorZaak(req.supplier.code, req.actor, b.maand), naam: req.supplier.name,
      beleid: { akkoordVanaf: laag().grens(req.supplier.code), budgetPerMaand: beleid ? beleid.budgetPerMaand : 0,
        kostenplaatsen: beleid ? beleid.kostenplaatsen : [], kostenplaatsVerplicht: !!beleid && beleid.kostenplaatsVerplicht } });
  }));
  /* Hetzelfde beleid als bij inkoop en ritten; een zaak zonder vervoer heeft het reisscherm niet. */
  app.post('/api/supplier/aankoop/beleid', supplierAuth, manager((req, res, b) => {
    const r = laag().beleidZet(req.supplier.code, { inkoopVanaf: b.akkoordVanaf, kostenplaatsen: b.kostenplaatsen, kostenplaatsVerplicht: b.kostenplaatsVerplicht }, req.actor.name);
    if (r.ok) logActivity(req.supplier.code, req.actor, 'wijzigde de regels voor zakelijke aankopen');
    stuur(res, r.ok ? { ok: true } : r);
  }));
  const zaakHandeling = (doe, log) => manager(async (req, res, b) => {
    const r = await doe(req.supplier.code, req.actor, b);
    if (r.ok && !r.herhaald) { logActivity(req.supplier.code, req.actor, log(b)); sseToSupplier(req.supplier.code, 'sync', { scope: 'aankoop' }); }
    stuur(res, r);
  });
  app.post('/api/supplier/aankoop/besluit', supplierAuth, zaakHandeling((z, a, b) => laag().besluit(z, a, b), b => (b.akkoord === true ? 'keurde een zakelijke aankoop goed' : 'wees een zakelijke aankoop af')));
  app.post('/api/supplier/aankoop/intrekken', supplierAuth, zaakHandeling((z, a, b) => laag().trekIn(z, a, b), () => 'trok een zakelijke aankoop in'));
  app.post('/api/supplier/aankoop/bezwaar', supplierAuth, zaakHandeling((z, a, b) => laag().bezwaar(z, b), () => 'meldde dat een factuur niet klopt'));
  app.post('/api/supplier/aankoop/voldaan', supplierAuth, zaakHandeling((z, a, b) => laag().voldaan(z, b), () => 'meldde een factuur als voldaan'));

  // de verkoper
  app.post('/api/supplier/aankoop/verkocht', supplierAuth, manager((req, res) => res.json({ ...laag().verkocht(req.supplier.code), bedrijven: laag().rekeningBedrijven(req.supplier.code) })));
  app.post('/api/supplier/aankoop/rekening', supplierAuth, zaakHandeling((z, a, b) => laag().rekeningBesluit(z, a, b), b => (b.ja === true ? 'staat kopen op rekening toe voor een bedrijf' : 'staat kopen op rekening niet toe voor een bedrijf')));
  app.post('/api/supplier/aankoop/credit', supplierAuth, zaakHandeling((z, a, b) => laag().crediteer(z, a, b), () => 'crediteerde een factuur aan een bedrijf'));
  app.post('/api/supplier/aankoop/antwoord', supplierAuth, zaakHandeling((z, a, b) => laag().antwoord(z, b), () => 'beantwoordde een vraag over een factuur'));
  app.post('/api/supplier/aankoop/afboeken', supplierAuth, zaakHandeling((z, a, b) => laag().boekAf(z, a, b), b => (b.wat === 'terugbetaling' ? 'boekte een terugbetaling aan een bedrijf' : 'boekte een factuur van een bedrijf af')));
};
