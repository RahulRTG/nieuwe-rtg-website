/* Member-submodule: De Salon (het besloten sociale netwerk). Post-interactie
   (liken, reageren, privebericht) en de publieke partner-etalage (volgen,
   profiel, aanbieding claimen, poll stemmen). Alleen de routes; de helpers
   komen via het kern-object binnen. Gemount vanuit routes/member.js. */

module.exports = (kern) => {
  const { app, auth, db, save, broadcastSync, canEngage, engageError, registerContact, notify, talen, AUTHOR_TIER, PERSONAS } = kern;

  app.post('/api/like', auth, (req, res) => {
    const post = db.data.posts.find(p => p.id === Number(req.body.postId));
    if (!kern.salonLid.salon.magLezen(req.session, post)) return res.status(404).json({ error: 'Post niet gevonden.' });
    // Gratis gebruikers (zonder pas) bekijken de Salon, maar liken en reageren niet
    // bij particulieren. Berichten van partners mogen ze wel waarderen.
    if (req.session.tier === 'guest' && !post.partner)
      return res.status(403).json({ error: 'Zonder pas bekijk je de Salon, maar liken en reageren bij leden is voor leden. Solliciteren en betalen bij partners kan wel.' });
    if (req.body.liked) post.likedBy[req.session.key] = true;
    else delete post.likedBy[req.session.key];
    save();
    const likes = post.baseLikes + Object.keys(post.likedBy).length;
    // alle open Salon-schermen de nieuwe like-telling laten zien
    broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
    // de eigenaar van de post een notificatie geven (niet bij eigen like)
    const ownerTier = AUTHOR_TIER[post.author];
    if (req.body.liked && ownerTier && ownerTier !== req.session.tier) {
      notify(ownerTier, { icon: '♥', title: 'Nieuwe like', body: PERSONAS[req.session.tier].full + ' vindt uw post over ' + post.place + ' mooi.', scope: 'salon' });
    }
    res.json({ ok: true, likes });
  });

  app.post('/api/comment', auth, async (req, res) => {
    const post = db.data.posts.find(p => p.id === Number(req.body.postId));
    if (!kern.salonLid.salon.magLezen(req.session, post)) return res.status(404).json({ error: 'Post niet gevonden.' });
    if (!canEngage(req.session, post)) {
      return res.status(403).json({ error: engageError(req.session.tier) });
    }
    const text = String(req.body.text || '').trim().slice(0, 500);
    if (!text) return res.status(400).json({ error: 'Lege reactie.' });
    /* EEN HERHAALSLEUTEL PER REACTIE (19 oktober 2026): na een crash plaatste
       dezelfde tik de reactie twee keer. De sleutel staat gehasht op de reactie
       (met de afzender erin), dus hij overleeft een herstart en verraadt niemand. */
    const idem = typeof req.body.idem === 'string' && req.body.idem.trim() ? req.body.idem.trim().slice(0, 80) : null;
    const merk = idem && require('crypto').createHash('sha256').update(req.session.key + '|' + idem).digest('hex').slice(0, 32);
    const al = merk && post.comments.find(c => c.idem === merk);
    if (al && al.text !== text) return res.status(409).json({ error: 'Deze reactie is al met een andere tekst geplaatst.' });
    if (al) return res.json({ ok: true, herhaald: true, comment: { who: al.who, tier: al.tier, text: al.text, lang: al.lang } });
    /* Plaatsen gaat langs dezelfde regel als in De Salon zelf (kern/salon/reacties.js):
       de keuze van de maker geldt, de tekst wordt gekeurd, en de maker en wie genoemd is
       krijgen bericht. Deze route deed dat zelf en sloeg die keuze en dat bericht over. */
    let r;
    try { r = await kern.salonReacties.reageer(req.session, post.id, text, null, { max: 500, merk, lang: talen.taalVan(req.body.lang) }); }
    catch (e) { return res.status(400).json({ error: require('../../kern/util').veiligeFout(e) }); }
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    const comment = Object.assign({ lang: talen.taalVan(req.body.lang) }, r.reactie), who = comment.who;
    if (r.herhaald) return res.json({ ok: true, herhaald: true, comment });
    registerContact(req.session, post);
    save();
    // alle Salon-schermen tonen de nieuwe reactie live
    broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
    // een demo-auteur heeft geen sleutel en krijgt zijn bericht op zijn pas
    const ownerTier = !post.authorKey && AUTHOR_TIER[post.author];
    if (ownerTier && ownerTier !== req.session.tier) {
      notify(ownerTier, { icon: 'berichten', title: 'Nieuwe reactie', body: who + ': “' + text.slice(0, 80) + '”', scope: 'salon' });
    }
    res.json({ ok: true, comment });
  });

  app.post('/api/dm', auth, (req, res) => {
    const post = db.data.posts.find(p => p.id === Number(req.body.postId));
    if (!kern.salonLid.salon.magLezen(req.session, post)) return res.status(404).json({ error: 'Post niet gevonden.' });
    if (!canEngage(req.session, post)) {
      return res.status(403).json({ error: engageError(req.session.tier) });
    }
    const text = String(req.body.text || '').trim().slice(0, 1000);
    if (!text) return res.status(400).json({ error: 'Leeg bericht.' });
    // de 9+-poort geldt ook voor priveberichten in De Salon
    const keurD = require('../../kern/veilig').keur(text);
    if (!keurD.ok) return res.status(400).json({ error: keurD.reden });
    registerContact(req.session, post);
    const fromName = req.session.account ? req.session.account.codename : PERSONAS[req.session.tier].full;
    db.data.dms.push({
      from: fromName,
      fromTier: req.session.tier,
      to: post.author,
      text,
      lang: talen.taalVan(req.body.lang),
      at: new Date().toISOString()
    });
    save();
    // de ontvanger krijgt een notificatie/push van het privébericht
    const ownerTier = AUTHOR_TIER[post.author];
    if (ownerTier && ownerTier !== req.session.tier) {
      notify(ownerTier, { icon: 'berichten', title: 'Nieuw bericht in De Salon', body: fromName + ' stuurde u een bericht.', scope: 'salon' });
    }
    res.json({ ok: true });
  });

  require('./salon-etalage')(kern, {
    typeVanPartner: s => db.data.supplierTypes[s.type] || {},
    postsVanPartner: (s, session) => db.data.posts.filter(p => p.partnerCode === s.code && kern.salonLid.salon.magLezen(session, p)),
    promoFotos: () => require('../../kern/salonpromo').salonPromoFotos(db)
  });

  /* Claimcode-uitgifte, rotatie en intrekking hebben hun eigen transactionele
     routebestand. Zo blijft deze sociale route onder de omvanggrens en kan de
     bearerlevenscyclus niet tussen gewone Salon-mutaties verdwijnen. */
  require('./salon-claims')(kern);

  app.post('/api/salon/poll/stem', auth, (req, res) => {
    if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
    const p = db.data.posts.find(x => x.id === Number(req.body.postId));
    if (!kern.salonLid.salon.magLezen(req.session, p) || !p.poll) return res.status(404).json({ error: 'Poll niet gevonden.' });
    if (p.poll.opties.some(o => o.stemmen.includes(req.session.key))) return res.status(409).json({ error: 'U heeft al gestemd.' });
    const i = Number(req.body.optie);
    if (!p.poll.opties[i]) return res.status(400).json({ error: 'Onbekende optie.' });
    p.poll.opties[i].stemmen.push(req.session.key);
    save();
    broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
    res.json({ ok: true });
  });
};
