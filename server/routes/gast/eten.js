/* RTG Eten voor het lid: drie ingangen, een resultaatcontract, plus de kleine
   relatielaag na levering. */
'use strict';
const { coord, eigenVeld } = require('../../kern/util');
const klok = require('../../lib/klok');

module.exports = (kern) => {
  const { app, auth, schoon, buitenshuis, naad, verzoeklaag, horeca,
    findSupplier, haversine, db, save, notifySupplier, sseToSupplier } = kern;
  const ontdek = require('../../kern/eten/ontdekken');
  const orders = require('../../kern/eten/orderbeeld');
  /* De reserveerpleinfabriek is stateloos: deze lezer gebruikt dezelfde db en
     dezelfde save als de rest van de gastlaag. Zo hoeft de gastcontext geen
     instantie uit het leveranciersdomein te lenen. */
  const restaurantplein = require('../../kern/foodcourt')
    .maakFoodcourt({ db, save, crypto:kern.crypto }).foodcourt;
  const handleVan = naad.handleVanReq;

  function persoonlijkeSets(req) {
    const favorieten = ((db.data.favorieten || {})[req.session.key] || []).map(String);
    const recent = buitenshuis.mijne(db, handleVan(req), { limiet:40 }).map(x => x.zaakcode);
    return { favorieten, recent:[...new Set(recent)] };
  }

  function resultaat(req, modus) {
    const basis = restaurantplein.overzicht();
    const p = persoonlijkeSets(req);
    const b = req.body || {};
    const vrij = modus === 'concierge' ? ontdek.conciergeFilters(schoon(b.vraag, 320), basis.keukens) : {};
    const invoer = Object.assign({}, b.filters || {}, modus === 'zoeken' ? { zoek:schoon(b.zoek, 120) } : {}, vrij);
    const r = ontdek.zoekResultaten({ restaurants:basis.restaurants,
      menuVan:code => kern.gastKaartVanZaak(code), favorieten:p.favorieten, recent:p.recent, invoer });
    const lat = coord(invoer.lat, 90), lng = coord(invoer.lng, 180);
    if (Number.isFinite(lat) && Number.isFinite(lng) && typeof haversine === 'function') {
      r.restaurants = r.restaurants.map(z => {
        const s = findSupplier(z.code), meters = s && s.loc ? haversine({ lat, lng }, s.loc) : null;
        return Object.assign({}, z, { afstandKm:meters == null ? null : Math.round(meters / 100) / 10 });
      }).filter(z => !Number(invoer.maxAfstandKm) || z.afstandKm != null && z.afstandKm <= Number(invoer.maxAfstandKm));
      if (invoer.sorteer === 'afstand') r.restaurants.sort((a,b) => (a.afstandKm == null ? Infinity : a.afstandKm) - (b.afstandKm == null ? Infinity : b.afstandKm));
      r.aantal = r.restaurants.length;
    }
    return Object.assign({ ok:true, modus, keukens:basis.keukens,
      groepen:ontdek.ontdekGroepen(r.restaurants, p.favorieten, p.recent) }, r,
      modus === 'concierge' ? { concierge:{ vraag:schoon(b.vraag, 320), filters:vrij,
        antwoord:r.aantal ? r.aantal + ' passende ' + (r.aantal === 1 ? 'zaak' : 'zaken') + ' gevonden. U kiest en bevestigt altijd zelf.' : 'Ik zie nu geen passende beschikbare zaak. Pas een filter aan of probeer een ruimer moment.',
        waarschuwing:vrij.menselijkeControle ? 'Allergenen zijn gefilterd op kaartinformatie. De zaak controleert uw bestelling altijd nog persoonlijk.' : null } } : {});
  }

  /* OPZOEKEN IS KIJKEN, en dus Hlees en niet H. H() zet de horecadoos van een
     zaak neer zodra iemand ernaar vraagt -- ook als het antwoord daarna een 404
     is. Dan staat er een verse doos van een zaak waar deze gast nooit iets
     bestelde, en zeggen de statuscode en de opslag twee verschillende dingen
     over hetzelfde verzoek. Bestaat de doos wel, dan geeft Hlees hem ECHT terug:
     wat de aanroeper hierna aan de rekening verandert (een incident aantekenen)
     landt gewoon. Zie kern/horeca.js bij Hlees. */
  function eigenRekening(req, res) {
    const code = schoon((req.body || {}).zaak, 30);
    const s = findSupplier(code);
    if (!s) { res.status(404).json({ error:'Deze zaak kennen we niet.' }); return null; }
    const rek = eigenVeld(horeca.Hlees(code).rekeningen, (req.body || {}).rekeningId);
    if (!rek || !naad.isVan(rek, handleVan(req))) { res.status(404).json({ error:'Deze bestelling is niet van jou.' }); return null; }
    return { s, rek };
  }

  require('./eten-lus')(kern, { eigenRekening });

  app.post('/api/gast/eten/ontdekken', auth, (req, res) => res.json(resultaat(req, 'ontdekken')));
  app.post('/api/gast/eten/zoeken', auth, (req, res) => res.json(resultaat(req, 'zoeken')));
  app.post('/api/gast/eten/concierge', auth, (req, res) => res.json(resultaat(req, 'concierge')));

  app.post('/api/gast/eten/probleem', auth, (req, res) => {
    const x = eigenRekening(req, res); if (!x) return;
    const uit = verzoeklaag.vraag(x.s.code, x.rek, (x.rek.deelnemers || [])[0], {
      soort:'hulp', tekst:schoon((req.body || {}).tekst, 140) || 'Er is iets niet goed met deze bestelling.' });
    if (uit.error) return res.status(uit.status || 400).json({ error:uit.error, code:uit.code });
    const al = x.rek.incident;
    if (!al || al.opgelostAt) { // een tweede melding over dezelfde open klacht maakt er geen tweede van
      if (al) x.rek.incidentEerder = (x.rek.incidentEerder || []).concat([al]).slice(-10);
      x.rek.incident = { status:'open', verzoekId:uit.verzoek.id, tekst:uit.verzoek.tekst, at:klok.datum().toISOString() };
      // zonder de woorden van de gast: die blijven bij de bestelling en gaan met hem weg
      kern.rtgEten.lus.meldZaak(x.s.code, 'RTG Eten: klacht over een bestelling', 'Bestelling ' + x.rek.id + ' wacht op uw antwoord.');
    }
    save();
    if (sseToSupplier) sseToSupplier(x.s.code, 'sync', { scope:'eten' });
    res.json(uit);
  });

  app.post('/api/gast/eten/beoordeel', auth, (req, res) => {
    if (!req.session.account) return res.status(403).json({ error:'Beoordelen vraagt een eigen account.' });
    const x = eigenRekening(req, res); if (!x) return;
    /* De doos bestaat hier zeker -- de rekening is er zojuist in gevonden -- dus
       Hlees geeft dezelfde doos terug als H, zonder er een te kunnen scheppen op
       de weg die daarna nog op 409 of 400 uitkomt. */
    const beeld = orders.projecteerRekening({ zaakcode:x.s.code, zaak:x.s, rekening:x.rek,
      horecaDoos:horeca.Hlees(x.s.code) });
    if (!['geleverd','opgehaald'].includes(beeld.statussen.fulfillment))
      return res.status(409).json({ error:'Beoordelen kan zodra de bestelling is geleverd of opgehaald.' });
    const ref = beeld.id;
    if ((db.data.reviews || []).some(r => r.ref === ref && r.key === req.session.key))
      return res.status(409).json({ error:'Je hebt deze bestelling al beoordeeld.' });
    const score = parseInt((req.body || {}).score, 10);
    if (!(score >= 1 && score <= 5)) return res.status(400).json({ error:'Geef 1 tot 5 sterren.' });
    const rev = { id:'rev-' + kern.crypto.randomBytes(5).toString('hex'), supplierCode:x.s.code,
      supplierName:x.s.name, soort:'eten', ref, key:req.session.key, codename:handleVan(req), score,
      tekst:schoon((req.body || {}).tekst, 300) || '', at:klok.datum().toISOString() };
    db.data.reviews = db.data.reviews || []; db.data.reviews.unshift(rev); db.data.reviews = db.data.reviews.slice(0, 20000);
    db.data.reviewStats = db.data.reviewStats || {};
    const st = db.data.reviewStats[x.s.code] = db.data.reviewStats[x.s.code] || { som:0, aantal:0 };
    st.som += score; st.aantal += 1; save();
    if (notifySupplier) notifySupplier(x.s.code, { icon:'⭐', title:'Nieuwe RTG Eten-review: ' + score + '/5', body:rev.codename + (rev.tekst ? ': ' + rev.tekst.slice(0, 80) : '') });
    if (sseToSupplier) sseToSupplier(x.s.code, 'sync', { scope:'reviews' });
    res.json({ ok:true, review:{ score, tekst:rev.tekst } });
  });
};
