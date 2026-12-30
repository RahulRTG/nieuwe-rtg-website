/* Salon (deelmodule): publiceren: een post plaatsen, aanbiedingen met
   claimcodes (maken en verzilveren) en polls. Kan alleen met een compleet
   Salon-profiel (eisSalonProfiel komt mee vanuit routes/supplier/salon.js). */
module.exports = (kern, eisSalonProfiel) => {
  const { app, broadcastSync, db, express, talen, logActivity, salonNaarVolgers, save, schoon, sseToOffice, supplierAuth, media } = kern;
  const { salon } = kern.salonZaak;
  const vorm = require('./postvorm');   // ook die van de PR-klok
  const { teLang } = vorm;

  /* EEN POST PLAATSEN NAMENS DE ZAAK, op een plek. Twee deuren komen hier uit:
     /api/supplier/salon/post (de manager schrijft zelf) en de marketingbalie
     (de manager keurt een voorstel goed, ../marketing-uitgangen.js). Beide doen
     precies hetzelfde: dezelfde lengte, hetzelfde venster, dezelfde melding aan
     de volgers. Of de zaak MAG publiceren staat in ../salon.js (klaar); wie er
     publiceert (de manager) bewaakt de aanroeper. `photoVan` is de naam van de
     zaak van wie de foto geleend is (kern/marketing/beeld.js). Een te lange tekst
     wordt geweigerd en niet afgeknipt (./postvorm.js). */
  function plaats(supplier, actor, { text, photo, photoVan, lang, producten } = {}) {
    const tekst = String(text || '').trim();
    if (!tekst) return { error: 'Schrijf eerst een tekst.', status: 400 };
    const nee = teLang(tekst);
    if (nee) return nee;
    const gekozen = salon.kiesProducten(supplier.code, producten);
    if (gekozen.error) return gekozen;
    const post = vorm.bericht(supplier, db.data.posts, { tekst, taal: talen.taalVan(lang), foto: photo, fotoVan: photoVan, producten: gekozen.producten });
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
  if (!String(req.body.text || '').trim()) return res.status(400).json({ error: 'Schrijf eerst een tekst.' });
  // voor het beeld wordt bewaard: een geweigerde post laat anders een los bestand achter
  const lang = teLang(req.body.text);
  if (lang) return res.status(lang.status).json({ error: lang.error });
  const keuze = salon.kiesProducten(req.supplier.code, req.body.producten);
  if (keuze.error) return res.status(keuze.status).json({ error: keuze.error });
  let photo = null;
  const pi = parseInt(req.body.photoIndex, 10);
  // Een bestaande pagina-foto is al een /media-verwijzing; een nieuwe upload
  // bewaren we in de mediastore en verwijzen we naar (nooit base64 in db.data).
  if (Number.isInteger(pi) && req.supplier.photos && req.supplier.photos[pi]) photo = req.supplier.photos[pi];
  else if (typeof req.body.image === 'string') photo = await media.bewaarPubliek(req.body.image, 1.5 * 1024 * 1024);
  const r = plaats(req.supplier, req.actor, { text: req.body.text, photo, lang: req.body.lang, producten: keuze.producten });
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  res.json({ ok: true, postId: r.postId });
});

// waaruit de manager kiest: de eigen producten, zoals ze nu te koop staan
app.post('/api/supplier/salon/producten', supplierAuth, (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  res.json({ ok: true, ...salon.productKeuze(req.supplier.code) });
});

const publiceerOffer = (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  if (!eisSalonProfiel(req, res)) return;
  const lang = teLang(req.body.titel, 'titel') || teLang(req.body.text, 'aanbieding');
  if (lang) return res.status(lang.status).json({ error: lang.error });
  const titel = schoon(req.body.titel, 80);
  const text = schoon(req.body.text, 400);
  if (!titel || !text) return res.status(400).json({ error: 'Geef de aanbieding een titel en een tekst.' });
  const geldigTot = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.geldigTot || '')) ? req.body.geldigTot : null;
  const capaciteitRuw = Number(req.body.capaciteit);
  const capaciteit = Number.isInteger(capaciteitRuw) && capaciteitRuw > 0 && capaciteitRuw <= 100000
    ? capaciteitRuw : null;
  const post = vorm.aanbieding(req.supplier, db.data.posts, { tekst: text, taal: talen.taalVan(req.body.lang),
    titel, geldigTot, capaciteit, actie: schoon(req.body.actie, 40) });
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
  const gegeven = Array.isArray(req.body.opties) ? req.body.opties.slice(0, 20) : [];
  const lang = [teLang(req.body.vraag, 'vraag'), ...gegeven.map((o) => teLang(o, 'optie'))].find(Boolean);
  if (lang) return res.status(lang.status).json({ error: lang.error });
  const vraag = schoon(req.body.vraag, 140);
  const opties = gegeven.map(o => schoon(o, 60)).filter(Boolean).slice(0, 4);
  if (!vraag || opties.length < 2) return res.status(400).json({ error: 'Geef een vraag en minstens twee opties.' });
  const post = vorm.peiling(req.supplier, db.data.posts, { taal: talen.taalVan(req.body.lang), vraag, opties });
  db.data.posts.unshift(post);
  salon.kap();   // het venster: een grens, op een plek (kern/salon)
  save();
  logActivity(req.supplier.code, req.actor, 'zette een poll op De Salon');
  salonNaarVolgers(req.supplier, '' + vraag);
  broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
  res.json({ ok: true, postId: post.id });
});

  /* Wat de marketingbalie van De Salon nodig heeft: lezen, plannen, terugnemen en
     antwoorden (./voorbalie.js). */
  const voorbalie = require('./voorbalie')(kern, { teLang });
  require('./weghalen')(kern, voorbalie);
  return { plaats, ...voorbalie };
};
