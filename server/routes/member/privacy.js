/* Member-submodule: de AVG-rechten. Uw gegevens downloaden (inzagerecht; wat
   erin zit staat in kern/identiteit/gegevensuitvoer.js), lezen wie er in uw
   dossier keek, en alles definitief laten verwijderen (vergetelheid; wat er weg
   gaat, wat blijft zonder u en wat met grond blijft staat in kern/vergeten.js).
   Gemount vanuit routes/member.js. */
const inzagelog = require('../../inzagelog');
const { bindContext, geweigerd } = require('../../kern/consent');
const maakVergeten = require('../../kern/vergeten');
const maakGegevensuitvoer = require('../../kern/identiteit/gegevensuitvoer');
const { maakOpnieuwBeginnen } = require('../../kern/opnieuwbeginnen');

module.exports = (kern, aanvraagPrivacy) => {
  const { app, auth, db, save, stateFor, myApplications, handelingsspoor, findSupplier, liveCodename } = kern;
  const { commGast } = kern.communicatieLid;
  const { ordersVanKlant, zakelijkeAankopenVan } = kern.transactiesLid;
  const { lidBoard, lidBoardLog, lidBoardLogKeten } = kern.lidboard;
  const { wisLid } = maakVergeten(kern, aanvraagPrivacy);
  const { uitvoerVan } = maakGegevensuitvoer({ db, stateFor, myApplications, handelingsspoor, commGast, ordersVanKlant,
    lidBoard, lidBoardLog, lidBoardLogKeten, gezinVan: (accountId) => kern.rtf.eigenGezin(accountId),
    foundationVan: (key, codenaam) => kern.rtf.uitvoerVan(key, codenaam),
    zaakpost: require('../../kern/marketing/aanmelding')({ db, save }), codenaamVan: liveCodename,
    zaaknaamVan: (code) => { const z = findSupplier(code); return z ? z.name : null; },
    maatregelenVan: require('../../kern/moderatie-maatregel').eigenMaatregelen({ db }),
    zakelijkeAankopenVan, klachtBeeld: require('../../kern/ledenbalie-klacht').klachtBeeld,
    mallBestellingenVan: (key) => kern.mall.winkelOrders.vanKoper(key),
    prijsmeldingen: require('../../kern/commercie/prijsmelding').maakPrijsmeldingen({ db, save }) });
  /* De gegevenskaart wordt later op de kern gezet (opzet/aanbouw4.js); daarom
     bij het verzoek gelezen en niet bij het monteren. */
  /* De stand van het herstel komt van dezelfde voorwaarden als waar
     routes/auth/herstel.js op weigert: in productie, met een telefoonnummer en
     zonder echt sms-kanaal blijft het herstel dicht. Een overzicht dat dan "in
     twee stappen" belooft, wijst naar een deur die niet opengaat. */
  const herstelSmsDicht = () => kern.herstelSmsDicht();   // routes/auth/herstel.js, laat gelezen
  const opnieuw = maakOpnieuwBeginnen({ accounts: kern.accounts, herstelSmsDicht,
    naOpheffen: (key, account) => kern.gegevenskaart.kaartVan(key, account).naOpheffen });

  /* Inzage en vergetelheid (AVG art. 15 en 17) gelden voor IEDER account, ook
     een gratis account (tier 'guest' MET account). Hier stond `tier === 'guest'`,
     en dat is twee mensen (SAMENLEVING.md par. 11.2): het weigerde naast de
     bezoeker zonder account ook het gratis lid, dat zo zijn gegevens niet kon
     inzien of wissen -- sinds 5 oktober 2026 ook niet het gezin met kinderen
     dat aan zijn account hangt. Alleen de bezoeker zonder account blijft
     buiten: die heeft niets om in te zien of te wissen. */
  const zonderAccount = (req) => req.session.tier === 'guest' && !req.session.account;

  app.post('/api/privacy/export', auth, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (zonderAccount(req)) return res.status(403).json({ error: 'Alleen voor wie een account heeft.' });
    const sessie = req.session, context = { get authority() { return req.documentAuthority; } };
    const bevoegd = bindContext(context);
    if (!await bevoegd.actueel() || req.session !== sessie) return res.status(401).json(geweigerd());
    const identiteit = await kern.gegevenskaart.identiteitsuitvoer(sessie.key, context);
    if (identiteit.error) return res.status(identiteit.status || 503).json({ error: identiteit.error });
    if (!await bevoegd.actueel() || req.session !== sessie)
      return res.status(401).json({ error: 'Uw sessie is gewijzigd of ingetrokken.' });
    const uitvoer = { ...uitvoerVan(sessie, req.body.lang), identiteit };
    if (!bevoegd()) return res.status(401).json(geweigerd());
    res.json(uitvoer);
  });

  /* "Wie heeft er in mijn dossier gekeken?" -- het inzagerecht dat verder gaat
     dan een kopie van je eigen gegevens (AVG art. 15 lid 1 sub c). Elke keer
     dat iemand bij RTG de echte naam achter een codenaam opvraagt, staat dat in
     het inzagejournaal; hier kan de betrokkene dat zelf teruglezen.

     Zonder de naam van de kijker: dat is de persoonsdata van een ander, en die
     komt niet automatisch vrij omdat een lid vraagt. Wel de reden, het scherm
     en het moment -- dat is waar de vraag over gaat. Wie de persoon achter een
     regel wil weten, vraagt dat via RTG, en dan kijkt een mens ernaar. */
  app.post('/api/privacy/inzage', auth, (req, res) => {
    // ieder account, ook het gratis account (zie de kop: tier 'guest' is twee mensen)
    if (zonderAccount(req)) return res.status(403).json({ error: 'Alleen voor wie een account heeft.' });
    if (!req.session.account) return res.json({ inzage: [], note: 'Dit is een demoprofiel zonder accountdossier.' });
    /* DE BELOFTE STAAT NAAST DE LIJST EN NIET IN PLAATS ERVAN. `inzage` blijft
       de regels, zodat een bestaand scherm er niets van merkt; `bewaring`
       draagt de termijn, de zin eromheen en of de noodrem heeft gebeten. Dat
       laatste is het verschil tussen "er is niemand geweest" en "er is niemand
       geweest, voor zover wij nog terugkijken". */
    const a = inzagelog.voorBetrokkene(req.session.account.id);
    res.json({
      inzage: a.regels,
      bewaring: { dagen: a.bewaardagen, belofte: a.belofte, volledig: a.volledig, tekort: a.tekort },
      note: 'Elke keer dat iemand bij RTG uw echte naam achter uw codenaam opvroeg. Leeg is goed nieuws: dan is er niemand in uw dossier geweest.'
    });
  });

  /* Definitief verwijderen. Het beleid (welke takken weg, wat wordt
     geanonimiseerd, wat blijft met grond) woont in kern/vergeten.js. */
  app.post('/api/privacy/delete', auth, async (req, res) => {
    if (zonderAccount(req)) return res.status(403).json({ error: 'Alleen voor wie een account heeft.' });
    // await: sinds de bytes (mediastore, kluis) meegaan is dit ook I/O, en de
    // bevestiging hoort pas te komen als het echt gebeurd is
    // staat er nog geld van een verblijf vast, dan hoort het lid dat eerst; daarna mag het gewoon
    const code = aanvraagPrivacy && aanvraagPrivacy.geldcode;
    if (!(req.body && req.body.geldGezien === true) && aanvraagPrivacy && aanvraagPrivacy.geldBijWissen) {
      const zin = aanvraagPrivacy.geldBijWissen(req.session), mee = code ? code.vooraf(req.session) : null;
      if (zin || mee) return res.status(409).json({ code: 'GELD_VAST', error: [mee && mee.zin, zin].filter(Boolean).join(' '), ...(mee ? { geldcode: mee.geldcode } : {}) });
    }
    // wat nog terug moet gaat eerst terug; daarna bestaan zijn rekening en zijn kanaal niet meer
    try { if (aanvraagPrivacy && aanvraagPrivacy.eerstGeldTerug) await aanvraagPrivacy.eerstGeldTerug(req.session); } catch (e) { /* wissen gaat door */ }
    // zonder vastgelegde code was zijn saldo voor niemand meer bereikbaar: lukt dat niet, dan is er nog niets gewist
    const geldcode = code ? await code.leg(req.session, req.body && req.body.geldcode) : null;
    await wisLid(req.session);
    /* HET SPOOR VAN DEZE HANDELING ZELF. Het API-spoor noteert een geslaagde
       schrijfhandeling NA het antwoord (server/opzet/auditspoor.js), dus deze
       aanroep zou de zojuist gewiste sleutel meteen weer terugzetten -- en de
       bezem van test/vergeten.test.js vond hem daar ook. Wat er moet blijven is
       DAT er is gewist en wanneer; wie het was hoort er niet meer bij te staan.
       Vandaar dat de sessie hier zijn sleutel verliest voordat het antwoord de
       deur uit gaat: het spoor schrijft dan "gewist". */
    req.session = { key: 'gewist', tier: req.session.tier };
    res.json({ ok: true, ...(geldcode ? { geldcode } : {}) });
  });

  /* OPNIEUW BEGINNEN (SAMENLEVING.md par. 2, kern/opnieuwbeginnen.js): een
     projectie over export, wissen en herstel, die zelf niets bewaart of doet.
     Het pad hangt onder /api/privacy en daarmee, net als inzage, export en
     wissen, in GEEN schakelkast (functies/register/cat-domeinen3.js): een
     werkwoord van de bodem hoort niet uit te zetten te zijn (SAMENLEVING.md
     SAM-01). Een eerste versie hing onder /api/account, de functie
     `tg-account`, en die kan per doelgroep uit -- dan viel het overzicht weg
     terwijl de rechten waar het naar wijst bleven werken. Open voor ieder
     account, ook het gratis account; de bezoeker zonder account heeft niets
     om opnieuw mee te beginnen. */
  app.post('/api/privacy/opnieuw', auth, (req, res) => {
    if (zonderAccount(req)) return res.status(403).json({ error: 'Alleen voor wie een account heeft. Een gratis account maken kan altijd.' });
    res.json(opnieuw.beeld(req.session.account, req.session.key));
  });
};
