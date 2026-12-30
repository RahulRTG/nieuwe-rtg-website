/* Domein "supplier" (deelmodule): boerderij. Draait op de gedeelde kern.
   De slimme bedrijfsvoering van een boer: type kiezen, percelen + gewassen,
   dieren, takenbord en een AI-adviseur die ook echt dingen doet. De logica zit
   in kern/boerderij.js; hier alleen de endpoints + rechten + realtime. */
module.exports = (kern) => {
  const { app, boerderij, broadcastSync, db, logActivity, mall, managerOnly, save, salonNaarVolgers, sseToOffice, sseToSupplier, supplierAuth } = kern;
  const { salon } = kern.salonZaak;

  function isBoer(s, res) {
    if (!boerderij.isBoer(s)) { res.status(409).json({ error: 'Dit is geen boerderij.' }); return false; }
    return true;
  }
  // Manager mag alles beheren; gewone knechten mogen loggen (voeren, water, oogst,
  // taak afronden) maar niet de bedrijfsopzet veranderen.
  function sync(s) { sseToSupplier(s.code, 'sync', { scope: 'boerderij' }); }

  // het volledige dashboard (iedereen van het bedrijf mag kijken)
  app.post('/api/supplier/boerderij/overzicht', supplierAuth, (req, res) => {
    const s = req.supplier;
    if (!isBoer(s, res)) return;
    res.json(boerderij.overzicht(s));
  });

  // het boerderijtype kiezen/wijzigen (manager)
  app.post('/api/supplier/boerderij/type', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = boerderij.kiesType(s, String(req.body.type || ''));
    if (r.error) return res.status(400).json(r);
    logActivity(s.code, req.actor, 'stelde het boerderijtype in');
    sync(s); res.json(boerderij.overzicht(s));
  });

  // perceel toevoegen/wijzigen/verwijderen (manager)
  app.post('/api/supplier/boerderij/perceel', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = boerderij.zetPerceel(s, req.body || {});
    if (r.error) return res.status(400).json(r);
    logActivity(s.code, req.actor, 'werkte een perceel bij');
    sync(s); res.json(boerderij.overzicht(s));
  });

  // zaaien op een perceel (manager)
  app.post('/api/supplier/boerderij/zaai', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = boerderij.zaaiPerceel(s, String(req.body.id || ''), String(req.body.gewas || ''));
    if (r.error) return res.status(400).json(r);
    logActivity(s.code, req.actor, 'zaaide een perceel in');
    sync(s); res.json({ ok: true, oogstVerwacht: r.oogstVerwacht, overzicht: boerderij.overzicht(s) });
  });

  // een perceel beregenen (ook staf, dagelijks werk)
  app.post('/api/supplier/boerderij/water', supplierAuth, (req, res) => {
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = boerderij.waterPerceel(s, String(req.body.id || ''));
    if (r.error) return res.status(400).json(r);
    sync(s); res.json({ ok: true, overzicht: boerderij.overzicht(s) });
  });

  // oogsten (ook staf)
  app.post('/api/supplier/boerderij/oogst', supplierAuth, (req, res) => {
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = boerderij.oogstPerceel(s, String(req.body.id || ''), req.body.kg);
    if (r.error) return res.status(400).json(r);
    logActivity(s.code, req.actor, 'oogstte een perceel');
    sync(s); res.json({ ok: true, opbrengst: r.opbrengst, eenheid: r.eenheid, overzicht: boerderij.overzicht(s) });
  });

  // diergroep toevoegen/wijzigen/verwijderen (manager)
  app.post('/api/supplier/boerderij/dier', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = boerderij.zetDier(s, req.body || {});
    if (r.error) return res.status(400).json(r);
    logActivity(s.code, req.actor, 'werkte een diergroep bij');
    sync(s); res.json(boerderij.overzicht(s));
  });

  // dieren voeren (ook staf)
  app.post('/api/supplier/boerderij/voer', supplierAuth, (req, res) => {
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = boerderij.voerDier(s, String(req.body.id || ''));
    if (r.error) return res.status(400).json(r);
    sync(s); res.json({ ok: true, voerKg: r.voerKg, overzicht: boerderij.overzicht(s) });
  });

  // dagopbrengst van een diergroep vastleggen (ook staf)
  app.post('/api/supplier/boerderij/opbrengst', supplierAuth, (req, res) => {
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = boerderij.opbrengstDier(s, String(req.body.id || ''), req.body.waarde);
    if (r.error) return res.status(400).json(r);
    sync(s); res.json({ ok: true, overzicht: boerderij.overzicht(s) });
  });

  // taak plannen/verwijderen (manager); afronden mag iedereen
  app.post('/api/supplier/boerderij/taak', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = boerderij.zetTaak(s, req.body || {});
    if (r.error) return res.status(400).json(r);
    sync(s); res.json(boerderij.overzicht(s));
  });
  app.post('/api/supplier/boerderij/taak/klaar', supplierAuth, (req, res) => {
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = boerderij.rondTaak(s, String(req.body.id || ''), req.actor && req.actor.name);
    if (r.error) return res.status(400).json(r);
    sync(s); res.json({ ok: true, overzicht: boerderij.overzicht(s) });
  });

  // producten beheren (manager); oogst vult de voorraad automatisch
  app.post('/api/supplier/boerderij/product', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = boerderij.zetProduct(s, req.body || {});
    if (r.error) return res.status(400).json(r);
    sync(s); res.json(boerderij.overzicht(s));
  });

  // bestellingen uit de Mall: zien, aannemen, weigeren, klaarzetten en afronden (ook staf)
  app.post('/api/supplier/boerderij/bestellingen', supplierAuth, (req, res) => {
    const s = req.supplier; if (!isBoer(s, res)) return;
    res.json(mall.winkelOrders.voorVerkoper(s.code));
  });
  app.post('/api/supplier/boerderij/bestelling', supplierAuth, async (req, res) => {
    const s = req.supplier; if (!isBoer(s, res)) return;
    const b = req.body || {}, r = await mall.winkelOrders.verkoperStap(s.code, b.id, b.actie, b.reden);
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    if (!r.herhaald) { logActivity(s.code, req.actor, 'werkte een Mall-bestelling bij'); sync(s); }
    res.json({ ...r, ...mall.winkelOrders.voorVerkoper(s.code) });
  });

  // een product te koop zetten in de Salon: als aanbieding met claimcodes, zodat
  // leden het claimen en bij de boer ophalen. Hergebruikt de Salon-laag.
  app.post('/api/supplier/boerderij/naar-salon', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isBoer(s, res)) return;
    const p = boerderij.productVan(s, String(req.body.id || ''));
    if (!p) return res.status(404).json({ error: 'Product niet gevonden.' });
    if (!(p.prijs > 0)) return res.status(400).json({ error: 'Zet eerst een prijs op het product.' });
    if (!(p.voorraad > 0)) return res.status(400).json({ error: 'Er is geen voorraad om te verkopen.' });
    const titel = 'Vers van de boerderij: ' + p.naam;
    const text = p.naam + ' rechtstreeks van ' + s.name + '. € ' + p.prijs + ' per ' + p.eenheid + ', zolang de voorraad strekt (' + p.voorraad + ' ' + p.eenheid + '). Claim in de Salon en haal op bij de boer.';
    const post = {
      id: Date.now(), author: s.name, tier: 'partner', partner: true, partnerCode: s.code,
      place: s.city, visual: null, photo: null, text, lang: 'nl', at: new Date().toISOString(),
      baseLikes: 0, likedBy: {}, comments: [], deal: { titel, geldigTot: null, claims: [] }
    };
    if (!Array.isArray(db.data.posts)) db.data.posts = [];
    db.data.posts.unshift(post);
    salon.kap();   // het venster: een grens, op een plek (kern/salon)
    boerderij.markeerInSalon(s, p.id);
    save();
    logActivity(s.code, req.actor, 'zette "' + p.naam + '" te koop in de Salon');
    if (salonNaarVolgers) salonNaarVolgers(s, text);
    if (broadcastSync) broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
    if (sseToOffice) sseToOffice('sync', { scope: 'salon' });
    sync(s);
    res.json({ ok: true, postId: post.id, overzicht: boerderij.overzicht(s) });
  });

  // de AI-adviseur: beantwoordt vragen en voert opdrachten uit (manager)
  app.post('/api/supplier/boerderij/ai', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isBoer(s, res)) return;
    const r = await boerderij.advies(s, String(req.body.vraag || ''), true);
    if (r.gedaan) { logActivity(s.code, req.actor, 'liet de AI-adviseur iets doen'); sync(s); }
    res.json({ antwoord: r.antwoord, gedaan: !!r.gedaan, overzicht: boerderij.overzicht(s) });
  });
};
