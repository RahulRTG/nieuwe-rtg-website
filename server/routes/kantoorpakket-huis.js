/* RTG Office, deel twee: de ingangen van het RTFoundation-huis en de
   werkplekken. Deel een (routes/kantoorpakket.js) heeft de zaak, de
   RTG-kantoren en het lid.

   WAAROM GESPLITST: samen paste het niet meer binnen de 10 KB-maat
   (scripts/check.js regel 13) toen de paden voluit kwamen te staan -- en
   voluit moeten ze, anders ziet de schakelkast ze niet (regel 45). De naad
   ligt op de INGANG en niet middenin de acties: alle vier de ingangen doen
   dezelfde dertien dingen, alleen de sleutel en de kring verschillen.

   Gemount vanuit routes/kantoorpakket.js. */

module.exports = (kern, gedeeld) => {
  const { app, office } = kern;
  const { rtfPoort, huisPoort } = require('./kantoorpakket-toegang')(kern);
  const { stuur, ruim } = gedeeld;
  const actueelDoe = require('./kantoorpakket-gezag')(stuur);

  /* RTF-leden: elk gezinsprofiel een eigen map (gezinscode + profieltoken in
     de body, zoals alle RTF-routes), met een kring per gezin: de maker kan
     een document met het eigen gezin delen (meelezen of samen schrijven),
     nooit daarbuiten. Een oppas of familielid (gast) leest alleen mee. */
  /* De gezinsdeur als ECHTE MIDDLEWARE: zo staat bij elke route zichtbaar
     welke deur hij heeft, voor een lezer en voor scripts/check.js regel 28
     (die het venster na de route leest en een poort in een wrapper dus niet
     ziet). De drive reist mee op req. */
  /* Voluit. `schrijf: true` betekent: een gast leest mee maar maakt en
     bewerkt niet -- die grens hoort zichtbaar bij de route. */
  const rtfDoe = (fn, opties) => async (req, res) => {
    const s = req.drive;
    const alleenVoorlezen = opties && opties.voorlezen && req.body && req.body.opdracht === 'voorlezen';
    if (opties && opties.schrijf && s.gast && !alleenVoorlezen) return res.status(403).json({ error: 'Als oppas of familielid lees je mee; maken en bewerken doet het gezin zelf.' });
    if (!opties?.actueel) return stuur(res, await fn(s, req.body || {}));
    return actueelDoe(req, res, () => fn(s, req.body || {}), 'Je toegang is gewijzigd. Log opnieuw in bij je gezin.');
  };
  app.post('/api/rtf/kantoorpakket/mijn', rtfPoort, rtfDoe((s) => office.mijn(s.key, s.kring)));
  app.post('/api/rtf/kantoorpakket/maak', rtfPoort, rtfDoe((s, b) => office.maak(s.key, b, s.kring, b.idem), { schrijf: true }));
  app.post('/api/rtf/kantoorpakket/open', rtfPoort, rtfDoe((s, b) => office.open(s.key, b.id, s.kring)));
  app.post('/api/rtf/kantoorpakket/bewaar', ruim, rtfPoort, rtfDoe((s, b) => office.bewaar(s.key, b.id, b, s.kring), { schrijf: true, ruim: true }));
  app.post('/api/rtf/kantoorpakket/weg', rtfPoort, rtfDoe((s, b) => office.weg(s.key, b.id), { schrijf: true }));
  app.post('/api/rtf/kantoorpakket/ster', rtfPoort, rtfDoe((s, b) => office.ster(s.key, b.id, b.aan), { schrijf: true }));
  app.post('/api/rtf/kantoorpakket/versies', rtfPoort, rtfDoe((s, b) => office.versies(s.key, b.id, s.kring)));
  app.post('/api/rtf/kantoorpakket/terug', rtfPoort, rtfDoe((s, b) => office.terug(s.key, b.id, b.nr, b.herstelVersie), { schrijf: true }));
  app.post('/api/rtf/kantoorpakket/ai', rtfPoort, rtfDoe((s, b) => office.ai(s.key, b.id, b.opdracht, b.vraag, s.kring), { schrijf: true, voorlezen: true, actueel: true }));
  app.post('/api/rtf/kantoorpakket/fase', rtfPoort, rtfDoe((s, b) => office.fase(s.key, b.id, b, s.kring), { schrijf: true }));
  app.post('/api/rtf/kantoorpakket/gezin', rtfPoort, rtfDoe((s, b) => office.kring(s.key, b.id, b.rechten), { schrijf: true }));
  // invullen mag ook een oppas of familielid (gast): antwoorden is geen bewerken
  app.post('/api/rtf/kantoorpakket/vul', rtfPoort, rtfDoe((s, b) => office.vul(s.key, b.id, b, s.kring)));
  app.post('/api/rtf/kantoorpakket/uitslag', rtfPoort, rtfDoe((s, b) => office.uitslag(s.key, b.id, s.kring), { schrijf: true }));

  /* De werkplekken: elk huis zijn eigen kantoordrive, op dezelfde kern als de
     rest van RTG Office. RTG werkte al op 'rtg:kantoor'; de RTFoundation kreeg
     die drive nooit, en had dus geen eigen documenten. Nu heeft elk huis er
     een, met dezelfde drie soorten (tekst, blad, presentatie), dezelfde
     versies, dezelfde export en dezelfde AI-hulp.

     De deur is die van de werkplek zelf: de eigenaar mag in beide huizen, een
     medewerker alleen in het zijne. Wie geen sleutel heeft ziet de map niet,
     laat staan de inhoud. */
  const huisDoe = (fn, opties) => async (req, res) => {
    if (!opties?.actueel) return stuur(res, await fn(req.drive, req.body || {}));
    return actueelDoe(req, res, () => fn(req.drive, req.body || {}), 'Uw toegang tot deze werkplek is gewijzigd.');
  };
  app.post('/api/werkplek/kantoorpakket/mijn', huisPoort, huisDoe((s) => office.mijn(s.key, s.kring)));
  app.post('/api/werkplek/kantoorpakket/maak', huisPoort, huisDoe((s, b) => office.maak(s.key, b, s.kring, b.idem)));
  app.post('/api/werkplek/kantoorpakket/open', huisPoort, huisDoe((s, b) => office.open(s.key, b.id, s.kring)));
  app.post('/api/werkplek/kantoorpakket/bewaar', ruim, huisPoort, huisDoe((s, b) => office.bewaar(s.key, b.id, b, s.kring), { ruim: true }));
  app.post('/api/werkplek/kantoorpakket/weg', huisPoort, huisDoe((s, b) => office.weg(s.key, b.id)));
  app.post('/api/werkplek/kantoorpakket/ster', huisPoort, huisDoe((s, b) => office.ster(s.key, b.id, b.aan)));
  app.post('/api/werkplek/kantoorpakket/versies', huisPoort, huisDoe((s, b) => office.versies(s.key, b.id, s.kring)));
  app.post('/api/werkplek/kantoorpakket/terug', huisPoort, huisDoe((s, b) => office.terug(s.key, b.id, b.nr, b.herstelVersie)));
  app.post('/api/werkplek/kantoorpakket/ai', huisPoort, huisDoe((s, b) => office.ai(s.key, b.id, b.opdracht, b.vraag, s.kring), { actueel: true }));
  app.post('/api/werkplek/kantoorpakket/fase', huisPoort, huisDoe((s, b) => office.fase(s.key, b.id, b, s.kring)));
  app.post('/api/werkplek/kantoorpakket/vul', huisPoort, huisDoe((s, b) => office.vul(s.key, b.id, b, s.kring)));
  app.post('/api/werkplek/kantoorpakket/uitslag', huisPoort, huisDoe((s, b) => office.uitslag(s.key, b.id, s.kring)));
};
