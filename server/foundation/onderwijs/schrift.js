/* Onderwijs (deelmodule): het schrift: opslaan en teruglezen per leerling,
   opgaven maken en inleveren, de agenda, de AI-bijleshulp met handmatige terugval,
   de dagtip en de reis-aanvraag/voordracht. Krijgt de gedeelde context een
   keer bij het opstarten vanuit foundation/onderwijs.js. */
module.exports = (octx) => {
  const { router, F, save, nu, rid, schoon, anthropic, SYSTEM, TIPS,
    teVaak, misluktePoging, ipVan, stuur, presentie, lesVan, docentCheck, leerlingVan } = octx;
  const { isAiVrij } = require('../../lib/ai-vrij');
  const { handmatigeLesBijles } = require('./handmatige-bijles');
  /* ---------- het schrift ---------- */
  router.post('/schrift/opslaan', (req, res) => {
    const les = lesVan(req, res); if (!les) return;
    const l = leerlingVan(les, req, res); if (!l) return;
    const pages = Array.isArray(req.body.pages) ? req.body.pages.slice(0, 60) : [];
    l.schrift.pages = pages.map(p => {
      if (p && p.type === 'tekst') return { type: 'tekst', titel: schoon(p.titel, 80), inhoud: schoon(p.inhoud, 20000) };
      if (p && p.type === 'foto' && typeof p.data === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(p.data) && p.data.length < 3e6)
        return { type: 'foto', titel: schoon(p.titel, 80), data: p.data };
      return { type: 'tekening', titel: schoon((p && p.titel) || '', 80), strokes: Array.isArray(p && p.strokes) ? p.strokes.slice(0, 6000) : [] };
    });
    l.schrift.updatedAt = nu(); save();
    res.json({ ok: true }); presentie(les.id);
  });
  /* Via lesVan(): zie de uitleg boven /les/:code in ./les.js. Het schrift van
     een leerling is de gevoeligste van de drie leesroutes. */
  router.get('/schrift/:code', (req, res) => {
    const les = lesVan(req, res); if (!les) return;
    const l = leerlingVan(les, req, res); if (!l) return;
    res.json({ schrift: l.schrift });
  });
  router.get('/schrift/:code/:studentId', (req, res) => {
    const les = lesVan(req, res); if (!les) return;
    if (!docentCheck(les, req, res)) return;
    const l = Object.prototype.hasOwnProperty.call(les.leerlingen, req.params.studentId) ? les.leerlingen[req.params.studentId] : null;
    if (!l) return res.status(404).json({ error: 'Leerling niet gevonden.' });
    res.json({ naam: l.naam, schrift: l.schrift });
  });

  /* ---------- opgaven ---------- */
  router.post('/opgave', (req, res) => {
    const les = lesVan(req, res); if (!les) return; if (!docentCheck(les, req, res)) return;
    const tekst = schoon(req.body.tekst, 600);
    if (!tekst) return res.status(400).json({ error: 'Schrijf de opgave.' });
    // een herhaalsleutel per opgave: dezelfde sleutel is dezelfde opgave, ook na een herstart
    const idem = typeof req.body.idem === 'string' && req.body.idem ? req.body.idem.slice(0, 80) : null;
    const al = idem && les.opgaven.find(x => x.idem === idem);
    if (al) return al.tekst === tekst ? res.json({ ok: true, herhaald: true, opgave: { id: al.id, tekst: al.tekst, at: al.at } })
      : res.status(409).json({ error: 'Deze herhaalsleutel hoort bij een andere opgave.' });
    const o = { id: rid(3), tekst, at: nu(), inzendingen: {}, idem };
    les.opgaven.push(o); save();
    stuur(les.id, 'opgave', { id: o.id, tekst: o.tekst, at: o.at }, c => c.role === 'leerling');
    res.json({ ok: true, opgave: { id: o.id, tekst: o.tekst, at: o.at } });
  });
  router.post('/opgave/inleveren', (req, res) => {
    const les = lesVan(req, res); if (!les) return;
    const l = leerlingVan(les, req, res); if (!l) return;
    const o = (les.opgaven || []).find(x => x.id === req.body.opgaveId);
    if (!o) return res.status(404).json({ error: 'Opgave niet gevonden.' });
    o.inzendingen[l.studentId] = { naam: l.naam, antwoord: schoon(req.body.antwoord, 20000), at: nu() }; save();
    stuur(les.id, 'inzending', { opgaveId: o.id, studentId: l.studentId, naam: l.naam }, c => c.role === 'docent');
    presentie(les.id); res.json({ ok: true });
  });
  router.get('/opgaven/:code', (req, res) => {
    const les = lesVan(req, res); if (!les) return;
    if (!docentCheck(les, req, res)) return;
    res.json({ opgaven: les.opgaven });
  });

  /* ---------- agenda ---------- */
  router.post('/agenda', (req, res) => {
    const les = lesVan(req, res); if (!les) return; if (!docentCheck(les, req, res)) return;
    const item = { id: rid(3), tekst: schoon(req.body.tekst, 200), datum: schoon(req.body.datum, 20), at: nu() };
    if (!item.tekst) return res.status(400).json({ error: 'Vul het agendapunt in.' });
    item.idem = typeof req.body.idem === 'string' && req.body.idem ? req.body.idem.slice(0, 80) : null;
    const al = item.idem && les.agenda.find(a => a.idem === item.idem);
    if (al) return al.tekst === item.tekst ? res.json({ ok: true, herhaald: true, agenda: les.agenda })
      : res.status(409).json({ error: 'Deze herhaalsleutel hoort bij een ander agendapunt.' });
    les.agenda.unshift(item); les.agenda = les.agenda.slice(0, 60); save();
    stuur(les.id, 'agenda', { agenda: les.agenda }, c => c.role === 'leerling');
    res.json({ ok: true, agenda: les.agenda });
  });
  router.post('/agenda/verwijder', (req, res) => {
    const les = lesVan(req, res); if (!les) return; if (!docentCheck(les, req, res)) return;
    les.agenda = (les.agenda || []).filter(a => a.id !== req.body.itemId); save();
    stuur(les.id, 'agenda', { agenda: les.agenda }, c => c.role === 'leerling');
    res.json({ ok: true, agenda: les.agenda });
  });

  /* ---------- AI-bijles (de gekozen buddy) + tips ----------
     kiesBuddy/leeftijdInstr komen uit de gezinslaag en staan op de context;
     die staan er altijd voordat de eerste aanvraag binnenkomt. */
  router.post('/ai', async (req, res) => {
    /* lesVan() laat alleen een geldige leraar- of leerlingsleutel van DEZE les door. */
    const les = lesVan(req, res); if (!les) return;
    if (isAiVrij() || !anthropic) return res.json(handmatigeLesBijles());
    const clean = (Array.isArray(req.body.messages) ? req.body.messages : [])
      .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map(m => ({ role: m.role, content: m.content.slice(0, 1500) })).slice(-10);
    while (clean.length && clean[0].role !== 'user') clean.shift();
    if (!clean.length) return res.json({ text: 'Stel je vraag maar, dan denk ik met je mee.' });
    try {
      const bb = octx.kiesBuddy(req.body.buddy);
      const r = await anthropic.messages.create({ model: 'claude-opus-4-8', max_tokens: 400, system: 'Je heet ' + bb.naam + ' en bent ' + bb.wie + '. ' + SYSTEM + octx.leeftijdInstr(req.body.groep), messages: clean });
      const text = (r.content || []).map(b => b.text || '').join('').trim();
      res.json(text ? { text: text, ai: true, modus: 'ai' } : handmatigeLesBijles());
    } catch (e) { res.json(handmatigeLesBijles()); }
  });
  router.get('/tip', (req, res) => {
    const dag = Math.floor(Date.now() / 86400000);
    res.json({ tip: TIPS[dag % TIPS.length], nog: TIPS[Math.floor(Math.random() * TIPS.length)] });
  });

  /* ---------- op reis met de foundation: aanvraag of voordracht ---------- */
  /* EEN REM, EN HIER IS DE SCHADE ANDERS DAN ELDERS. Deze lijst is AFGEKAPT op
     duizend (`slice(0, 1000)` hieronder) en nieuwe aanvragen komen er vooraan in.
     Wie hem duizend keer volschrijft, duwt de echte aanvragen er dus achteraan
     uit -- en dat zijn precies de gezinnen waarvoor de RTFoundation bestaat. Een
     open schrijfroute zonder rem is hier geen ongemak maar het wissen van
     hulpvragen.

     ZES PER UUR PER ADRES. Een gezin dient er een in, hooguit twee. Een
     schoolmaatschappelijk werker die er een paar op een middag voordraagt, past
     daar nog in; duizend volschrijven kost bij deze grens ruim honderdzestig
     uur. Twee takken zetten hier los van elkaar een rem (zes en tien); de
     strengste is gehouden, en test/foundation-reisrem.test.js legt hem vast.

     Gevonden door scripts/handlerwacht.js: van de 612 routes zonder
     bewakerslaag was dit er een van acht die geen enkele controle deed, en de
     enige daarvan die geen deur is. Dezelfde rem als /gezin/maak hiernaast
     (foundation/gezin.js): een teller per IP-adres. */
  router.post('/reis/aanvraag', (req, res) => {
    const bak = 'reisaanvraag:' + ipVan(req);
    if (teVaak(res, bak)) return;
    misluktePoging(bak, 6, 60);
    const a = {
      id: rid(4),
      soort: req.body.soort === 'voordracht' ? 'voordracht' : 'aanvraag',
      naam: schoon(req.body.naam, 60),
      contact: schoon(req.body.contact, 90),
      gezin: schoon(req.body.gezin, 300),
      waarom: schoon(req.body.waarom, 1500),
      at: nu(), status: 'nieuw'
    };
    if (!a.naam || !a.contact) return res.status(400).json({ error: 'Vul je naam in en hoe we contact kunnen opnemen (telefoon of e-mail).' });
    if (!a.waarom) return res.status(400).json({ error: 'Vertel kort waarom; dat helpt de foundation echt.' });
    if (!F().reisAanvragen) F().reisAanvragen = [];
    F().reisAanvragen.unshift(a);
    F().reisAanvragen = F().reisAanvragen.slice(0, 1000);
    save();
    res.json({ ok: true });
  });
};
