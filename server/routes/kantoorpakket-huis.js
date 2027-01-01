/* RTG Office, deel twee: de ingangen van het RTFoundation-huis en de
   werkplekken. Deel een (routes/kantoorpakket.js) heeft de zaak, de
   RTG-kantoren en het lid.

   WAAROM GESPLITST: samen paste het niet meer binnen de 10 KB-maat
   (scripts/check.js regel 13) toen de paden voluit kwamen te staan -- en
   voluit moeten ze, anders ziet de schakelkast ze niet (regel 45). De naad
   ligt op de INGANG en niet middenin de acties: alle vier de ingangen doen
   dezelfde dertien dingen, alleen de sleutel en de kring verschillen.

   Gemount vanuit routes/kantoorpakket.js. */
const envelop = require('../opzet/envelop');
const { bindContext } = require('../kern/consent');

module.exports = (kern, gedeeld) => {
  const { app, rtf, werkplek, boardroomWie, boardroomBaas, boardroomAuthority, office } = kern;
  const { stuur, ruim } = gedeeld;

  /* RTF-leden: elk gezinsprofiel een eigen map (gezinscode + profieltoken in
     de body, zoals alle RTF-routes), met een kring per gezin: de maker kan
     een document met het eigen gezin delen (meelezen of samen schrijven),
     nooit daarbuiten. Een oppas of familielid (gast) leest alleen mee. */
  /* De gezinsdeur als ECHTE MIDDLEWARE: zo staat bij elke route zichtbaar
     welke deur hij heeft, voor een lezer en voor scripts/check.js regel 28
     (die het venster na de route leest en een poort in een wrapper dus niet
     ziet). De drive reist mee op req. */
  function rtfPoort(req, res, next) {
    const sess = rtf && rtf.verifieerProfiel(req.body.code, req.body.token);
    if (!sess) return res.status(403).json({ error: 'Log opnieuw in bij je gezin.' });
    const code = String(req.body.code || '').toUpperCase();
    req.drive = { key: 'rtf:' + code + ':' + sess.handle, kring: 'rtfgezin:' + code, gast: !!sess.gast };
    require('../foundation/profiel-authority')({ req, rtf, sess, grens: s => s && !s.gast && s.handle
      ? JSON.stringify([s.handle, s.p?.id, s.p?.rol, s.authenticatie]) : null });
    /* Een oppas of familielid leest mee maar bewerkt niet; dat verschil zit in
       de rol en niet in de identiteit -- hij is wel degelijk bekend. */
    envelop.zet(req, { soort: 'gezinslid', id: req.drive.key, rol: sess.gast ? 'gast' : 'gezinslid',
      identiteit: 'bewezen', tenantSoort: 'gezin', tenantId: code });
    next();
  }
  /* Voluit. `schrijf: true` betekent: een gast leest mee maar maakt en
     bewerkt niet -- die grens hoort zichtbaar bij de route. */
  const rtfDoe = (fn, opties) => async (req, res) => {
    const s = req.drive;
    const alleenVoorlezen = opties && opties.voorlezen && req.body && req.body.opdracht === 'voorlezen';
    if (opties && opties.schrijf && s.gast && !alleenVoorlezen) return res.status(403).json({ error: 'Als oppas of familielid lees je mee; maken en bewerken doet het gezin zelf.' });
    if (!opties?.actueel || alleenVoorlezen) return stuur(res, await fn(s, req.body || {}));
    const controle = bindContext({ authority: req.aiAuthority });
    const weiger = () => res.status(403).json({ error: 'Je toegang is gewijzigd. Log opnieuw in bij je gezin.' });
    if (!await controle.actueel()) return weiger();
    try {
      const uit = await fn(s, req.body || {});
      return await controle.actueel() ? stuur(res, uit) : weiger();
    } catch (e) {
      if (e?.code === 'AI_BEVOEGDHEID_INGETROKKEN' || !await controle.actueel()) return weiger();
      throw e;
    }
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
  const huisDrive = req => {
    const key = boardroomWie(req);
    const baas = boardroomBaas(key);
    const code = String((req.body || {}).bedrijf || '').toLowerCase();
    if (!werkplek.kent(code)) return { fout: { status: 404, error: 'Dit bedrijf kennen we niet.' } };
    if (!werkplek.magIn(code, key, baas)) return { fout: { status: 403, error: 'Deze werkplek is niet van u. Vraag de eigenaar om toegang tot dit bedrijf.' } };
    // de kring is het huis zelf: collega's van hetzelfde bedrijf delen de map
    return { key: code + ':kantoor', kring: 'werkplek:' + code };
  };
  // voluit, zelfde reden (scripts/check.js regel 45)
  /* Ook hier de deur als middleware: welke werkplek dit is, en of u erin
     mag, hoort zichtbaar bij de route te staan (scripts/check.js regel 28). */
  function huisPoort(req, res, next) {
    const s = huisDrive(req);
    if (s.fout) return res.status(s.fout.status).json({ error: s.fout.error });
    req.drive = s;
    const identiteit = typeof boardroomAuthority === 'function' ? boardroomAuthority(req) : null;
    const controle = bindContext({ authority: identiteit });
    const key = boardroomWie(req), bedrijf = req.body?.bedrijf, baas = boardroomBaas(key);
    const ververs = werkplek.verversToegang, eerder = req.aiAuthority;
    const vorige = eerder === undefined ? null : bindContext({ authority: eerder });
    let dicht = false;
    const authority = () => {
      try { dicht = dicht || req.aiAuthority !== authority || req.body?.bedrijf !== bedrijf ||
        werkplek.verversToegang !== ververs || !controle() || boardroomWie(req) !== key ||
        boardroomBaas(key) !== baas || (vorige && !vorige()); }
      catch (_) { dicht = true; }
      return !dicht;
    };
    authority.ververs = async () => {
      if (!authority() || typeof ververs !== 'function') return false;
      try { const geldig = await controle.actueel() && (!vorige || await vorige.actueel()) &&
        await ververs(String(bedrijf || '').toLowerCase(), key, baas) === true;
        dicht = dicht || !geldig; }
      catch (_) { dicht = true; }
      return authority();
    };
    req.aiAuthority = authority;
    envelop.zet(req, { soort: 'werkplek', id: s.key || null, identiteit: s.key ? 'bewezen' : 'anoniem',
      tenantSoort: 'werkplek', tenantId: s.kring || null });
    next();
  }
  const huisDoe = (fn, opties) => async (req, res) => {
    if (!opties?.actueel) return stuur(res, await fn(req.drive, req.body || {}));
    const controle = bindContext({ authority: req.aiAuthority });
    const weiger = () => res.status(403).json({ error: 'Uw toegang tot deze werkplek is gewijzigd.' });
    if (!await controle.actueel()) return weiger();
    try {
      const uit = await fn(req.drive, req.body || {});
      return await controle.actueel() ? stuur(res, uit) : weiger();
    } catch (e) {
      if (e?.code === 'AI_BEVOEGDHEID_INGETROKKEN' || !await controle.actueel()) return weiger();
      throw e;
    }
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
