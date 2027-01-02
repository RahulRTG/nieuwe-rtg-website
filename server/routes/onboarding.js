/* Routes voor de verplichte onboarding + het contract. Drie soorten gebruikers:
   - elk lid/gast: de eigen status opvragen, gegevens opslaan en tekenen (scope 'rtg');
   - de eigenaar: de platform-eisen en het platformcontract lezen en aanpassen
     (met de hand of met AI);
   - elke leverancier/school: hetzelfde voor de EIGEN scope (hun eigen mensen). */
const { metBroncontrole } = require('../ai-context');
module.exports = (kern) => {
  const { app, express, auth, accounts, eigenaar, onboarding, supplierAuth, managerOnly, tooManyTries } = kern;

  function eigenaarAlleen(req, res) {
    if (!eigenaar.isEigenaar(accounts, req.session && req.session.account)) {
      res.status(403).json({ error: 'Alleen de eigenaar beheert de platform-onboarding.' });
      return false;
    }
    return true;
  }

  /* ---------- elk lid / elke gast (scope 'rtg') ---------- */
  app.post('/api/onboarding/status', auth, (req, res) => {
    res.json(onboarding.status('rtg', req.session));
  });
  app.post('/api/onboarding/opslaan', express.json({ limit: '256kb' }), auth, (req, res) => {
    res.json(onboarding.slaOp('rtg', req.session, req.body.velden || {}));
  });
  /* HET INRICHTEN: in één keer invullen wat de gegevenspoort anders per keer
     komt vragen (kern/onboarding/inrichten.js). Vrijwillig -- wie het overslaat
     merkt er niets van en krijgt de vraag later alsnog, op het moment zelf. */
  app.post('/api/onboarding/inrichten', auth, (req, res) => {
    res.json(onboarding.inrichtStatus(req.session));
  });
  app.post('/api/onboarding/inricht', express.json({ limit: '32kb' }), auth, (req, res) => {
    const r = onboarding.inrichtOp(req.session, (req.body || {}).velden || {});
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    res.json(r);
  });
  /* MEEBOUWEN: het eerste Salon-bericht en het eigen bedrijf, elk met een
     toestemming die ergens op slaat (kern/onboarding/meebouwen.js). Vrijwillig,
     net als het inrichten -- overslaan kost niets. */
  app.post('/api/onboarding/meebouwen', auth, (req, res) => {
    res.json(onboarding.meebouwStatus(req.session));
  });
  app.post('/api/onboarding/salonpost', express.json({ limit: '10mb' }), auth, async (req, res) => {
    try {
      const r = await onboarding.meebouwSalon(req.session, req.body || {});
      if (r.error) return res.status(r.status || 400).json({ error: r.error });
      res.json(r);
    } catch (e) { console.error('[onboarding]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  });
  app.post('/api/onboarding/bedrijf', express.json({ limit: '32kb' }), auth, (req, res) => {
    const r = onboarding.meebouwBedrijf(req.session, req.body || {});
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    res.json(r);
  });
  // De vervaldatum uit de MRZ-scan bewaren, zodat Rahul een half jaar vooraf seint.
  app.post('/api/onboarding/paspoort', express.json({ limit: '16kb' }), auth, (req, res) => {
    res.json(onboarding.bewaarPaspoort(req.session, req.body || {}));
  });
  app.post('/api/onboarding/teken', auth, async (req, res) => {
    if (!Number.isSafeInteger(req.body.contractVersion) || req.body.contractVersion<1)
      return res.status(409).json({error:'Open de actuele overeenkomst voordat u tekent.'});
    const r = await onboarding.tekenVast('rtg', req.session, req.body.naam, req.body.akkoord === true,req.body.contractVersion);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });

  /* ---------- de eigenaar: de platform-eisen + contract beheren ---------- */
  app.post('/api/onboarding/config', auth, (req, res) => {
    if (!eigenaarAlleen(req, res)) return;
    res.json({ config: onboarding.config('rtg'), ondertekenaars: onboarding.ondertekenaars('rtg').slice(0, 50) });
  });
  app.post('/api/onboarding/config/zet', express.json({ limit: '256kb' }), auth, (req, res) => {
    if (!eigenaarAlleen(req, res)) return;
    res.json({ ok: true, config: onboarding.zetConfig('rtg', req.body.voorstel || {}) });
  });
  app.post('/api/onboarding/config/ai', express.json({ limit: '64kb' }), auth, async (req, res) => {
    if (!eigenaarAlleen(req, res)) return;
    if (tooManyTries && tooManyTries(res, 'onbAi:' + req.ip)) return;
    const opdracht = String(req.body.opdracht || '').slice(0, 1000);
    if (opdracht.length < 3) return res.status(400).json({ error: 'Beschrijf wat u wilt aanpassen.' });
    const user = req.session.account;
    try { res.json(await metBroncontrole(() => req.session.account === user && eigenaar.isEigenaar(accounts, user),
      () => onboarding.aiPasAan('rtg', opdracht))); }
    catch (e) { res.status(e.code === 'ONBOARDING_BRON_GEWIJZIGD' ? 409 : e.code === 'AI_BEVOEGDHEID_INGETROKKEN' ? 403 : 500)
      .json({ error: e.code === 'ONBOARDING_BRON_GEWIJZIGD' ? 'De configuratie is gewijzigd. Probeer opnieuw.' : 'Aanpassen mislukte.' }); }
  });

  /* ---------- elke leverancier/school: de eigen scope ---------- */
  app.post('/api/supplier/onboarding/config', supplierAuth, (req, res) => {
    res.json({ config: onboarding.config(req.supplier.code), ondertekenaars: onboarding.ondertekenaars(req.supplier.code).slice(0, 50) });
  });
  app.post('/api/supplier/onboarding/zet', express.json({ limit: '256kb' }), supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    res.json({ ok: true, config: onboarding.zetConfig(req.supplier.code, req.body.voorstel || {}) });
  });
  app.post('/api/supplier/onboarding/ai', express.json({ limit: '64kb' }), supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    if (tooManyTries && tooManyTries(res, 'supOnbAi:' + req.ip)) return;
    const opdracht = String(req.body.opdracht || '').slice(0, 1000);
    if (opdracht.length < 3) return res.status(400).json({ error: 'Beschrijf wat u wilt aanpassen.' });
    const code = req.supplier.code, controle = req.zaakAuthority;
    try { res.json(await metBroncontrole(() => req.supplier.code === code && req.zaakAuthority === controle &&
      typeof controle === 'function' && controle({ manager: true }) === true,
      () => onboarding.aiPasAan(code, opdracht))); }
    catch (e) { res.status(e.code === 'ONBOARDING_BRON_GEWIJZIGD' ? 409 : e.code === 'AI_BEVOEGDHEID_INGETROKKEN' ? 403 : 500)
      .json({ error: e.code === 'ONBOARDING_BRON_GEWIJZIGD' ? 'De configuratie is gewijzigd. Probeer opnieuw.' : 'Aanpassen mislukte.' }); }
  });
};
