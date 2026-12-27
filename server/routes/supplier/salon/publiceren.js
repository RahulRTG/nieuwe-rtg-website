/* Salon (deelmodule): publiceren: een post plaatsen, aanbiedingen met
   claimcodes (maken en verzilveren) en polls. Kan alleen met een compleet
   Salon-profiel (eisSalonProfiel komt mee vanuit routes/supplier/salon.js). */
module.exports = (kern, eisSalonProfiel) => {
  const { app, broadcastSync, db, express, talen, logActivity, salonNaarVolgers, save, schoon, sseToOffice, supplierAuth, media } = kern;
  const { salon } = kern.salonZaak;
  const LENGTE = 600;

  /* Eén tekstgrens voor de directe deur en de voorcontrole van de balie.
     Deze lezing schrijft niets; de volledige tekst wordt geplaatst of geweigerd. */
  function toetsTekst(text) {
    const tekst = String(text || '').trim();
    if (!tekst) return { error: 'Schrijf eerst een tekst.', status: 400 };
    if (tekst.length > LENGTE) return { error: 'Een Salon-post mag maximaal ' + LENGTE + ' tekens bevatten. Pas de tekst aan.', status: 422 };
    return null;
  }

  /* EEN POST PLAATSEN NAMENS DE ZAAK, op een plek. Twee deuren komen hier uit:
     /api/supplier/salon/post (de manager schrijft zelf) en de marketingbalie
     (de manager keurt een voorstel goed, ../marketing-uitgangen.js). Beide doen
     precies hetzelfde: dezelfde lengte, hetzelfde venster, dezelfde melding aan
     de volgers. Of de zaak MAG publiceren staat in ../salon.js (klaar); wie er
     publiceert (de manager) bewaakt de aanroeper. */
  function plaats(supplier, actor, { text, photo, lang } = {}) {
    const nee = toetsTekst(text);
    if (nee) return nee;
    const tekst = String(text || '').trim();
    const post = {
      id: Date.now(),
      author: supplier.name, tier: 'partner', partner: true, partnerCode: supplier.code,
      place: supplier.city, visual: null, photo: photo || null,
      text: tekst, lang: talen.taalVan(lang), momentType: 'moment', publiek: 'iedereen',
      at: new Date().toISOString(),
      baseLikes: 0, likedBy: {}, comments: []
    };
    db.data.posts.unshift(post);
    salon.kap();   // het venster: een grens, op een plek (kern/salon)
    save();
    logActivity(supplier.code, actor, 'publiceerde op De Salon');
    salonNaarVolgers(supplier, tekst);
    broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
    sseToOffice('sync', { scope: 'salon' });
    return { ok: true, postId: post.id };
  }


app.post('/api/supplier/salon/post', express.json({ limit: '6mb' }), supplierAuth, async (req, res) => {
  /* Publiceren namens de zaak is management-werk, net als de vijf andere
     Salon-routes (deal, poll, bio, folder, stats). Deze was de enige zonder die
     poort en tegelijk de zwaarste: 600 tekens vrije tekst plus een foto, onder
     de naam van de zaak, naar alle volgers. eisSalonProfiel controleert of de
     Salon aan staat en het profiel compleet is -- niet WIE er publiceert. */
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  if (!eisSalonProfiel(req, res)) return;
  const nee = toetsTekst(req.body.text);
  if (nee) return res.status(nee.status).json({ error: nee.error });
  let photo = null;
  const pi = parseInt(req.body.photoIndex, 10);
  // Een bestaande pagina-foto is al een /media-verwijzing; een nieuwe upload
  // bewaren we in de mediastore en verwijzen we naar (nooit base64 in db.data).
  if (Number.isInteger(pi) && req.supplier.photos && req.supplier.photos[pi]) photo = req.supplier.photos[pi];
  else if (typeof req.body.image === 'string') photo = await media.bewaarPubliek(req.body.image, 1.5 * 1024 * 1024);
  const r = plaats(req.supplier, req.actor, { text: req.body.text, photo, lang: req.body.lang });
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  res.json({ ok: true, postId: r.postId });
});

const publiceerOffer = (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  if (!eisSalonProfiel(req, res)) return;
  const titel = schoon(req.body.titel, 80);
  const text = schoon(req.body.text, 400);
  if (!titel || !text) return res.status(400).json({ error: 'Geef de aanbieding een titel en een tekst.' });
  const geldigTot = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.geldigTot || '')) ? req.body.geldigTot : null;
  const capaciteitRuw = Number(req.body.capaciteit);
  const capaciteit = Number.isInteger(capaciteitRuw) && capaciteitRuw > 0 && capaciteitRuw <= 100000
    ? capaciteitRuw : null;
  const actie = schoon(req.body.actie, 40) || 'Bekijk aanbod';
  const post = {
    id: Date.now(),
    author: req.supplier.name, tier: 'partner', partner: true, partnerCode: req.supplier.code,
    place: req.supplier.city, visual: null, photo: null,
    text, lang: talen.taalVan(req.body.lang), at: new Date().toISOString(),
    momentType: 'offer', publiek: 'iedereen', baseLikes: 0, likedBy: {}, comments: [],
    /* `deal` blijft staan voor oudere schermen en claimcodes; `offer` is de
       gedeelde sociale vorm die Saloon en LivingOS lezen. */
    deal: { titel, geldigTot, claims: [] },
    offer: { titel, geldigTot, capaciteit, actie }
  };
  db.data.posts.unshift(post);
  salon.kap();   // het venster: een grens, op een plek (kern/salon)
  save();
  logActivity(req.supplier.code, req.actor, 'zette een aanbieding op De Salon: "' + titel + '"');
  salonNaarVolgers(req.supplier, '' + titel);
  broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
  res.json({ ok: true, postId: post.id, offer: salon.publiek(post, null).offer });
};

app.post('/api/supplier/salon/deal', supplierAuth, publiceerOffer);

app.post('/api/supplier/salon/poll', supplierAuth, (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  if (!eisSalonProfiel(req, res)) return;
  const vraag = schoon(req.body.vraag, 140);
  const opties = (Array.isArray(req.body.opties) ? req.body.opties : []).map(o => schoon(o, 60)).filter(Boolean).slice(0, 4);
  if (!vraag || opties.length < 2) return res.status(400).json({ error: 'Geef een vraag en minstens twee opties.' });
  const post = {
    id: Date.now(),
    author: req.supplier.name, tier: 'partner', partner: true, partnerCode: req.supplier.code,
    place: req.supplier.city, visual: null, photo: null,
    text: vraag, lang: talen.taalVan(req.body.lang), at: new Date().toISOString(),
    momentType: 'question', publiek: 'iedereen', baseLikes: 0, likedBy: {}, comments: [],
    poll: { vraag, opties: opties.map(t2 => ({ tekst: t2, stemmen: [] })) }
  };
  db.data.posts.unshift(post);
  salon.kap();   // het venster: een grens, op een plek (kern/salon)
  save();
  logActivity(req.supplier.code, req.actor, 'zette een poll op De Salon');
  salonNaarVolgers(req.supplier, '' + vraag);
  broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
  res.json({ ok: true, postId: post.id });
});

  /* VOOR DE MARKETINGBALIE (../marketing-studio.js), hier omdat dit de deur naar
     de Salon-posts en de PR-klok is:
     - `posts` leest; `geplandVan` leest de geplande campagnes van de zaak;
     - `planPost` zet een goedgekeurde post op de PR-klok van ../prplus.js, die
       hem op zijn moment plaatst (dezelfde vorm als /api/supplier/pr/plan);
     - `antwoordOnder` zet het antwoord van de zaak onder een reactie die de
       aanroeper aanwijst (`vind`), als de zaak daar nog niet antwoordde. */
  const posts = () => (Array.isArray(db.data.posts) ? db.data.posts : []);
  const geplandVan = (code) => (db.data.campagnes && db.data.campagnes[code]) || [];
  function planPost(supplier, actor, { text, photo, op, balie }) {
    const nee = toetsTekst(text);
    if (nee) return nee;
    if (!db.data.campagnes) db.data.campagnes = {};
    const lijst = (db.data.campagnes[supplier.code] = db.data.campagnes[supplier.code] || []);
    if (lijst.filter((c) => c.status === 'gepland').length >= 20) return { error: 'er staan al 20 Salon-posts gepland' };
    lijst.push({ id: require('crypto').randomBytes(4).toString('hex'), soort: 'post', tekst: String(text || '').trim(),
      titel: null, geldigTot: null, photoIndex: null, photo: photo || null, publiceerOp: op, status: 'gepland',
      door: (actor && actor.name) || 'manager', at: new Date().toISOString(), balie: balie || null });
    save();
    logActivity(supplier.code, actor, 'plande via de marketingbalie een Salon-post voor ' + op.slice(0, 16).replace('T', ' '));
    return { ok: true };
  }
  function antwoordOnder(supplier, postId, vind, tekst, sleutel) {
    const p = posts().find((x) => x.partnerCode === supplier.code && String(x.id) === String(postId));
    const lijst = (p && Array.isArray(p.comments)) ? p.comments : [];
    const c = lijst.find((x) => !x.zaak && vind(x));
    if (!c) return { error: 'de reactie staat er niet meer' };
    if (lijst.some((x) => x.zaak === supplier.code && x.antwoordOp === sleutel)) return { error: 'de zaak heeft hier al op geantwoord' };
    let id = Date.now();
    while (lijst.some((x) => x.id === id)) id++;
    // `op` nest het antwoord onder de reactie; een oude reactie zonder id krijgt het eronder als gewone reactie
    lijst.push({ id, who: supplier.name, zaak: supplier.code, tier: 'partner', text: tekst, lang: 'nl',
      at: new Date().toISOString(), op: c.id != null ? c.id : null, antwoordOp: sleutel, noemt: [] });
    save();
    return { ok: true, reactie: c };
  }

  return { plaats, toetsTekst, posts, geplandVan, planPost, antwoordOnder };
};
