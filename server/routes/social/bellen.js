/* Leden-belsignalering: doorgeven tussen verbonden, niet-geblokkeerde leden.
   Geen eigen gespreksregister of transcript. Uit leden.js op de 10 kB-naad. */
module.exports = (kern) => {
  const { app, auth, geenGast, liveCodename, sseToCustomer, notify } = kern;
  const { isGeblokkeerd, connectieTussen, verbActief, belSpoor } = kern.sociaalRoutes;
  app.post('/api/member/call', auth, (req, res) => {
    if (geenGast(req, res)) return;
    const ander = String(req.body.toKey || '');
    if (isGeblokkeerd(req.session.key, ander)) return res.status(403).json({ error: 'Dit contact is niet beschikbaar.' });
    if (!verbActief(connectieTussen(req.session.key, ander))) return res.status(403).json({ error: 'Je bent nog niet verbonden met deze codenaam.' });
    const kind = String(req.body.kind || '');
    if (!['ring', 'accept', 'offer', 'answer', 'ice', 'hangup', 'decline', 'busy', 'tekst'].includes(kind))
      return res.status(400).json({ error: 'Onbekend signaal.' });
    let payload = req.body.payload || null;
    if (kind === 'tekst') {
      // Alleen Meelezen begrenzen; een SDP/ICE-payload is geen tekstregel.
      if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
          typeof payload.r !== 'string' || payload.r.length > 400 || !payload.r.trim())
        return res.status(400).json({ error: 'Een meeleesregel moet 1 tot 400 tekens bevatten.' });
      payload = { r: payload.r.replace(/\s+/g, ' ').trim() };
    }
    sseToCustomer(ander, 'call', {
      kind, from: req.session.key, codename: liveCodename(req.session),
      video: !!req.body.video, payload
    }, { vluchtig: kind === 'tekst' });
    const gemist = belSpoor(req.session.key, ander, kind);
    if (gemist) notify(gemist.naar, gemist.note);
    res.json({ ok: true });
  });
};
