/* Domein "zorgwallet": de zorgtak van de verzekeraar (achter de
   polis-cap; de werkplek en de PDA gebruiken dezelfde endpoints) en de
   RTG Wallet (achter de inlog; elk account heeft er een, een bezoeker
   zonder account niet). */
module.exports = (kern) => {
  const { app, auth, supplierAuth, zorgpolis, wallet, onboarding } = kern;
  const stuur = (res, r) => { const { status, ...rest } = r; r.error ? res.status(status || 400).json({ error: r.error }) : res.status(200).json(rest); };

  // de verzekeraar: werkplek en PDA
  /* De paden staan voluit en niet als '/api/supplier/zorgpolis' + pad. Een opgebouwd pad
     ziet scripts/schakelbaar.js niet, en wat die census niet ziet is vanuit
     de boardroom niet uit te zetten en niet per stad te sluiten
     (scripts/check.js regel 45). De controle eromheen blijft op EEN plek;
     alleen de registratie is uitgeschreven. */
  const doe = (fn) => async (req, res) => {
    if (!zorgpolis.magZaak(req.supplier)) { res.status(403).json({ error: 'Deze zaak is geen verzekeraar.' }); return; }
    stuur(res, await fn(req.supplier.code, req.body || {}));
  };
  app.post('/api/supplier/zorgpolis', supplierAuth, doe((code) => zorgpolis.overzicht(code)));
  app.post('/api/supplier/zorgpolis/inschrijf', supplierAuth, doe((code, b) => zorgpolis.schrijfIn(code, b, b.door)));
  app.post('/api/supplier/zorgpolis/stop', supplierAuth, doe((code, b) => zorgpolis.stopZet(code, b.id)));
  app.post('/api/supplier/zorgpolis/declaratie', supplierAuth, doe((code, b) => zorgpolis.declaratieIn(code, b)));
  app.post('/api/supplier/zorgpolis/declaratie/beslis', supplierAuth, doe((code, b) => zorgpolis.declaratieBeslis(code, b, b.door)));
  app.post('/api/supplier/zorgpolis/pas', supplierAuth, doe((code, b) => zorgpolis.pasCheck(code, b.pas)));

  /* de RTG Wallet: van elk account, ook een gratis account (eigenaarsbesluit
     19 oktober 2026); een bezoeker zonder account heeft er geen */
  const eenAccount = (req, res, next) => {
    if (req.session.tier === 'guest' && !req.session.account)
      return res.status(403).json({ error: 'Maak een gratis account om de RTG Wallet te gebruiken.' });
    next();
  };
  const lid = [auth, eenAccount];
  app.post('/api/wallet', ...lid, (req, res) => stuur(res, wallet.lijst(req.session.key)));
  app.post('/api/wallet/voeg', ...lid, (req, res) => stuur(res, wallet.voegZelf(req.session.key, req.body || {})));
  app.post('/api/wallet/weg', ...lid, (req, res) => stuur(res, wallet.weg(req.session.key, req.body.id)));
  /* Kopen kost sinds kort echt geld (via RTG Pay), en daarmee is dit een
     geld-moment als elk ander: dus async EN achter dezelfde eenmalige
     paspoortpoort die routes/pay.js voor de wallet hanteert. Zonder die poort
     was deze route de enige plek waar een lid zijn RTG Pay-saldo kon uitgeven
     -- en de kaart eronder kon laten bijladen -- zonder hem ooit gezien te
     hebben; een gesloten deur met een raam ernaast. */
  const kyc = (req, res) => {
    let g;
    try { if (typeof onboarding?.payGate === 'function') g = onboarding.payGate(req.session); }
    catch (_) { /* Een onbereikbare controle verleent geen betaalrecht. */ }
    if (!g || typeof g.ok !== 'boolean') {
      res.status(503).json({ error: 'De paspoortcontrole is nu niet beschikbaar. Probeer het later opnieuw.', kyc: true });
      return true;
    }
    if (!g.ok) { res.status(g.status || 403).json({ error: g.error, kyc: true }); return true; }
    return false;
  };
  app.post('/api/wallet/munt/koop', ...lid, async (req, res) => {
    if (kyc(req, res)) return;
    stuur(res, await wallet.muntKoop(req.session.key, req.body || {}));
  });
  app.post('/api/wallet/munt/wissel', ...lid, (req, res) => stuur(res, wallet.muntWissel(req.session.key, req.body || {})));
};
