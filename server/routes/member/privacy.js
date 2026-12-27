/* Member-submodule: de AVG-rechten. Het volledige dossier downloaden
   (inzagerecht, onder de codenaam) en definitief verwijderen (vergetelheid):
   cv, chats, likes, live-locatie en account inclusief geupload document;
   sollicitaties worden geanonimiseerd en alle sessies uitgelogd.
   Gemount vanuit routes/member.js. */
const inzagelog = require('../../inzagelog');
const maakVergeten = require('../../kern/vergeten');
const { maakOpnieuwBeginnen } = require('../../kern/opnieuwbeginnen');

module.exports = (kern, aanvraagPrivacy) => {
  const { app, auth, db, stateFor, myApplications, handelingsspoor } = kern;
  const { commGast } = kern.communicatieLid;
  const { ordersVanKlant } = kern.transactiesLid;
  const { lidBoard, lidBoardLog, lidBoardLogKeten } = kern.lidboard;
  const { wisLid } = maakVergeten(kern, aanvraagPrivacy);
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

  app.post('/api/privacy/export', auth, (req, res) => {
    if (zonderAccount(req)) return res.status(403).json({ error: 'Alleen voor wie een account heeft.' });
    const key = req.session.key;
    /* De gastgesprekken komen sinds de verhuizing uit de communicatiekern
       (kern/comm/gast.js) en niet meer rechtstreeks uit db.data.guestChats.

       DIT IS DE PLEK WAAR DIE VERHUIZING HET MEEST KOST ALS HIJ MIST. Een
       uitvoer is een RECHT -- "wat heeft u van mij" -- en een leeg antwoord
       ziet er niet fout uit: het lijkt gewoon alsof er niets was. Vandaar dat
       voorLid() zijn eigen oude voorraad eerst binnenhaalt en de toets ervoor
       (test/comm-gast.test.js) de dag van de verhuizing nabootst. */
    const chats = commGast ? commGast.voorLid(key) : {};
    const likes = db.data.posts.filter(p => p.likedBy && p.likedBy[key]).map(p => ({ postId: p.id, author: p.author }));
    const state = stateFor(req.session, req.body.lang);
    const eigenGezin = req.session.account ? kern.rtf.eigenGezin(req.session.account.id) : null;
    res.json({
      exportedAt: new Date().toISOString(),
      note: 'Alle gegevens die RTG over u bewaart, onder uw codenaam (pseudonimisering).',
      profile: state.user,
      cv: db.data.cvs[key] || null,
      applications: myApplications(key),
      invoices: state.invoices || [],
      trip: state.trip || null,
      live: db.data.live[key] || null,
      orders: ordersVanKlant(key),
      guestChats: chats,
      likedPosts: likes,
      notifications: db.data.notifications[key] || [],
      // het gezin aan dit account (foundation/gezinseigenaar.js): profielen en codenamen
      foundationGezin: eigenGezin && eigenGezin.gezin ? eigenGezin : null,
      /* Uw boardroom hoort in dit dossier. Die knoppen bepalen of uw locatie
         gedeeld wordt, of uw paspoort opvraagbaar is en of u vindbaar bent:
         dat is niet zomaar een voorkeur, dat is de instelling waarmee u uw
         eigen gegevensdeling regelt. Het journaal erbij, want anders zou een
         export wel de huidige stand tonen maar niet wie hem heeft gezet -- en
         bij een kind is dat een ouder. */
      boardroom: typeof lidBoard === 'function' ? lidBoard(key) : null,
      boardroomLogboek: typeof lidBoardLog === 'function' ? lidBoardLog(key, 200) : [],
      /* De ketenstand van dat journaal gaat mee in de export. Een spoor dat in
         een AVG-inzage terechtkomt zonder de mogelijkheid om na te rekenen of
         er aan gesleuteld is, vraagt van de betrokkene dat hij ons gelooft. */
      boardroomLogboekKeten: typeof lidBoardLogKeten === 'function' ? lidBoardLogKeten(key) : null,
      /* WAT ER ONDER UW SLEUTEL IS GEDAAN. Het handelingsspoor legt elke
         geslaagde schrijfactie vast; hier krijgt de betrokkene de regels die
         onder ZIJN sleutel staan, en niet die van een ander. Het spoor
         bewaart de body niet, en de afdruk ervan blijft binnen (beeld) -- dus
         dit zegt WAT er is gedaan en niet wat erin stond. */
      handelingen: typeof handelingsspoor === 'object' && handelingsspoor
        ? handelingsspoor.beeld({ over: key, max: 500 }) : null,
      /* Wie er in uw identiteitsdossier heeft gekeken, en waarom -- MET de
         bewaartermijn erbij (besluit 6). Een AVG-export is precies de plek
         waar een kale lijst als "dit is alles" leest terwijl het "dit is
         alles binnen de termijn" is, en dat verschil moet de betrokkene zelf
         kunnen zien in plaats van te moeten vermoeden. */
      inzageInUwDossier: req.session.account
        ? inzagelog.voorBetrokkene(req.session.account.id)
        : { regels: [], bewaardagen: inzagelog.BEWAARDAGEN, belofte: null, volledig: true, tekort: null }
    });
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
    await wisLid(req.session);
    /* HET SPOOR VAN DEZE HANDELING ZELF. Het API-spoor noteert een geslaagde
       schrijfhandeling NA het antwoord (server/opzet/auditspoor.js), dus deze
       aanroep zou de zojuist gewiste sleutel meteen weer terugzetten -- en de
       bezem van test/vergeten.test.js vond hem daar ook. Wat er moet blijven is
       DAT er is gewist en wanneer; wie het was hoort er niet meer bij te staan.
       Vandaar dat de sessie hier zijn sleutel verliest voordat het antwoord de
       deur uit gaat: het spoor schrijft dan "gewist". */
    req.session = { key: 'gewist', tier: req.session.tier };
    res.json({ ok: true });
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
