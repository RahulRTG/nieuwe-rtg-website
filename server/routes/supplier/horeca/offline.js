/* Offline werk wordt volledig beoordeeld vóór de eerste mutatie. */
module.exports = kern => {
  const { app, save, schoon, supplierAuth, logActivity, sseToSupplier, horeca } = kern;
  const { H, Hlees, Hopener } = horeca;
  const samenvoegen = require('../../../kern/horeca/samenvoegen')({ horeca, schoon });
  const offline = require('../../../kern/horeca/offline')({ horeca, schoon });
  /* ---------- offline ----------
     Een apparaat dat zonder netwerk doorwerkt, stuurt zijn bonnen later alsnog
     in. Elke bon draagt een clientId; die is de sleutel tegen dubbel boeken.
     Wat al binnen was, wordt GETELD in het antwoord -- stil overslaan zou
     betekenen dat een apparaat denkt te hebben verkocht wat er niet staat.

     TWEE SOORTEN, EN HET VERSCHIL IS NIET COSMETISCH:

     `verkocht` (de oude, en de standaard) -- verkocht EN geserveerd, meestal aan
     de bar en meestal al betaald. De regels landen als `uitgegeven`: er valt
     niets meer te maken. Dat is de bardoos.

     `opgenomen` (nieuw) -- een bestelling die de bediening OPNAM terwijl er geen
     lijn was. De keuken heeft hem nooit gezien, dus die moet hem nog maken. De
     regels landen als `besteld`, mét hun gang, station, stoel en ALLERGIE, en
     ze worden NIET vrijgegeven: dat blijft een tik van de zaal, want tussen het
     opnemen en het terugkeren van de lijn kan de situatie veranderd zijn.

     Die allergie is de reden dat dit twee soorten zijn en geen vlaggetje. Zou
     een opgenomen bestelling als `uitgegeven` binnenkomen, dan is er een bord
     "geserveerd" dat niemand heeft gemaakt -- en de allergie is dan een veld op
     een bon die niemand meer leest. */
  app.post('/api/supplier/horeca/offline/sync', supplierAuth, (req, res) => {
    const bonnen = req.body.bonnen;
    if (!Array.isArray(bonnen) || !bonnen.length || bonnen.length > 200) {
      return res.status(400).json({ error: 'Een pakket bevat één tot tweehonderd bonnen.' });
    }
    // Ook de betaalstop staat vóór het openen of wijzigen van een zaakdoos.
    if (bonnen.some(b => b && b.betaald && b.soort !== 'opgenomen') &&
        require('../../../opzet/betaalstop').weigerIndienUit(res)) return;
    let h;
    try { h = Hlees(req.supplier.code, true); }
    catch (_) { return res.status(409).json({ error: 'De horecabron kan niet veilig worden gelezen; controleer de zaak.' }); }
    const uit = offline.verwerk(h, bonnen, req.actor.name, Hopener(req.supplier.code));
    if (uit.error) return res.status(uit.status).json({ error: uit.error });
    if (uit.nieuw) {
      save();
      logActivity(req.supplier.code, req.actor, 'synchroniseerde ' + uit.nieuw + ' offline bon(nen)');
    }
    res.json({ ok: true, ...uit,
      let: (uit.dubbel ? uit.dubbel + ' bon(nen) waren al binnen en zijn niet opnieuw geboekt. ' : '') +
        'Opgenomen bestellingen staan op "besteld" en zijn NIET vrijgegeven: ' +
        'de zaal beslist zelf wanneer de keuken eraan begint.' });
  });

  /* ---------- offline HANDELINGEN ----------

     Een bon voegt regels toe; zijn ontvangst bewaakt herhaling en inhoud.
     Een handeling is iets anders -- daar wordt BEWERKT, en tussen het moment
     van de handeling en het moment van aankomen kan een collega hetzelfde bord
     al verder hebben gezet. Blind afspelen zet dat dan terug.

     Dus geen herhaling maar een SAMENVOEGING, met één regel die het veilig
     maakt: een stand gaat nooit achteruit. Zie kern/horeca/samenvoegen.js voor
     die regel en voor wat er met opzet niet in zit (geld, en een regel van de
     rekening halen).

     Een geweigerde samenvoeging komt MET de reden terug. Het toestel hoort te
     weten dat zijn plaatselijke werkelijkheid het heeft verloren; stil laten
     vallen zou betekenen dat een medewerker denkt iets te hebben gedaan wat
     nooit is gebeurd. */
  app.post('/api/supplier/horeca/offline/handelingen', supplierAuth, (req, res) => {
    const lijst = Array.isArray(req.body.handelingen) ? req.body.handelingen : [];
    if (!lijst.length) return res.status(400).json({ error: 'Er zaten geen handelingen in dit pakket.' });
    // de doos pas als er iets samen te voegen is; zie /offline/sync hierboven
    const h = H(req.supplier.code);
    const uit = samenvoegen.verwerk(h, lijst, req.actor.name);
    save();
    if (uit.gedaan) {
      logActivity(req.supplier.code, req.actor, 'voegde ' + uit.gedaan + ' offline handeling(en) samen');
      sseToSupplier(req.supplier.code, 'sync', { scope: 'keuken' });
    }
    res.json(Object.assign({ ok: true }, uit, {
      let: 'Een stand gaat nooit achteruit. Wat geweigerd is, staat er met de reden bij: ' +
        'een toestel hoort te weten dat zijn plaatselijke beeld het heeft verloren.'
    }));
  });

};
