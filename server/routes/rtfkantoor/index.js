/* Domein "RTF-kantoor": het eigen kantoor van de RTFoundation (een spiegel van
   de RTG-kantoorstructuur), de Clubs & steden-afdeling en het Onderzoekslab.
   Alles achter de office-inlog (RTG- en RTF-personeel delen die deur). De zes
   publieke deuren die op een CODE opengaan -- het clubportaal, de clubberichten
   en de vier stadsraad-routes van de partner -- staan met hun remmen in
   ./codedeuren.js. Afgesplitst toen dit bestand de 10 KB passeerde. */
module.exports = (kern) => {
  const { app, officeAuth, boardroomWie, magBoardroom, rtfkantoor, rtfclubs, lab, stadsraad } = kern;
  // de kijker in het lab: bedrijfsgeheimen zijn besloten, dus wie het lab opent
  // ziet alleen de projecten van zijn eigen team; de boardroom ziet alles.
  const labKijker = req => { const key = boardroomWie(req); return { key, boardroom: magBoardroom(key) }; };
  const stuur = (res, r) => r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r);
  const veilig = (res, werk) => { try { stuur(res, werk()); } catch (e) { console.error('[rtfkantoor]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); } };

  const adviesFout = (res, e) => {
    if (e?.code === 'AI_BEVOEGDHEID_INGETROKKEN')
      return res.status(403).json({ error: 'De bevoegdheid voor dit advies is niet meer geldig.' });
    console.error('[rtfkantoor]', e);
    return res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' });
  };

  // het RTF-kantoor: kamers, taken en het overzicht
  app.post('/api/rtfkantoor/kamers', officeAuth, (req, res) => veilig(res, () => rtfkantoor.kamers()));
  app.post('/api/rtfkantoor/kamer', officeAuth, (req, res) => veilig(res, () => rtfkantoor.kamer(String(req.body.id || ''))));
  app.post('/api/rtfkantoor/kamer/taak', officeAuth, (req, res) => veilig(res, () => rtfkantoor.taakMaak(String(req.body.id || ''), req.body.tekst)));
  app.post('/api/rtfkantoor/kamer/taak-zet', officeAuth, (req, res) => veilig(res, () => rtfkantoor.taakZet(String(req.body.id || ''), String(req.body.taakId || ''), req.body.af)));
  app.post('/api/rtfkantoor/overzicht', officeAuth, (req, res) => veilig(res, () => rtfkantoor.overzicht()));
  // Rahul denkt mee: per kamer en over het hele huis. Adviserend, nooit beslissend.
  app.post('/api/rtfkantoor/kamer/advies', officeAuth, async (req, res) => {
    try { const r = await rtfkantoor.kamerAdvies(String(req.body.id || ''), req.body.vraag); stuur(res, r); }
    catch (e) { adviesFout(res, e); }
  });
  app.post('/api/rtfkantoor/advies', officeAuth, async (req, res) => {
    try { const r = await rtfkantoor.huisAdvies(req.body.vraag); stuur(res, r); }
    catch (e) { adviesFout(res, e); }
  });

  // Clubs & steden: het register, de programma's, het team en de afspraken
  app.post('/api/rtfkantoor/clubs', officeAuth, (req, res) => veilig(res, () => rtfclubs.overzicht()));
  app.post('/api/rtfkantoor/club/maak', officeAuth, (req, res) => veilig(res, () => rtfclubs.clubMaak(req.body || {})));
  app.post('/api/rtfkantoor/club/zet', officeAuth, (req, res) => veilig(res, () => rtfclubs.clubZet(String(req.body.id || ''), req.body || {})));
  app.post('/api/rtfkantoor/club/team', officeAuth, (req, res) => veilig(res, () => rtfclubs.teamZet(String(req.body.id || ''), req.body.namen)));
  app.post('/api/rtfkantoor/club/programma', officeAuth, (req, res) => veilig(res, () => rtfclubs.programmaMaak(String(req.body.id || ''), req.body.naam, req.body.doel)));
  app.post('/api/rtfkantoor/club/programma-zet', officeAuth, (req, res) => veilig(res, () => rtfclubs.programmaZet(String(req.body.id || ''), String(req.body.programmaId || ''), req.body.af)));
  app.post('/api/rtfkantoor/club/afspraak', officeAuth, (req, res) => veilig(res, () => rtfclubs.afspraakMaak(String(req.body.id || ''), req.body.tekst)));
  app.post('/api/rtfkantoor/club/afspraak-zet', officeAuth, (req, res) => veilig(res, () => rtfclubs.afspraakZet(String(req.body.id || ''), String(req.body.afspraakId || ''), req.body.af)));
  app.post('/api/rtfkantoor/club/bericht', officeAuth, (req, res) => veilig(res, () => rtfclubs.berichtRtf(String(req.body.id || ''), req.body.naam, req.body.tekst)));

  // het Onderzoekslab: projecten, de fase-keten, de toets, kennis en de coach.
  // Het overzicht is besloten: iedereen ziet alleen zijn eigen teamprojecten,
  // de boardroom ziet alles. Wie een project start, staat meteen op het team.
  app.post('/api/lab/overzicht', officeAuth, (req, res) => veilig(res, () => lab.overzichtVoor(labKijker(req))));
  app.post('/api/lab/project/maak', officeAuth, (req, res) => veilig(res, () => lab.projectMaak(req.body || {}, boardroomWie(req))));
  app.post('/api/lab/project/team', officeAuth, (req, res) => veilig(res, () => lab.teamZet(String(req.body.id || ''), req.body.team)));
  app.post('/api/lab/project/fase', officeAuth, (req, res) => veilig(res, () => lab.faseZet(String(req.body.id || ''), String(req.body.fase || ''))));
  /* WIE DE VEILIGHEIDS- EN ETHIEKTOETS ZET, komt uit de SESSIE (11 oktober
     2026). Deze toets opent proef en uitrol; hier stond `b.door` uit het lijf,
     zodat de gedeelde code met een getypte naam hem op akkoord kon zetten. Een
     opgegeven naam is geen actor: zonder sessie op naam weigert de deur. */
  app.post('/api/lab/project/veiligheid', officeAuth, (req, res) => {
    const wie = boardroomWie(req);
    if (!wie) return res.status(403).json({ error: 'De veiligheids- en ethiektoets zet een mens op naam: met de gedeelde kantoorcode is niet vast te stellen wie beslist. Log in met uw eigen RTG-account.', watNu: 'inloggen-op-naam' });
    veilig(res, () => lab.veiligheidZet(String(req.body.id || ''), Object.assign({}, req.body || {}, { door: wie })));
  });
  /* Wie de logregel schrijft komt uit de SESSIE en niet uit `req.body.wie`
     (besluit 3, 11 oktober 2026; AUTHORITY.md P0b): met de gedeelde code is dat
     niemand, en dan staat er 'lab' -- geen naam die de aanroeper zelf typte. */
  app.post('/api/lab/project/log', officeAuth, (req, res) => veilig(res, () => lab.logMaak(String(req.body.id || ''), req.body.tekst, boardroomWie(req) || null)));
  app.post('/api/lab/project/bevinding', officeAuth, (req, res) => veilig(res, () => lab.bevindingMaak(String(req.body.id || ''), req.body.titel, req.body.tekst)));
  app.post('/api/lab/kennisbank', officeAuth, (req, res) => veilig(res, () => lab.kennisbank()));

  /* De Stadsraad: per stad EEN invloedrijke partner die in het gezamenlijke
     foundation-kantoor met RTG-personeel beslist over de lab-uitslagen.
     RTG-kant achter de office-inlog; de partner opent op de eigen raadcode
     en ziet alleen de raadstafel (rtf/samen-uitslagen), nooit het besloten
     RTG-bedrijfswerk. */
  app.post('/api/rtfkantoor/stadsraad', officeAuth, (req, res) => veilig(res, () => stadsraad.raad('rtg')));
  app.post('/api/rtfkantoor/stadsraad/partner-maak', officeAuth, (req, res) => veilig(res, () => stadsraad.partnerMaak(req.body || {})));
  app.post('/api/rtfkantoor/stadsraad/partner-stop', officeAuth, (req, res) => veilig(res, () => stadsraad.partnerStop(String(req.body.id || ''))));
  app.post('/api/rtfkantoor/stadsraad/besluit-start', officeAuth, (req, res) => veilig(res, () => stadsraad.besluitStart(req.body.projectId, req.body.voorstel, boardroomWie(req) || 'kantoor', 'rtg')));
  // de stemmer komt uit de sessie; `naam` in het lijf telt niet (anders telt elke getypte naam als een RTG-stem)
  app.post('/api/rtfkantoor/stadsraad/stem', officeAuth, (req, res) => {
    const wie = boardroomWie(req);
    // de gedeelde code stemt niet stil mee als "RTG": een stem is van een mens op naam
    if (!wie) return res.status(403).json({ error: 'Een stem in de stadsraad brengt een mens op naam uit, niet de gedeelde kantoorcode. Log in met uw eigen RTG-account.', watNu: 'inloggen-op-naam' });
    veilig(res, () => stadsraad.stem(String(req.body.besluitId || ''), 'rtg', wie, req.body.voor === true));
  });
  app.post('/api/rtfkantoor/stadsraad/besluit-sluit', officeAuth, (req, res) => veilig(res, () => stadsraad.besluitSluit(String(req.body.besluitId || ''))));

  app.post('/api/lab/ai', officeAuth, async (req, res) => {
    try { const r = await lab.labAI(req.body.q); r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r); }
    catch (e) { console.error('[lab]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  });

  // de publieke code-deuren, met hun eigen twee remmen
  require('./codedeuren')({ app, auth: kern.auth, officeAuth, boardroomWie, db: kern.db, save: kern.save, veilig, rtfclubs, stadsraad });
};
