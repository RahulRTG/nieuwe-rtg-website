/* ============================================================================
   RTG SERVICE, DE KANT VAN HET KANTOOR -- zaakgericht, niet wereldgericht.

   DE POORT IS DIE VAN DE LEDENBALIE, EN DAT IS EEN BESLUIT. Er komt geen vierde
   kantoorpoort bij. Werk aan de zaak van een lid raakt zijn account, en dat mag
   niet achter de gedeelde kantoorcode die niemand aanwijst -- exact de redenering
   uit routes/ledenbalie.js. Wie een zetel heeft, werkt hier; wie er geen heeft,
   krijgt de reden te horen in plaats van "geen toegang".

   Deze routes werken op een zaak. Vrije inzage loopt via de bestaande
   balieroutes met hun reden en journaalregel.
   Dat onderscheid is de reden dat deze laag er is.

   EN HET SCHERM VAN DE MEDEWERKER OPENT NIETS UIT ZICHZELF. Een zaak zegt dat
   hij over PAY-829192 gaat; wat daarin staat vraagt een machtiging, en die
   vraagt een bevestiging van het lid (kern/service/bevestiging.js). De code van
   die bevestiging staat met opzet NIET in deze antwoorden. */
module.exports = (kern) => {
  const { app, officeAuth, boardroomWie, magBalie, findSupplier } = kern;
  const { serviceZaken, serviceLoop, serviceMachtiging, serviceBevestiging, serviceKeuzes, serviceFoutsignaal, serviceGesprek } = kern.hulpBalie;

  const veilig = async (res, werk) => {
    try { const r = await werk(); res.status(r && r.status ? r.status : 200).json(r); }
    catch (e) { console.error('[service-kantoor]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  };
  const lijf = (req) => req.body || {};
  const kort = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

  /* Dezelfde drie grendels als de ledenbalie, in dezelfde volgorde: een
     kantoorsessie, een MENS erachter, en een zetel. De weigering legt uit wat
     er ontbreekt. */
  function balieAuth(req, res, next) {
    const key = boardroomWie(req);
    if (!magBalie(key)) {
      return res.status(403).json({ error: 'RTG Service vraagt een zetel op naam. Meld u aan met uw gewone RTG-account; een gedeelde kantoorcode geeft geen toegang tot zaken van leden. De eigenaar deelt de zetels uit.' });
    }
    req.balieKey = key;
    next();
  }

  require('./service-klacht').kantoor(app, { officeAuth, balieAuth }, veilig, kern.hulpBalie.serviceKlacht);
  /* Wie er meldt als het geen lid is, en wat er van die zaak open staat, komt
     uit ./service-kantoor-zaakbeeld.js. De naad ligt op een echte grens: dat
     bestand is het enige dat de LEVERANCIERSlaag aanraakt, en het draagt de
     eerste echte poort van deze machtigingslaag. */
  const { zaakprofiel, zaakstand } = require('./service-kantoor-zaakbeeld')(
    { findSupplier, serviceMachtiging });

  /* De wachtrij. Niet een lijst maar een gefilterde: per team, per stand, en met
     de tellingen erbij die zeggen waar het schuurt. `zonderEigenaar` staat er
     apart omdat dat de enige soort zaak is die vanzelf blijft liggen. */
  app.post('/api/office/service/wachtrij', officeAuth, balieAuth, (req, res) => veilig(res, () => {
    const b = lijf(req);
    return { ok: true,
      zaken: serviceZaken.lijst({ team: kort(b.team, 30), soort: kort(b.soort, 30),
        alleenOpen: b.alles !== true, mensGevraagd: b.mensGevraagd === true, max: 100 }),
      tel: serviceZaken.tel(), keuzes: serviceKeuzes() };
  }));

  app.post('/api/office/service/zaak', officeAuth, balieAuth, (req, res) => veilig(res, async () => {
    const r = serviceZaken.dossier(kort(lijf(req).id, 40));
    if (r.error) return r;
    /* De machtigingen bij deze zaak gaan mee: een medewerker hoort te zien wat
       er al openstaat voordat hij iets nieuws vraagt, en wat er van hemzelf
       nog geldig is. */
    /* EN OF DIT EEN INDIVIDUEEL PROBLEEM IS. Kwam de melding van een scherm
       waarop iets kapot is, dan hoort een medewerker dat te zien VOORDAT hij
       gaat uitleggen dat het aan de browser van dit lid ligt. Alleen bij een
       schermverwijzing: bij een betaling of een bestelling zegt een clientfout
       niets. */
    const b = r.zaak.betrokken;
    const pf = zaakprofiel(r.zaak.melder);
    const authority = req.officeAuthority, actor = req.balieKey;
    const actueel = () => typeof authority === 'function' && req.officeAuthority === authority &&
      authority() === true && boardroomWie(req) === actor && magBalie(actor) === true;
    const stand = await zaakstand(pf, r.zaak.id, kort(lijf(req).machtiging, 40), actor, actueel);
    if (!actueel()) return { status: 403, error: 'Deze service-inzage is niet meer toegestaan.' };
    return Object.assign(r, {
      zaakprofiel: pf,
      zaakstand: stand,
      machtigingen: serviceMachtiging.lijst({ zaak: r.zaak.id, max: 20 }),
      bevestigingen: serviceBevestiging.lijst({ zaak: r.zaak.id, max: 20 }),
      foutsignalen: (b && b.soort === 'scherm') ? serviceFoutsignaal.bijScherm(b.code) : []
    });
  }));

  app.post('/api/office/service/bericht', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    serviceLoop.bericht(kort(lijf(req).id, 40), { van: 'mens', tekst: kort(lijf(req).tekst, 4000), wie: req.balieKey })));

  app.post('/api/office/service/stand', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    serviceLoop.stand(kort(lijf(req).id, 40), kort(lijf(req).naar, 30), { door: req.balieKey, notitie: kort(lijf(req).notitie, 300) })));

  app.post('/api/office/service/eigenaar', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    serviceLoop.eigenaar(kort(lijf(req).id, 40), { wie: kort(lijf(req).wie, 60) || req.balieKey, door: req.balieKey })));

  /* De prioriteit overschrijven. De kern eist een reden; die staat er niet voor
     de vorm, maar omdat de berekening anders nooit te verbeteren is -- zonder
     redenen weet niemand of hij structureel te laag of te hoog uitkomt. */
  app.post('/api/office/service/weeg', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    serviceLoop.weeg(kort(lijf(req).id, 40), { naar: kort(lijf(req).naar, 10), door: req.balieKey, reden: kort(lijf(req).reden, 500) })));

  /* Koppelen aan de laag die de BETEKENIS bezit: een klacht van de ledenbalie,
     een incident van RTG Command, een conciergeopdracht. De koppeling trekt
     niets over -- de klacht blijft van de balie. */
  app.post('/api/office/service/koppel', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    serviceLoop.koppel(kort(lijf(req).id, 40), { soort: kort(lijf(req).soort, 30), code: kort(lijf(req).code, 60), door: req.balieKey })));

  /* Een zaak wordt hier niet gekopieerd. Service leidt uitsluitend de vaste,
     geminimaliseerde procesvorm af; gesprekken en melder blijven in de zaak. */
  require('./service-kantoor-learning')(kern,{veilig,lijf,kort,balieAuth});

  /* ------------------------------------------------------- bevestigingen -- */
  /* Om een bevestiging VRAGEN. De code komt hier niet terug maar in de app van
     het lid: van zijn eigen scherm afgelezen bevestigt hij niets. */
  app.post('/api/office/service/bevestiging/vraag', officeAuth, balieAuth, (req, res) => veilig(res, () => {
    const b = lijf(req);
    return serviceBevestiging.vraag({ zaakId: kort(b.id, 40), mens: req.balieKey,
      doel: kort(b.doel, 200), capabilities: b.capabilities, reden: kort(b.reden, 500) });
  }));

  /* De terugval: het lid leest zijn zes cijfers voor, voor DEZE zaak (`id`).
     Alleen voor de medewerker die het verzoek deed, een keer. */
  app.post('/api/office/service/bevestiging/code', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    serviceBevestiging.metCode(kort(lijf(req).code, 20), { mens: req.balieKey, zaak: kort(lijf(req).id, 40) })));

  /* ---------------------------------------------------------- machtiging -- */
  /* De tweede handtekening onder zwaar werk. De kern weigert de aanvrager zelf;
     die controle staat daar en niet hier, zodat een tweede ingang hem niet kan
     omzeilen. */
  app.post('/api/office/service/machtiging/tekenbij', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    serviceMachtiging.tekenBij(kort(lijf(req).id, 40), { mens: req.balieKey, reden: kort(lijf(req).reden, 500) })));

  app.post('/api/office/service/machtiging/intrek', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    serviceMachtiging.trekIn(kort(lijf(req).id, 40), { door: req.balieKey })));

  app.post('/api/office/service/machtigingen', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    ({ ok: true, machtigingen: serviceMachtiging.lijst({ mens: req.balieKey, alleenGeldig: true, max: 50 }),
      tel: serviceMachtiging.tel() })));

  /* ---------------------------------------------------------- bellen ------ */
  /* De belrij. Alleen wat er NU rinkelt of loopt: een gemiste oproep hoort in de
     zaak thuis en niet in een rij die iemand nog denkt te kunnen aannemen. */
  app.post('/api/office/service/gesprekken', officeAuth, balieAuth, (req, res) => veilig(res, async () =>
    ({ ok: true, gesprekken: await serviceGesprek.rij() })));

  app.post('/api/office/service/gesprek/neem', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    serviceGesprek.neem(kort(lijf(req).gesprek, 40), { mens: req.balieKey })));

  app.post('/api/office/service/gesprek/signaal', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    serviceGesprek.signaal(kort(lijf(req).gesprek, 40), { van: 'mens', wie: req.balieKey,
      kind: kort(lijf(req).kind, 20), payload: lijf(req).payload })));

  app.post('/api/office/service/gesprek/eind', officeAuth, balieAuth, (req, res) => veilig(res, () =>
    serviceGesprek.eind(kort(lijf(req).gesprek, 40), { door: req.balieKey })));

  /* De borden die OVER zaken heen kijken -- patronen, bundelen, herstellen en
     foutsignalen -- staan in ./service-kantoor-borden.js. De naad ligt op een
     echte grens: hierboven werkt u AAN een zaak, daar kijkt u ERLANGS. Dat
     scheelt dit bestand bovendien de omvangsgrens van keuringsregel 13. */
  require('./service-kantoor-borden')(kern, { veilig, lijf, kort, balieAuth });

  /* De derde AI-rol -- de enige die iets kan openen, en dus de enige die langs
     de bevestiging van het lid gaat. Eigen bestand om dezelfde reden als de
     andere twee: hier is de aanvrager een MACHINE, en dat is een echte naad. */
  require('./service-kantoor-ai')(kern, { veilig, lijf, kort, balieAuth });

  /* En het bord dat zegt of de INGANGEN werken: die hangen aan inrichting en
     falen stil op de goede manier. Zie ./service-kantoor-kanalen.js. */
  require('./service-kantoor-kanalen')(kern, { veilig, balieAuth });
};
