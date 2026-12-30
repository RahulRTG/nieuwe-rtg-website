/* Member-submodule: de extra premium ROS-apps van de Lifestyle Pass -- Reisboek,
   Cellier, Table en Maison. Gated op de Lifestyle Pass (Business erft mee). Alleen
   routes; de logica woont in kern/rechterhand/. Gemount vanuit routes/member.js. */
module.exports = (kern) => {
  const { app, auth, rechterhandDossier: dossier } = kern;

  function eis(req, res) {
    if (['lifestyle', 'business'].includes(req.session.tier)) return true;
    res.status(403).json({ error: 'Deze app is onderdeel van de Lifestyle Pass.' });
    return false;
  }
  const stuur = (res, r) => r && r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r);
  /* De paden staan voluit en niet als '/api/member/rechterhand/' + pad. Een opgebouwd pad
     ziet scripts/schakelbaar.js niet, en wat die census niet ziet is vanuit de
     boardroom niet uit te zetten en niet per stad te sluiten (scripts/check.js
     regel 45). De pas-eis en het vangnet blijven op EEN plek; alleen de
     registratie is uitgeschreven. */
  const doe = (werk) => async (req, res) => {
    if (!eis(req, res)) return;
    try { stuur(res, await werk(req.session.key, req.body || {})); }
    catch (e) { res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  };

  // Reisboek
  app.post('/api/member/rechterhand/reisboek', auth, doe((k) => dossier.reizen(k)));
  app.post('/api/member/rechterhand/reis/zet', auth, doe((k, b) => b.concept ? dossier.reisConceptBewaar(k, b) : dossier.reisboekSchrijf('reisZet', k, b)));
  app.post('/api/member/rechterhand/reis/weg', auth, doe((k, b) => dossier.reisboekSchrijf('reisWeg', k, b)));
  app.post('/api/member/rechterhand/reis/item', auth, doe((k, b) => dossier.reisboekSchrijf('reisItem', k, b)));
  app.post('/api/member/rechterhand/reis/item/weg', auth, doe((k, b) => dossier.reisboekSchrijf('reisItemWeg', k, b)));
  // Cellier
  app.post('/api/member/rechterhand/cellier', auth, doe((k) => dossier.cellier(k)));
  app.post('/api/member/rechterhand/cellier/zet', auth, doe((k, b) => dossier.celZet(k, b)));
  app.post('/api/member/rechterhand/cellier/weg', auth, doe((k, b) => dossier.celWeg(k, String(b.id || ''))));
  app.post('/api/member/rechterhand/cellier/schenk', auth, doe((k, b) => dossier.celSchenk(k, String(b.id || ''))));
  // Table
  app.post('/api/member/rechterhand/table', auth, doe((k) => dossier.tables(k)));
  app.post('/api/member/rechterhand/table/zet', auth, doe((k, b) => dossier.tableZet(k, b)));
  app.post('/api/member/rechterhand/table/weg', auth, doe((k, b) => dossier.tableWeg(k, String(b.id || ''))));
  app.post('/api/member/rechterhand/table/gast', auth, doe((k, b) => dossier.tableGast(k, b)));
  app.post('/api/member/rechterhand/table/gast/zet', auth, doe((k, b) => dossier.tableGastZet(k, b)));
  app.post('/api/member/rechterhand/table/gast/weg', auth, doe((k, b) => dossier.tableGastWeg(k, b)));
  app.post('/api/member/rechterhand/table/menu', auth, doe((k, b) => dossier.tableMenu(k, b)));
  app.post('/api/member/rechterhand/table/menu/weg', auth, doe((k, b) => dossier.tableMenuWeg(k, b)));
  // Maison
  app.post('/api/member/rechterhand/maison', auth, doe((k) => dossier.maison(k)));
  app.post('/api/member/rechterhand/maison/staf', auth, doe((k, b) => dossier.maisonStaf(k, b)));
  app.post('/api/member/rechterhand/maison/staf/weg', auth, doe((k, b) => dossier.maisonStafWeg(k, String(b.id || ''))));
  app.post('/api/member/rechterhand/maison/taak', auth, doe((k, b) => dossier.maisonTaak(k, b)));
  app.post('/api/member/rechterhand/maison/taak/klaar', auth, doe((k, b) => dossier.maisonTaakKlaar(k, b)));
  app.post('/api/member/rechterhand/maison/taak/weg', auth, doe((k, b) => dossier.maisonTaakWeg(k, String(b.id || ''))));
  app.post('/api/member/rechterhand/maison/log', auth, doe((k, b) => dossier.maisonLog(k, b)));
  app.post('/api/member/rechterhand/maison/log/weg', auth, doe((k, b) => dossier.maisonLogWeg(k, String(b.id || ''))));
  // Garde-robe
  app.post('/api/member/rechterhand/garderobe', auth, doe((k) => dossier.garderobe(k)));
  app.post('/api/member/rechterhand/garderobe/stuk', auth, doe((k, b) => dossier.gwStuk(k, b)));
  app.post('/api/member/rechterhand/garderobe/stuk/weg', auth, doe((k, b) => dossier.gwStukWeg(k, String(b.id || ''))));
  app.post('/api/member/rechterhand/garderobe/vakman', auth, doe((k, b) => dossier.gwVakman(k, b)));
  app.post('/api/member/rechterhand/garderobe/vakman/weg', auth, doe((k, b) => dossier.gwVakmanWeg(k, String(b.id || ''))));
  // Mecenaat
  app.post('/api/member/rechterhand/mecenaat', auth, doe((k) => dossier.mecenaat(k)));
  app.post('/api/member/rechterhand/mecenaat/gift', auth, doe((k, b) => dossier.mecGift(k, b)));
  app.post('/api/member/rechterhand/mecenaat/gift/weg', auth, doe((k, b) => dossier.mecGiftWeg(k, String(b.id || ''))));
  app.post('/api/member/rechterhand/mecenaat/betaald', auth, doe((k, b) => dossier.mecBetaald(k, String(b.id || ''), b.betaald === true)));
  // Nalatenschap
  app.post('/api/member/rechterhand/nalatenschap', auth, doe((k) => dossier.nalatenschap(k)));
  app.post('/api/member/rechterhand/nalatenschap/doc', auth, doe((k, b) => dossier.nlDoc(k, b)));
  app.post('/api/member/rechterhand/nalatenschap/doc/weg', auth, doe((k, b) => dossier.nlDocWeg(k, String(b.id || ''))));
  app.post('/api/member/rechterhand/nalatenschap/contact', auth, doe((k, b) => dossier.nlContact(k, b)));
  app.post('/api/member/rechterhand/nalatenschap/contact/weg', auth, doe((k, b) => dossier.nlContactWeg(k, String(b.id || ''))));
  app.post('/api/member/rechterhand/nalatenschap/wens', auth, doe((k, b) => dossier.nlWens(k, b)));
  app.post('/api/member/rechterhand/nalatenschap/wens/weg', auth, doe((k, b) => dossier.nlWensWeg(k, String(b.id || ''))));
  // Logboek
  app.post('/api/member/rechterhand/logboek', auth, doe((k) => dossier.logboek(k)));
  app.post('/api/member/rechterhand/logboek/object', auth, doe((k, b) => dossier.lbObject(k, b)));
  app.post('/api/member/rechterhand/logboek/object/weg', auth, doe((k, b) => dossier.lbObjectWeg(k, String(b.id || ''))));
  app.post('/api/member/rechterhand/logboek/regel', auth, doe((k, b) => dossier.lbRegel(k, b)));
  app.post('/api/member/rechterhand/logboek/regel/weg', auth, doe((k, b) => dossier.lbRegelWeg(k, String(b.id || ''))));
  // Cercle
  app.post('/api/member/rechterhand/cercle', auth, doe((k) => dossier.cercle(k)));
  app.post('/api/member/rechterhand/cercle/club', auth, doe((k, b) => dossier.crClub(k, b)));
  app.post('/api/member/rechterhand/cercle/club/weg', auth, doe((k, b) => dossier.crClubWeg(k, String(b.id || ''))));
  /* Gastpassen met een boekhouding en de reciprociteitsvraag "waar kan ik in
     deze stad terecht" -- elders werk voor een conciergedienst. */
  app.post('/api/member/rechterhand/cercle/gast', auth, doe((k, b) => dossier.crGast(k, b)));
  app.post('/api/member/rechterhand/cercle/gast/terug', auth, doe((k, b) => dossier.crGastTerug(k, b)));
  app.post('/api/member/rechterhand/cercle/waarheen', auth, doe((k, b) => dossier.crWaarheen(k, b)));
  // Hangar
  app.post('/api/member/rechterhand/hangar', auth, doe((k) => dossier.hangar(k)));
  app.post('/api/member/rechterhand/hangar/toestel', auth, doe((k, b) => dossier.hgToestel(k, b)));
  app.post('/api/member/rechterhand/hangar/toestel/weg', auth, doe((k, b) => dossier.hgToestelWeg(k, String(b.id || ''))));
  app.post('/api/member/rechterhand/hangar/vlucht', auth, doe((k, b) => dossier.hgVlucht(k, b)));
  app.post('/api/member/rechterhand/hangar/vlucht/weg', auth, doe((k, b) => dossier.hgVluchtWeg(k, String(b.id || ''))));
  // Entourage
  app.post('/api/member/rechterhand/entourage', auth, doe((k) => dossier.entourage(k)));
  app.post('/api/member/rechterhand/entourage/persoon', auth, doe((k, b) => dossier.enPersoon(k, b)));
  app.post('/api/member/rechterhand/entourage/persoon/weg', auth, doe((k, b) => dossier.enPersoonWeg(k, String(b.id || ''))));
  /* Documenten met een vervaldatum (elders de betaalde functie van een reisapp)
     en het gezelschap samenstellen met een gereedheidscheck. */
  app.post('/api/member/rechterhand/entourage/doc', auth, doe((k, b) => dossier.enDoc(k, b)));
  app.post('/api/member/rechterhand/entourage/doc/weg', auth, doe((k, b) => dossier.enDocWeg(k, b)));
  app.post('/api/member/rechterhand/entourage/gezelschap', auth, doe((k, b) => dossier.enGezelschap(k, b)));
  // Attenties
  app.post('/api/member/rechterhand/attenties', auth, doe((k) => dossier.attenties(k)));
  app.post('/api/member/rechterhand/attenties/relatie', auth, doe((k, b) => dossier.atRelatie(k, b)));
  app.post('/api/member/rechterhand/attenties/relatie/weg', auth, doe((k, b) => dossier.atRelatieWeg(k, String(b.id || ''))));
  app.post('/api/member/rechterhand/attenties/gift', auth, doe((k, b) => dossier.atGift(k, b)));
  app.post('/api/member/rechterhand/attenties/gift/weg', auth, doe((k, b) => dossier.atGiftWeg(k, String(b.id || ''))));

  // Rahul als adviseur binnen elke app (u-vorm); async, dus een eigen handler
  app.post('/api/member/rechterhand/ai', auth, async (req, res) => {
    if (!eis(req, res)) return;
    try { stuur(res, await dossier.rechterhandAI(req.session.key, String((req.body || {}).app || ''), (req.body || {}).vraag)); }
    catch (e) { res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  });
};
