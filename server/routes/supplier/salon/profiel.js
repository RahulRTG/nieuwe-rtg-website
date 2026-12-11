/* Salon (deelmodule): het profiel: bio en profielfoto (altijd open), de
   profielstatus, folders (digitale brochures) en de statistieken. Krijgt
   de gedeelde kern en eisSalonProfiel een keer bij het opstarten vanuit
   routes/supplier/salon.js. */
module.exports = (kern, eisSalonProfiel) => {
  const { app, broadcastSync, db, express, talen, logActivity, salonNaarVolgers, save, schoon, sseToOffice, supplierAuth, media } = kern;
  const { salonProfielCompleet, salonItemsVan, salon } = kern.salonZaak;
  const { salonClaimcode } = kern.codebewijsZaak;
app.post('/api/supplier/salon/bio', express.json({ limit: '2mb' }), supplierAuth, async (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  const s = req.supplier;
  s.salon = s.salon || { bio: '', foto: null, volgers: [], sinds: new Date().toISOString() };
  if (req.body.bio != null) s.salon.bio = schoon(req.body.bio, 200);
  // een profielfoto (etalage-omslag) mag mee; leeg laten wist hem niet. De foto
  // gaat naar de mediastore; in db.data staat alleen de /media-URL.
  if (typeof req.body.foto === 'string' && req.body.foto.startsWith('data:image/')) {
    const ref = await media.bewaarPubliek(req.body.foto, 1.5 * 1024 * 1024);
    if (ref) s.salon.foto = ref;
  }
  save();
  logActivity(s.code, req.actor, 'werkte het Salon-profiel bij');
  res.json({ ok: true, salon: { bio: s.salon.bio, foto: s.salon.foto || null, volgers: s.salon.volgers.length }, compleet: salonProfielCompleet(s) });
});

// de verplichte Salon-status: is het profiel compleet en welke stappen resten nog
app.post('/api/supplier/salon/status', supplierAuth, (req, res) => {
  const s = req.supplier;
  const bio = ((s.salon && s.salon.bio) || '').trim();
  const heeftFoto = !!(s.salon && s.salon.foto) || (Array.isArray(s.photos) && s.photos.length > 0);
  const items = salonItemsVan(s.code);
  const stappen = [
    { id: 'bio', klaar: bio.length >= 15, tekst: 'Schrijf een bio (min. 15 tekens)' },
    { id: 'foto', klaar: heeftFoto, tekst: 'Voeg een profielfoto of bedrijfsfoto toe' },
    { id: 'item', klaar: items >= 1, tekst: 'Plaats uw eerste folder of bericht' }
  ];
  const gedaan = stappen.filter(x => x.klaar).length;
  res.json({
    compleet: salonProfielCompleet(s),               // vereist voor zichtbaarheid en publiceren
    zichtbaar: salonProfielCompleet(s),
    volledig: gedaan === stappen.length,             // ook de eerste folder geplaatst
    percentage: Math.round(gedaan / stappen.length * 100),
    stappen, items,
    bio: bio, foto: (s.salon && s.salon.foto) || null, volgers: (s.salon && s.salon.volgers.length) || 0
  });
});

// een folder (digitale brochure): titel + foto's + producten/hoogtepunten
app.post('/api/supplier/salon/folder', express.json({ limit: '8mb' }), supplierAuth, async (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  if (!eisSalonProfiel(req, res)) return;
  const titel = schoon(req.body.titel, 80);
  if (!titel) return res.status(400).json({ error: 'Geef de folder een titel.' });
  // elke folderfoto naar de mediastore; in db.data alleen de /media-URL's
  const fotos = [];
  for (const f of (Array.isArray(req.body.fotos) ? req.body.fotos : []).slice(0, 8)) {
    const ref = await media.bewaarPubliek(f, 1.5 * 1024 * 1024);
    if (ref) fotos.push(ref);
  }
  const items = (Array.isArray(req.body.items) ? req.body.items : []).slice(0, 30).map(it => ({
    naam: schoon(it.naam, 80), prijs: it.prijs != null && it.prijs !== '' ? Math.max(0, Number(it.prijs) || 0) : null, tekst: schoon(it.tekst, 120)
  })).filter(it => it.naam);
  if (!fotos.length && !items.length) return res.status(400).json({ error: 'Voeg minstens een foto of een product toe.' });
  const post = {
    id: Date.now(),
    author: req.supplier.name, tier: 'partner', partner: true, partnerCode: req.supplier.code,
    place: req.supplier.city, visual: null, photo: fotos[0] || null,
    text: schoon(req.body.tekst, 300) || titel, lang: talen.taalVan(req.body.lang),
    at: new Date().toISOString(), baseLikes: 0, likedBy: {}, comments: [],
    folder: { titel, fotos, items }
  };
  db.data.posts.unshift(post);
  salon.kap();   // het venster: een grens, op een plek (kern/salon)
  save();
  logActivity(req.supplier.code, req.actor, 'plaatste een folder op De Salon: "' + titel + '"');
  salonNaarVolgers(req.supplier, '' + titel);
  broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
  sseToOffice('sync', { scope: 'salon' });
  res.json({ ok: true, postId: post.id });
});

app.post('/api/supplier/salon/stats', supplierAuth, (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  const s = req.supplier;
  const eigen = db.data.posts.filter(p => p.partnerCode === s.code);
  const likes = eigen.reduce((n, p) => n + p.baseLikes + Object.keys(p.likedBy).length, 0);
  const reacties = eigen.reduce((n, p) => n + p.comments.length, 0);
  res.json({
    volgers: (s.salon && s.salon.volgers.length) || 0,
    bio: (s.salon && s.salon.bio) || '',
    posts: eigen.length, likes, reacties,
    deals: eigen.filter(p => p.deal).map(p => {
      const claims = Array.isArray(p.deal.claims) ? p.deal.claims : [];
      return {
      titel: p.deal.titel, geldigTot: p.deal.geldigTot,
      claims: claims.length,
      verzilverd: claims.filter(c =>
        salonClaimcode.publiek(p, c).status === 'verzilverd').length
      };
    }),
    polls: eigen.filter(p => p.poll).map(p => ({
      vraag: p.poll.vraag,
      opties: p.poll.opties.map(o => ({ tekst: o.tekst, stemmen: o.stemmen.length }))
    }))
  });
});
};
