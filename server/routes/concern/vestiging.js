/* Concern (deelmodule): VESTIGINGEN EN OPERATING UNITS -- een vestiging
   aanmaken, er een zaak aan hangen of loskoppelen, en sluiten.

   Afgesplitst van ../concern.js toen de samenvoeging van twee takken dat bestand
   over de 10 kB van het modulebeleid duwde. Dezelfde naad als ./mensen.js: de
   eigendomscontrole (mijn, mijnVestiging) blijft in het hoofdbestand en komt hier
   binnen als hulp, zodat er geen tweede kopie van ontstaat. */
module.exports = (kern, hulp) => {
  const { app, auth, accounts, concern } = kern;
  const { mijn, mijnVestiging, stuur, nietGevonden, beheertZaak } = hulp;

  app.post('/api/concern/vestigingen', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    const codes = accounts.staffPositions(req.session.account.id)
      .filter(s => s.role === 'manager').map(s => s.supplier_code);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ ok: true, vestigingen: concern.vestigingAlleVanEntiteit(e.id).map(concern.vestigingBeeld),
      koppelbareZaken: concern.vestigingKoppelkeuzes(codes) });
  });

  app.post('/api/concern/vestiging/nieuw', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    stuur(res, concern.vestigingNieuw(e, req.body || {}));
  });

  /* De zaak aanwijzen. Het bewijs is hetzelfde als bij de onderneming: een lid
     dat als actieve beheerder in het personeelsregister van die zaak staat. */
  app.post('/api/concern/vestiging/zaakvoorstel', auth, (req, res) => {
    const v = mijnVestiging(req);
    if (!v) return stuur(res, nietGevonden);
    res.setHeader('Cache-Control', 'private, no-store');
    stuur(res, concern.vestigingZaakVoorstel(v, req.body, code => beheertZaak(req, code)));
  });

  app.post('/api/concern/vestiging/zaak', auth, (req, res) => {
    const v = mijnVestiging(req);
    if (!v) return stuur(res, nietGevonden);
    if (!actueel(req, res, v)) return;
    if (!voorstelActueel(req, res, v, 'koppelen')) return;
    stuur(res, concern.vestigingUnit(v, (req.body || {}).code, (code) => beheertZaak(req, code)));
  });

  app.post('/api/concern/vestiging/zaaklos', auth, (req, res) => {
    const v = mijnVestiging(req);
    if (!v) return stuur(res, nietGevonden);
    if (!actueel(req, res, v)) return;
    if (!voorstelActueel(req, res, v, 'losmaken')) return;
    stuur(res, concern.vestigingUnitLos(v, (req.body || {}).code));
  });

  app.post('/api/concern/vestiging/sluit', auth, (req, res) => {
    const v = mijnVestiging(req);
    if (!v) return stuur(res, nietGevonden);
    stuur(res, concern.vestigingSluit(v, (req.body || {}).per));
  });

  function actueel(req, res, v) {
    const versie = req.body && req.body.profielVersie;
    if (versie != null && versie !== concern.vestigingBeeld(v).bedrijfsprofiel.versie) {
      stuur(res, { status: 409, error: 'De vestiging is gewijzigd. Vernieuw en beoordeel de koppeling opnieuw.' });
      return false;
    }
    return true;
  }

  function voorstelActueel(req, res, v, actie) {
    if (req.body.voorstelVersie == null) return true; // bestaande API-clients
    const p = concern.vestigingZaakVoorstel(v, { ...req.body, actie }, code => beheertZaak(req, code));
    if (p.error) { stuur(res, p); return false; }
    if (p.voorstel.versie !== req.body.voorstelVersie) {
      stuur(res, { status: 409, error: 'De zaak of haar activiteiten zijn gewijzigd. Beoordeel een nieuw voorstel.' });
      return false;
    }
    return true;
  }
};
