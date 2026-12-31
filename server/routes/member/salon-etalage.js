/* Partneretalage en volgen vanuit De Salon. Houdt ledenzichtbaarheid,
   codegebonden claims en de bestaande contactlijn bij elkaar. */
const { toon } = require('../../media/toegang');
module.exports = (kern, { typeVanPartner, postsVanPartner, promoFotos }) => {
  const { toonProducten } = kern.salonLid.salon;
  const { app, auth, save, broadcastSync, findSupplier, salonZichtbaar, zorgContact, liveCodename } = kern;
  const { salonClaimcode } = kern.codebewijsLid;
  // Een echt contact met de partner opent de bestaande ledenchatlijn.
  const openLijnVoor = (s, session) => {
    if (!s || session.tier === 'guest') return;
    try { zorgContact(s, session.key, liveCodename(session), session.tier); } catch (e) {}
  };
  const openLijn = (s, req) => openLijnVoor(s, req.session);

  /* Beeld "Uit De Salon" voor de Website-maker: uitgelichte en partner-posts met
     een echte foto, plus het eigen RTG-campagnebeeld. De Salon levert het beeld. */
  app.post('/api/salon/promo', auth, (req, res) => {
    res.json({ fotos: promoFotos() });
  });

  app.post('/api/salon/volg', auth, (req, res) => {
    if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
    const s = findSupplier(req.body.code);
    if (!s) return res.status(404).json({ error: 'Partner niet gevonden.' });
    s.salon = s.salon || { bio: '', volgers: [], sinds: new Date().toISOString() };
    const i = s.salon.volgers.indexOf(req.session.key);
    if (i >= 0) s.salon.volgers.splice(i, 1);
    else { s.salon.volgers.push(req.session.key); openLijn(s, req); }
    save();
    broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
    res.json({ ok: true, volgIk: i < 0, volgers: s.salon.volgers.length });
  });

  /* De publieke Salon-etalage van een partner: bio, foto's, folders, aanbiedingen
     en polls op een plek. Hier leeft de marketing/producten, los van de leden-app. */
  app.post('/api/salon/profiel', auth, (req, res) => {
    const s = findSupplier(req.body.code);
    if (!s || !salonZichtbaar(s)) return res.status(404).json({ error: 'Partner niet gevonden.' });
    const key = req.session.key;
    openLijn(s, req); // vanaf nu geen vreemden meer: open lijn zodra je de Salon bekijkt
    const t = typeVanPartner(s);
    const eigen = postsVanPartner(s, req.session);
    const claimVan = p => p.deal ? salonClaimcode.vindVanLid(p, key) : null;
    const items = eigen.map(p => ({
      id: p.id, at: p.at || null, text: p.text, photo: toon(p.photo) || null,
      soort: p.folder ? 'folder' : p.deal ? 'deal' : p.poll ? 'poll' : 'post',
      likes: p.baseLikes + Object.keys(p.likedBy || {}).length,
      producten: toonProducten(p),
      folder: p.folder ? { titel: p.folder.titel, fotos: (p.folder.fotos || []).map(toon), items: p.folder.items || [] } : null,
      deal: p.deal ? { titel: p.deal.titel, geldigTot: p.deal.geldigTot || null,
        mijnClaim: salonClaimcode.publiek(p, claimVan(p)) } : null,
      poll: p.poll ? { vraag: p.poll.vraag, totaal: p.poll.opties.reduce((n, o) => n + o.stemmen.length, 0),
        opties: p.poll.opties.map(o => ({ tekst: o.tekst, stemmen: o.stemmen.length, mijn: o.stemmen.includes(key) })),
        gestemd: p.poll.opties.some(o => o.stemmen.includes(key)) } : null
    }));
    res.json({
      partner: {
        code: s.code, name: s.name, type: s.type, typeLabel: t.label, icon: t.icon, city: s.city,
        bio: (s.salon && s.salon.bio) || '', foto: (s.salon && s.salon.foto) || null,
        photos: (s.photos || []).slice(0, 8),
        volgers: (s.salon && s.salon.volgers.length) || 0, volgIk: !!(s.salon && s.salon.volgers.includes(key)),
        sinds: (s.salon && s.salon.sinds) || null,
        caps: t.caps || []
      },
      items
    });
  });

};
