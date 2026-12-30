/* Domein "rtfschool": de School-Bibliotheek (de eigen lessen van RTG) en Samen
   voor de gezinsapps. Achter de gezinscode + het profieltoken; de
   leeftijdsgroep van het profiel is de poort. Gasten kijken mee in de
   bibliotheek maar bewaren niets, en doen niet mee met Samen. */
'use strict';

const { isAiVrij } = require('../lib/ai-vrij');
const { eenTel } = require('../db/terugdraaien');   // een verzoek telt een keer, ook als de server het zelf opnieuw begint
const { handmatigeRahulVraag } = require('./rtfschool-handmatig');

module.exports = (kern) => {
  const { app, rtf, samenRtf, tooManyTries, noteFailedTry, loginFails } = kern;
  const { schoolbieb, beroepenbieb } = kern.leerSchoolbieb;

  function profiel(req, res) {
    const body = req.body || {};
    const sess = rtf.verifieerProfiel(body.code, body.token);
    if (!sess) { res.status(403).json({ error: 'Log opnieuw in bij je gezin.' }); return null; }
    sess.groep = sess.groep || (sess.kind ? 'kind' : 'volw');
    return sess;
  }
  const stuur = (res, r) => r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r);

  /* ---- de School-Bibliotheek ---- */
  app.post('/api/rtf/school', (req, res) => {
    const s = profiel(req, res); if (!s) return;
    /* Oefenen kan alleen wie een leerpaspoort heeft: een leerlingprofiel met een
       bevestigde leeftijd. Een ouder leest de les hier. */
    const pas = rtf.leerlingPassen(s);
    res.json(Object.assign(schoolbieb.overzicht(s.groep), { bewaren: !s.gast, oefenen: !!(pas && pas.leerling && pas.leeftijdBevestigd) }));
  });
  app.post('/api/rtf/school/catalogus', (req, res) => {
    const s = profiel(req, res); if (!s) return;
    res.json(schoolbieb.catalogus(s.groep, req.body || {}));
  });
  app.post('/api/rtf/school/installeer', (req, res) => {
    const s = profiel(req, res); if (!s) return;
    if (s.gast) return res.status(403).json({ error: 'Als oppas of familielid kijk je mee; lessen bewaren doet het gezin zelf.' });
    stuur(res, schoolbieb.installeer(s.handle, s.groep, req.body.id));
  });
  app.post('/api/rtf/school/weg', (req, res) => {
    const s = profiel(req, res); if (!s) return;
    if (s.gast) return res.status(403).json({ error: 'Als oppas of familielid kijk je mee; lessen bewaren doet het gezin zelf.' });
    stuur(res, schoolbieb.verwijder(s.handle, req.body.id));
  });
  app.post('/api/rtf/school/mijn', (req, res) => {
    const s = profiel(req, res); if (!s) return;
    res.json({ apps: schoolbieb.mijnApps(s.handle) });
  });

  /* ---- de Beroepen-Bibliotheek: per beroep een les uit het vak, altijd gratis.
     Iedereen in het gezin mag kijken; bewaren doet het gezin zelf (geen gasten).
     Bij elk beroep staan de schoollessen die dit profiel al mag zien. ---- */
  const metLessen = (s, lijst) => lijst.map(b => Object.assign({}, b, { doelen: schoolbieb.koppel(s.groep, b.doelen) }));
  app.post('/api/rtf/beroepen', (req, res) => {
    const s = profiel(req, res); if (!s) return;
    res.json(Object.assign(beroepenbieb.overzicht(), { bewaren: !s.gast }));
  });
  app.post('/api/rtf/beroepen/catalogus', (req, res) => {
    const s = profiel(req, res); if (!s) return;
    const r = beroepenbieb.catalogus(String(req.body.wereld || ''), req.body || {});
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    res.json(Object.assign(r, { items: metLessen(s, r.items) }));
  });
  app.post('/api/rtf/beroepen/installeer', (req, res) => {
    const s = profiel(req, res); if (!s) return;
    if (s.gast) return res.status(403).json({ error: 'Als oppas of familielid kijk je mee; beroepen bewaren doet het gezin zelf.' });
    stuur(res, beroepenbieb.installeer(s.handle, req.body.id));
  });
  app.post('/api/rtf/beroepen/weg', (req, res) => {
    const s = profiel(req, res); if (!s) return;
    if (s.gast) return res.status(403).json({ error: 'Als oppas of familielid kijk je mee; beroepen bewaren doet het gezin zelf.' });
    stuur(res, beroepenbieb.verwijder(s.handle, req.body.id));
  });
  app.post('/api/rtf/beroepen/mijn', (req, res) => {
    const s = profiel(req, res); if (!s) return;
    res.json({ apps: metLessen(s, beroepenbieb.mijnApps(s.handle)) });
  });

  /* ---- Samen door de gezinsapps ---- */
  const samenSess = (req, res) => {
    const s = profiel(req, res); if (!s) return null;
    if (s.gast) { res.status(403).json({ error: 'Samen is voor het gezin en vrienden; als gast kijk je gewoon mee over de schouder.' }); return null; }
    return s;
  };
  const idem = req => String(((req.body || {}).idem ||
    (req.get && req.get('idempotency-key')) || '')).slice(0, 200);
  const status = r => Number.isInteger(r && r.status) && r.status >= 100 &&
    r.status <= 599 ? r.status : 200;
  const handel = async (res, werk) => {
    try {
      const r = await Promise.resolve(werk());
      return res.status(status(r)).json(r && r.error ? { error: r.error } : r);
    } catch (e) {
      /* Het foutobject kan de aangeboden bearer bevatten. Log alleen de route,
         nooit invoer of exceptiontekst. */
      console.error('[rtf-samen] veilige verwerking mislukt');
      return res.status(503).json({ error: 'Samen kon niet veilig worden verwerkt.' });
    }
  };
  app.post('/api/rtf/samen/maak', async (req, res) => {
    const s = samenSess(req, res); if (!s) return;
    await handel(res, () => samenRtf.maak(s, idem(req)));
  });
  app.post('/api/rtf/samen/mee', async (req, res) => {
    const s = samenSess(req, res); if (!s) return;
    const bucket = 'rtf-samen-code:' + req.ip;
    if (tooManyTries && tooManyTries(res, bucket)) return;
    let r;
    try { r = await Promise.resolve(samenRtf.doeMee(s, (req.body || {}).deelcode)); }
    catch (e) {
      console.error('[rtf-samen] veilige verwerking mislukt');
      return res.status(503).json({ error: 'Samen kon niet veilig worden verwerkt.' });
    }
    if (r && r.error && r.status !== 503 && noteFailedTry)
      noteFailedTry(bucket, req.ip);
    else if (r && !r.error && loginFails) loginFails.delete(bucket);
    return res.status(status(r)).json(r && r.error ? { error: r.error } : r);
  });
  app.post('/api/rtf/samen/code', async (req, res) => {
    const s = samenSess(req, res); if (!s) return;
    await handel(res, () => samenRtf.roteer(s, (req.body || {}).id, idem(req)));
  });
  app.post('/api/rtf/samen/zet', async (req, res) => {
    const s = samenSess(req, res); if (!s) return; const b = req.body || {};
    await handel(res, () => samenRtf.zet(s, b.id, b.pad, b.titel, idem(req)));
  });
  app.post('/api/rtf/samen/chat', async (req, res) => {
    const s = samenSess(req, res); if (!s) return; const b = req.body || {};
    await handel(res, () => samenRtf.chat(s, b.id, b.tekst, idem(req)));
  });
  app.post('/api/rtf/samen/weg', async (req, res) => {
    const s = samenSess(req, res); if (!s) return;
    await handel(res, () => samenRtf.weg(s, (req.body || {}).id));
  });
  app.post('/api/rtf/samen/sluit', async (req, res) => {
    const s = samenSess(req, res); if (!s) return;
    await handel(res, () => samenRtf.sluit(s, (req.body || {}).id));
  });
  app.post('/api/rtf/samen/staat', async (req, res) => {
    const s = samenSess(req, res); if (!s) return;
    await handel(res, () => samenRtf.staat(s, (req.body || {}).id));
  });

  /* ---- Rahul voor het gezin: de kindveilige vraagbaak op elke RTF-pagina.
     Antwoordt op het niveau van de leeftijdsgroep, belooft nooit toegang of
     aankopen, en verwijst bij zware onderwerpen naar een vertrouwde grote.
     Zonder model is een vrije vraag geen nagebootst persoonlijk antwoord maar
     een zichtbare handmatige vervolgstap. ---- */
  const rahulTellers = new Map(); // handle -> [timestamps], simpele uurgrens
  const rahulMag = handle => eenTel(rahulTellers, handle, () => {
    const nu = Date.now(), rij = (rahulTellers.get(handle) || []).filter(t => nu - t < 3600000);
    if (rij.length >= 30) return false;
    rij.push(nu); rahulTellers.set(handle, rij);
    if (rahulTellers.size > 5000) rahulTellers.delete(rahulTellers.keys().next().value);
    return true;
  });
  app.post('/api/rtf/rahul', async (req, res) => {
    const s = profiel(req, res); if (!s) return;
    const q = String(req.body.q || '').trim().slice(0, 400);
    if (!q) return res.status(400).json({ error: 'Stel eerst een vraag.' });
    if (!rahulMag(s.handle)) return res.status(429).json({ error: 'Even pauze; over een uurtje kan Rahul weer verder met je.' });
    const { anthropic } = kern;
    if (isAiVrij() || !anthropic) return res.json(handmatigeRahulVraag(q));
    try {
      const r = await anthropic.messages.create({ model: 'claude-opus-4-8', max_tokens: 350,
        system: 'Je bent Rahul, de vriendelijke hulp in de RTFoundation-gezinsapp. Antwoord kort, warm en kindveilig. ' +
          'Regels: beloof nooit toegang, aankopen of afspraken; alles in de app is gratis. Bij zware onderwerpen (verdriet, pesten, onveilig thuis) ' +
          'wijs je liefdevol naar een vertrouwde volwassene en naar de Steun- of Veilig-pagina in de app. Geen medisch of juridisch advies. ' +
          (rtf.leeftijdInstr ? rtf.leeftijdInstr(s.groep || 'kind') : ''),
        messages: [{ role: 'user', content: q }] });
      const uit = (r.content || []).map(b => b.text || '').join('').trim();
      if (uit) return res.json({ antwoord: uit, ai: true, modus: 'model', persoonlijkAntwoord: true });
    } catch (e) { /* Een mislukte modelroute wordt evenmin als antwoord nagebootst. */ }
    res.json(handmatigeRahulVraag(q));
  });
};
