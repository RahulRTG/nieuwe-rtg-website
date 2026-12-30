/* Werk (deelmodule): de RTF-kant: de sollicitatie-chat, vacatures bekijken
   en solliciteren voor RTF-gezinsleden (op code + token, met rate-limit en
   dedup). Krijgt de gedeelde context een keer bij het opstarten vanuit
   routes/member/werk.js. */
const { sollicitatieErbij, sollicitatieTerug } = require('../../../kern/sollicitatiestand');
const { datum: klokDatum } = require('../../../lib/klok');
module.exports = (wctx) => {
  const { app, auth, db, save, crypto, talen,
    rtf, LANDEN, tooManyTries, noteFailedTry, findSupplier, cvReady,
    leeftijdVan, geborenVan, notifySupplier, sseToSupplier, sseToOffice, PERSONAS } = wctx;
  const { trChat, chatStuur, applyChatVertaald, meldWerkgever, openVacatures } = wctx.werkLid;
  const werving = require('../../../kern/werk-opslag')({ db });
  app.post('/api/rtf/apply/chat', (req, res) => {
    const sess = rtf.verifieerProfiel(req.body.code, req.body.token);
    if (!sess) return res.status(403).json({ error: 'Log opnieuw in bij je gezin.' });
    const chat = werving.chat(req.body.id);
    if (!chat || chat.applicant.kind !== 'rtf' || chat.applicant.gezinCode !== String(req.body.code).toUpperCase() || chat.applicant.profielId !== sess.p.id)
      return res.status(404).json({ error: 'Chat niet gevonden.' });
    applyChatVertaald(chat, talen.taalVan(req.body.lang)).then(c => res.json({ chat: c }));
  });

  app.post('/api/rtf/apply/chat/send', (req, res) => {
    const sess = rtf.verifieerProfiel(req.body.code, req.body.token);
    if (!sess) return res.status(403).json({ error: 'Log opnieuw in bij je gezin.' });
    const chat = werving.chat(req.body.id);
    if (!chat || chat.applicant.kind !== 'rtf' || chat.applicant.gezinCode !== String(req.body.code).toUpperCase() || chat.applicant.profielId !== sess.p.id)
      return res.status(404).json({ error: 'Chat niet gevonden.' });
    const m = chatStuur(chat, 'sollicitant', chat.applicant.naam, req.body.text, talen.taalVan(req.body.lang));
    if (!m) return res.status(400).json({ error: 'Typ een bericht.' });
    meldWerkgever(chat, m.tekst);
    applyChatVertaald(chat, talen.taalVan(req.body.lang)).then(c => res.json({ chat: c }));
  });

  /* ZONDER INLOG, EN DAT IS MET OPZET (nagelopen voor ARBEID.md par. 4 punt
     8). Dit is dezelfde openbare lijst als de vacaturepagina van een zaak; er
     staat geen persoon in. De leeftijd uit het verzoek FILTERT alleen wat er
     getoond wordt en beslist niets: /api/rtf/solliciteer leest de leeftijd uit
     het gezinsprofiel en weigert daar. */
  app.post('/api/rtf/vacatures', (req, res) => {
    const lft = parseInt(req.body && req.body.leeftijd, 10);
    const minOk = Number.isFinite(lft) ? lft : null;
    const land = req.body && typeof req.body.land === 'string' && LANDEN[req.body.land] ? req.body.land : null;
    const alle = openVacatures(minOk); // zonder landfilter, om de landenlijst te vullen
    const landen = [];
    for (const v of alle) if (!landen.some(l => l.code === v.land)) landen.push({ code: v.land, naam: v.landNaam });
    landen.sort((a, b) => a.naam.localeCompare(b.naam));
    const zichtbaar = land ? alle.filter(v => v.land === land) : alle;
    res.json({ vacatures: zichtbaar.slice(0, 100), landen, magSolliciteren: minOk == null || minOk >= 16 });
  });

  require('./talent')(wctx);

  app.post('/api/rtf/solliciteer', (req, res) => {
    const b = req.body || {};
    const bucket = 'rtfsoll:' + req.ip;
    if (tooManyTries(res, bucket)) return;
    // gezin-token: het profiel moet kloppen en mag geen gast zijn (privezaak)
    const sess = rtf.verifieerProfiel(b.code, b.token);
    if (!sess) { noteFailedTry(bucket, req.ip); return res.status(403).json({ error: 'Log opnieuw in bij je gezin om te solliciteren.' }); }
    if (sess.gast) return res.status(403).json({ error: 'Als oppas of familielid solliciteer je niet namens het gezin.' });
    /* De leeftijd komt uit het PROFIEL, niet uit het verzoek. Hier stond
       `parseInt(b.leeftijd, 10)` -- een getal dat de client zelf meestuurde, en
       waar zowel de ondergrens van 16 als de vacature-eis aan hing. De server
       had het antwoord gewoon bij de hand: sess.groep, met rtf.magSolliciteren
       en rtf.groepLeeftijd ernaast, functies die precies hiervoor bestaan. Die
       gingen alleen naar de CLIENT (pubProfiel) om daar een tegel te verbergen.
       De broer-route voor RTG-leden leest de leeftijd wel van de server.
       Onbekende groep = niet solliciteren: fail-closed, zoals overal waar
       leeftijd een grens is. */
    if (!rtf.magSolliciteren(sess.groep))
      return res.status(403).json({ error: 'Solliciteren kan vanaf 16 jaar. Jongere gezinsleden vinden in de app juist leer- en groeitips.' });
    const lft = rtf.groepLeeftijd(sess.groep);
    const s = findSupplier(b.supplierCode);
    if (!s) return res.status(404).json({ error: 'Bedrijf niet gevonden.' });
    const vac = werving.vacaturesVan(s.code).find(v => v.id === b.vacatureId && v.open);
    if (!vac) return res.status(404).json({ error: 'Deze vacature staat niet meer open.' });
    /* De server kent de leeftijdsGROEP, niet het exacte jaartal; groepLeeftijd
       geeft de ondergrens ervan. Een vacature met een hogere eis dan die
       ondergrens gaat dus niet door, ook al is de sollicitant misschien oud
       genoeg. Dat is bewust de veilige kant: een gezinslid dat een specifieke
       leeftijd wil aantonen, doet dat via het profiel (groep) en niet door een
       getal mee te sturen. */
    if (!(lft >= vac.minLeeftijd))
      return res.status(403).json({ error: 'Voor deze vacature moet je minstens ' + vac.minLeeftijd + ' jaar zijn. Staat je leeftijdsgroep goed in je gezinsprofiel?' });
    if (rtf.alGesolliciteerd(b.code, sess.p.id, vac.id))
      return res.status(409).json({ error: 'Je hebt al op deze vacature gesolliciteerd. Je ziet de status bij "Mijn sollicitaties".' });
    const cv = b.cv || {};
    const name = String(cv.name || '').trim().slice(0, 60);
    const contact = String(cv.contact || '').trim().slice(0, 80);
    const heeftInhoud = (Array.isArray(cv.experience) && cv.experience.length) || (Array.isArray(cv.skills) && cv.skills.length) || (cv.about || '').trim();
    if (!name || !contact || !heeftInhoud)
      return res.status(409).json({ error: 'Maak eerst je cv af in de RTF-app (naam, contact en werk of vaardigheden). Daarmee solliciteer je in een tik.', needCv: true });
    const landCode = (s.settings && LANDEN[s.settings.land]) ? s.settings.land : 'NL';
    const entry = {
      id: crypto.randomBytes(4).toString('hex'),
      name, func: vac.func, contact,
      note: String(b.note || '').trim().slice(0, 400),
      viaRTF: true, rtf: { code: String(b.code).toUpperCase(), profielId: sess.p.id },
      // net als een ledenrij: zonder vacatureId las de werkgever de herkomst
      // af aan het ontbrekende veld (kern/werk.js, werkgeverSollicitatie)
      vacatureId: vac.id,
      cv: {
        headline: String(cv.headline || '').slice(0, 80),
        experience: (Array.isArray(cv.experience) ? cv.experience : []).slice(0, 12).map(x => String(x).slice(0, 120)),
        skills: (Array.isArray(cv.skills) ? cv.skills : []).slice(0, 15).map(x => String(x).slice(0, 40)),
        languages: (Array.isArray(cv.languages) ? cv.languages : []).slice(0, 8).map(x => String(x).slice(0, 30)),
        about: String(cv.about || '').slice(0, 400)
      },
      status: 'nieuw', at: new Date().toISOString()
    };
    const erbij = sollicitatieErbij(werving.sollicitatiesVan(s.code), entry);
    if (erbij.error) return res.status(erbij.status).json({ error: erbij.error });
    werving.zetSollicitaties(s.code, erbij.lijst);
    // verwijzing bij het gezin, voor "Mijn sollicitaties" met live status
    rtf.bewaarSollicitatie(b.code, sess.p.id, { appId: entry.id, supplierCode: s.code, vacatureId: vac.id, func: vac.func, bedrijf: s.name, land: landCode, landNaam: LANDEN[landCode].naam });
    const deckMatch = werving.talent().find(x =>
      x.vacatureId === vac.id && x.rtf && x.rtf.code === String(b.code).toUpperCase() && x.rtf.profielId === sess.p.id);
    if (deckMatch) { deckMatch.status = 'traject'; deckMatch.applicationId = entry.id; deckMatch.beslistAt = klokDatum().toISOString(); }
    save();
    // De melding aan het bedrijf is identiek aan die van een gewoon RTG-lid: de
    // foundation-herkomst blijft onzichtbaar voor de werkgever.
    notifySupplier(s.code, { icon: 'werk', title: 'Sollicitatie via RTG', body: name + ' (RTG-lid) solliciteert als ' + vac.func + ', met cv.', beperkt: 'werving' });
    sseToSupplier(s.code, 'sync', { scope: 'team' }, { staffId: null }); // werving: alleen de managers
    sseToOffice('sync', { scope: 'team' });
    res.json({ ok: true });
  });

  /* Terugtrekken: alleen het profiel dat zelf solliciteerde. De werkgever leest niets
     over de herkomst (zie hierboven). */
  app.post('/api/rtf/solliciteer/intrek', (req, res) => {
    const b = req.body || {}, sess = rtf.verifieerProfiel(b.code, b.token);
    if (!sess) return res.status(403).json({ error: 'Log opnieuw in bij je gezin.' });
    for (const [code, lijst] of Object.entries(werving.alleSollicitaties())) {
      const a = lijst.find(x => x.id === String(b.id || '') && x.rtf && x.rtf.code === String(b.code).toUpperCase() && x.rtf.profielId === sess.p.id);
      if (!a) continue;
      const r = sollicitatieTerug(a, klokDatum().toISOString());
      if (r.error) return res.status(r.status).json({ error: r.error });
      save();
      notifySupplier(code, { icon: 'werk', title: 'Sollicitatie ingetrokken', body: 'Een kandidaat voor ' + a.func + ' heeft zich teruggetrokken.', beperkt: 'werving' });
      sseToSupplier(code, 'sync', { scope: 'team' }, { staffId: null });
      return res.json({ ok: true });
    }
    res.status(404).json({ error: 'Deze sollicitatie staat niet op je naam.' });
  });

};
