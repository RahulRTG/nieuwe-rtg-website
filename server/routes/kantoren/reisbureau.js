/* Kantoren, deel "reisbureau": de balie achter het RTG-reisbureau.

   Twee helften, en ze horen bij elkaar omdat ze allebei op dezelfde
   auditregel steunen (wie besliste of klaarzette komt uit de SESSIE):

   - het BESLUIT over een reisaanvraag van een lid (bevestigen/afwijzen);
   - het KLAARZETTEN van een reis voor iemand die nog geen lid is, met een
     link als uitkomst -- en zonder dat er iets over die persoon wordt
     bewaard (zie de kop van kern/reisuitnodiging.js).

   Afgesplitst uit kantoren/index.js op de 10 kB-grens. */
module.exports = ({ app, officeAuth, veilig, stuur, afdelingen, kern }) => {

  // de openstaande reisaanvragen (codenamen, nooit echte namen)
  app.post('/api/office/reisbureau', officeAuth, (req, res) => veilig(res, () => kern.reisbureau.aanvragen()));
  /* Het besluit van de reisadviseur: hier wordt "aangevraagd" pas iets anders.
     WIE beslist komt uit de sessie en niet uit de body -- precies de reden die
     hierboven bij de identiteitskluis staat: een spoor dat de aanvrager zelf
     invult is geen spoor. Anoniem binnengekomen op de gedeelde kantoorcode? Dan
     staat dat er ook zo bij, in plaats van een verzonnen adviseursnaam.
     Het besluit gaat ook het kantoor-auditlog in: een reis bevestigen is een
     toezegging aan een lid, en die hoort navraagbaar te zijn. */
  app.post('/api/office/reisbureau/besluit', officeAuth, async (req, res) => {
    const wie = kern.boardroomWie(req) || 'backoffice (gedeelde code)';
    const stand = String(req.body.besluit || '');
    try {
      const r = await kern.reisbureau.besluit(req.body.ref, stand, wie, req.body.bericht);
      if (r.ok) afdelingen.audit(wie, 'Reisbureau: aanvraag ' + r.aanvraag.ref + ' ' + r.aanvraag.status + ' (' + r.aanvraag.titel + ')');
      stuur(res, r);
    } catch (e) { console.error('[kantoren]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  });
  /* DE TERUGBOEKING van een BETAALDE reis (kern/reisbureau-terugboeking.js).

     Een besluit van een mens OP NAAM (kluisAuth), en daarom een kantoorroute: een lid
     draait zijn eigen betaling niet terug, en de gedeelde code laat geen recht op geld achter. Er wordt GEEN geld verplaatst -- er ontstaat een
     teruggaveRECHT dat een mens uitvoert langs kern/pay (GELD.md), precies zoals
     bij kern/horeca/correctie.js.

     Wat er wel gebeurt is dat de WAARHEID achteruit blijft kloppen: elke
     herkomstrij krijgt een spiegel met hetzelfde bedrag negatief en DEZELFDE
     economische eigenaar, zodat doorbelasting en bijdragebasis meebewegen in
     plaats van te blijven staan. `geldrijIds` laat een gedeeltelijke terugboeking
     toe; zonder dat veld gaat de hele reis terug. */
  app.post('/api/office/reisbureau/terugboeking', kern.kluisAuth, (req, res) => {
    const wie = req.officeKey;
    const b = req.body || {};
    const r = kern.reisbetaling.terugboeken(String(b.ref || ''), {
      reden: b.reden, geldrijIds: Array.isArray(b.geldrijIds) ? b.geldrijIds : null });
    if (r.ok) afdelingen.audit(wie, 'Reisbureau: terugboeking op ' + String(b.ref || '') +
      ' (' + r.teruggedraaid + ' regels, ' + (r.centen / 100).toFixed(2) + ' EUR)');
    stuur(res, r);
  });

  /* DE NAZORG: wijzigen en afzeggen van een reis die al bevestigd is
     (kern/reisbureau-nazorg.js). Ook hier beslist een mens, en om dezelfde reden
     als bij /besluit: dit zijn toezeggingen aan een lid. WIE beslist komt uit de
     sessie en niet uit de body, en beide besluiten gaan het auditlog in. */
  app.post('/api/office/reisbureau/wijziging', officeAuth, async (req, res) => {
    const wie = kern.boardroomWie(req) || 'backoffice (gedeelde code)';
    try {
      const r = await kern.reisbureau.besluitWijziging(String((req.body || {}).ref || ''),
        String((req.body || {}).besluit || ''), wie, (req.body || {}).bericht);
      if (r.ok) afdelingen.audit(wie, 'Reisbureau: wijziging ' + r.aanvraag.ref + ' '
        + ((r.aanvraag.wijziging || {}).stand || '') + ' (' + r.aanvraag.titel + ')');
      stuur(res, r);
    } catch (e) { console.error('[kantoren]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  });
  app.post('/api/office/reisbureau/afzeggen', officeAuth, async (req, res) => {
    const wie = kern.boardroomWie(req) || 'backoffice (gedeelde code)';
    try {
      const r = await kern.reisbureau.zegAf({ ref: String((req.body || {}).ref || ''),
        door: wie, reden: (req.body || {}).reden });
      if (r.ok) afdelingen.audit(wie, 'Reisbureau: reis ' + r.aanvraag.ref + ' afgezegd ('
        + r.aanvraag.titel + '): ' + r.aanvraag.afzegging.reden);
      stuur(res, r);
    } catch (e) { console.error('[kantoren]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  });

  // de reis is voorbij (kern/reisbureau-thuis.js): het kantoor meldt hem als het lid dat niet doet
  app.post('/api/office/reisbureau/thuis', officeAuth, async (req, res) => {
    const wie = kern.boardroomWie(req) || 'backoffice (gedeelde code)';
    try {
      const r = await kern.reisbureau.markeerThuis({ ref: String((req.body || {}).ref || ''), door: wie });
      if (r.ok) afdelingen.audit(wie, 'Reisbureau: reis ' + r.aanvraag.ref + ' thuis (' + r.aanvraag.titel + ')');
      stuur(res, r);
    } catch (e) { console.error('[kantoren]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  });

  /* De losse ingangen naast /besluit. Ze bestaan omdat het dossier van het lid
     eraan hangt: bevestigen zet de reis daar op bevestigd, afwijzen haalt hem
     eruit (kern/lid/reisdossier.js). De regel eronder is dezelfde als bij
     /besluit -- zie kern/reisbureau.js, waar de gedeelde stappen een keer
     staan -- en het verschil is alleen hoe het bericht aan het lid heet. */
  app.post('/api/office/reisbureau/bevestig', officeAuth, (req, res) =>
    veilig(res, () => kern.reisbureau.bevestig(String((req.body || {}).ref || ''),
      kern.boardroomWie(req) || 'backoffice (gedeelde code)')));
  app.post('/api/office/reisbureau/afwijzen', officeAuth, async (req, res) => {
    try {
      const r = await kern.reisbureau.wijsAf(String((req.body || {}).ref || ''),
        kern.boardroomWie(req) || 'backoffice (gedeelde code)', (req.body || {}).reden);
      stuur(res, r);
    } catch (e) { console.error('[kantoren]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  });

  /* DE REIS KLAARZETTEN VOOR EEN KLANT (REIZEN.md fase 2, kantoorkant). Het
     reisbureau leest de bevestigingen van een klant voor, zet de reis klaar en
     krijgt een link terug. Er wordt hierbij NIETS over die klant bewaard: geen
     naam, geen e-mailadres, geen telefoonnummer -- de medewerker stuurt de link
     zelf. Waarom dat zo streng is, staat in de kop van kern/reisuitnodiging.js.

     Het voorlezen bewaart ook niets: er is nog geen account om een voorstel aan
     te hangen en geen kluis om een origineel in te leggen. */
  app.post('/api/office/reisbureau/lees', officeAuth, (req, res) => veilig(res, () => kern.reisDossierKantoor.invoer.leesVoor((req.body || {}).tekst)));
  const uitnodigingVeilig = async (res, werk) => {
    try { stuur(res, await Promise.resolve(werk())); }
    catch (e) { console.error('[reisbureau-uitnodiging] veilige verwerking mislukt'); res.status(503).json({ error: 'De uitnodiging kon niet veilig worden verwerkt. Probeer het later opnieuw.' }); }
  };
  app.post('/api/office/reisbureau/klaarzetten', officeAuth, async (req, res) => {
    const wie = kern.boardroomWie(req) || 'backoffice (gedeelde code)';
    await uitnodigingVeilig(res, async () => {
      const idem = String(((req.body || {}).idem || req.get('idempotency-key') || '')).slice(0, 200);
      const b=req.body||{};
      const r = await Promise.resolve(b.programma
        ? kern.reisDossierKantoor.reisuitnodiging.bewaarProgramma(wie,{...b,idem})
        : kern.reisDossierKantoor.reisuitnodiging.zetKlaar(wie,b.onderdelen,idem));
      if (r.ok) afdelingen.audit(wie, 'Reisbureau: reis klaargezet voor een klant (' +
        (r.uitnodiging.bestemming || 'zonder bestemming') + ', ' + r.uitnodiging.aantal + ' onderdelen)');
      return r;
    });
  });
  app.post('/api/office/reisbureau/uitnodigingen', officeAuth, (req, res) =>
    uitnodigingVeilig(res, () => kern.reisDossierKantoor.reisuitnodiging.lijst('kantoor')));
  app.post('/api/office/reisbureau/uitnodiging-weg', officeAuth, async (req, res) => {
    const wie = kern.boardroomWie(req) || 'backoffice (gedeelde code)';
    await uitnodigingVeilig(res, async () => {
      const r = await Promise.resolve(kern.reisDossierKantoor.reisuitnodiging.trekIn('kantoor', (req.body || {}).id, wie, (req.body || {}).reden));
      if (r.ok) afdelingen.audit(wie, 'Reisbureau: klaargezette reis ingetrokken (' + String((req.body || {}).id) + ')');
      return r;
    });
  });
  app.post('/api/office/reisbureau/uitnodiging-roteer', officeAuth, (req, res) => {
    const wie = kern.boardroomWie(req) || 'backoffice (gedeelde code)';
    const idem = String(((req.body || {}).idem || req.get('idempotency-key') || '')).slice(0, 200);
    return uitnodigingVeilig(res, () => kern.reisDossierKantoor.reisuitnodiging.roteer(
      'kantoor', (req.body || {}).id, wie, idem));
  });
};
