/* Kantoren, deel "weefsel-vierogen": werk gunnen en een energiemaatregel geven.

   Raakt het werk een veiligheidskritiek object, of is de maatregel zwaar, dan
   bevestigt een tweede mens. Die tweede naam stond tot 30 december 2026 in het
   verzoek zelf (`tweede`): wie hem typte, was in zijn eentje met zijn tweeen. Nu
   loopt het langs de tweede handtekening van het kantoor (../../kern/kantoor/
   tweedehandtekening.js), met twee eigen accounts, en tekent de collega aan
   hetzelfde loket als bij de bank (./bank-tweedehand.js). */
'use strict';

module.exports = (ctx, naam) => {
  const { app, officeAuth, veilig, afdelingen, kern, tweedeHand } = ctx;
  const w = kern.weefsel;

  const gun = (lijf, wie, tweede) => {
    const r = w.weefselOnderhoudGun({ objectIds: lijf.objectIds, notitie: lijf.notitie, wie, tweede });
    if (r.ok) afdelingen.audit(wie, 'Onderhoudsronde gegund: ' + r.gemaakt + ' werkorder(s)' + (tweede ? ' (bevestigd door ' + tweede + ')' : '') +
      (r.overgeslagen.length ? '; ' + r.overgeslagen.length + ' overgeslagen' : ''));
    return r;
  };
  const energie = (lijf, wie, tweede) => {
    const r = w.weefselEnergieOpdracht({ gebied: lijf.gebied, maatregel: lijf.maatregel, redenTekst: lijf.reden, wie, tweede });
    if (r.ok) afdelingen.audit(wie, 'Energiemaatregel "' + r.opdracht.maatregel + '" in ' + r.opdracht.gebiedNaam +
      (tweede ? ' (bevestigd door ' + tweede + ')' : '') + '; vervalt vanzelf');
    return r;
  };
  tweedeHand.registreer('stad.onderhoud', { wat: 'onderhoud gunnen aan veiligheidskritieke objecten',
    voerUit: (lijf, wie) => gun(lijf, wie.aangevraagdDoor, wie.bevestigdDoor) });
  tweedeHand.registreer('stad.energie', { wat: 'een zware energiemaatregel geven',
    voerUit: (lijf, wie) => energie(lijf, wie.aangevraagdDoor, wie.bevestigdDoor) });

  app.post('/api/office/weefsel/onderhoud/gun', officeAuth, (req, res) => veilig(res, () => {
    const lijf = { objectIds: req.body.objectIds, notitie: req.body.notitie };
    if (!w.weefselOnderhoudVierOgen(lijf.objectIds)) return gun(lijf, naam(req));
    return tweedeHand.vraag({ actie: 'stad.onderhoud', lijf, door: req.officeKey, onderwerp: lijf.objectIds.length + ' object(en)' });
  }));
  app.post('/api/office/weefsel/energie/opdracht', officeAuth, (req, res) => veilig(res, () => {
    const lijf = { gebied: req.body.gebied, maatregel: req.body.maatregel, reden: req.body.reden };
    const k = w.weefselEnergieKeur(lijf);
    if (k.error || !k.vierOgen) return k.error ? k : energie(lijf, naam(req));
    return tweedeHand.vraag({ actie: 'stad.energie', lijf, door: req.officeKey, onderwerp: lijf.maatregel + ' in ' + k.g.naam });
  }));
};
