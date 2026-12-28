/* School (deelmodule): de kant van de LEERLING bij een toets.

   Zelfde toetsen als in ./toets.js, maar een andere poort en een andere
   belofte. De poort is de gezinssessie (een kind zit met zijn eigen profiel in
   de klas, niet met de klascode van de leraar). De belofte is dat een leerling
   tijdens het maken NOOIT goed of fout te zien krijgt: een toets kijk je na
   het inleveren na, niet halverwege. Dat verschil met het oefenen is bewust --
   bij oefenen helpt directe terugkoppeling, bij een toets stuurt ze.

   toetsenVan/maakWerk komen uit ./toets.js: een toets heeft een vorm, en die
   hoort niet twee keer beschreven te staan. */
const vw = require('../kern/toetsvoorwaarden');
const { isGoed } = require('../kern/vragenbank'); // hoofdletters en dubbele spaties zijn geen fout

module.exports = (sctx, hulp) => {
  const { router, save, nu, eigenVeld, K, gezinSessie, leerlingVan } = sctx;
  const { toetsenVan, maakWerk, TE_WEINIG } = hulp;

  /* ---------- leerling: toetsen zien, maken, nagekeken worden ---------- */
  router.post('/school/toets/voor-mij', (req, res) => {
    const s = gezinSessie(req, res); if (!s) return;
    const k = eigenVeld(K(), String(req.body.klasCode || '').trim().toUpperCase());
    if (!k) return res.status(404).json({ error: 'Klas niet gevonden.' });
    const profielId = s.beheerder && req.body.profielId ? String(req.body.profielId) : s.p.id;
    const l = leerlingVan(k, s.g, profielId);
    if (!l) return res.status(403).json({ error: 'Dit kind zit niet in deze klas.' });
    res.json({ ok: true, toetsen: toetsenVan(k).filter(t => t.soort !== 'mo').map(t => {
      const w = t.werk[l.sleutel], klaar = vw.isKlaar(w, nu()), v = vw.voorLeerling(t, l.sleutel);
      return { id: t.id, soort: t.soort, naam: t.naam, vak: t.vak, status: t.status,
        vragen: t.doelen.length * t.perDoel, bezig: !!w && !klaar, klaar,
        minuten: v.minuten, eindigt: w && !klaar ? w.eindigt || null : null,
        opnieuw: klaar && t.status === 'open' && vw.magOpnieuw(t, l.sleutel),
        uitslag: klaar ? { goed: w.goed, totaal: w.vragen.length } : null };
    }) });
  });

  router.post('/school/toets/start', (req, res) => {
    const s = gezinSessie(req, res); if (!s) return;
    const k = eigenVeld(K(), String(req.body.klasCode || '').trim().toUpperCase());
    if (!k) return res.status(404).json({ error: 'Klas niet gevonden.' });
    const l = leerlingVan(k, s.g, s.p.id);
    if (!l) return res.status(403).json({ error: 'Je zit niet in deze klas.' });
    const t = toetsenVan(k).find(x => x.id === String(req.body.toetsId || ''));
    if (!t || t.soort === 'mo') return res.status(404).json({ error: 'Toets niet gevonden.' });
    if (t.status !== 'open') return res.status(400).json({ error: 'Deze toets is gesloten.' });
    const vorig = t.werk[l.sleutel];
    let vers = null;
    if (!vorig || (vw.isKlaar(vorig, nu()) && vw.magOpnieuw(t, l.sleutel))) {
      vers = maakWerk(k, t);
      if (!vers) return res.status(409).json({ error: TE_WEINIG });
    }
    if (vw.isKlaar(vorig, nu())) {
      if (!vw.magOpnieuw(t, l.sleutel)) return res.status(409).json({ error: 'Je hebt deze toets al gemaakt.' });
      /* De vorige poging blijft staan met haar uitslag, zonder de vragen: de
         volgende krijgt verse opgaven, dus onthouden heeft geen zin. */
      if (!t.eerder) t.eerder = {};
      t.eerder[l.sleutel] = vw.eerdereVan(t, l.sleutel).concat([{ goed: vorig.goed, totaal: vorig.vragen.length,
        perDoel: vorig.perDoel, at: vorig.at }]);
      delete t.werk[l.sleutel];
    }
    if (!t.werk[l.sleutel]) t.werk[l.sleutel] = Object.assign(vers, { eindigt: vw.eindeVan(vw.voorLeerling(t, l.sleutel).minuten, nu()) });
    const w = t.werk[l.sleutel]; save();
    const v = w.vragen[w.ix];
    res.json({ ok: true, naam: t.naam, nr: w.ix + 1, totaal: w.vragen.length, eindigt: w.eindigt || null, vraag: v.v, opties: v.opties });
  });

  router.post('/school/toets/antwoord', (req, res) => {
    const s = gezinSessie(req, res); if (!s) return;
    const k = eigenVeld(K(), String(req.body.klasCode || '').trim().toUpperCase());
    const l = k && leerlingVan(k, s.g, s.p.id);
    const t = k && toetsenVan(k).find(x => x.id === String(req.body.toetsId || ''));
    const w = t && l && t.werk[l.sleutel];
    if (!w || w.klaar) return res.status(400).json({ error: 'Start deze toets eerst.' });
    // tijd om: dit antwoord telt niet meer mee, alles wat er al stond wel
    if (vw.tijdOm(w, nu())) {
      w.klaar = true; save();
      return res.json({ ok: true, nr: w.ix, totaal: w.vragen.length, klaar: true, tijdOm: true, aantalGoed: w.goed,
        bericht: 'De tijd is om. Wat je had ingevuld, is ingeleverd.' });
    }
    const vraag = w.vragen[w.ix];
    const goed = isGoed(vraag, req.body.antwoord);
    if (goed) { w.goed += 1; w.perDoel[vraag.doel] = (w.perDoel[vraag.doel] || 0) + 1; }
    w.ix += 1;
    const klaar = w.ix >= w.vragen.length;
    if (klaar) w.klaar = true;
    save();
    // anders dan bij het oefenen GEEN goed/fout per vraag: een toets kijk je
    // na het inleveren na, niet halverwege
    const uit = { ok: true, nr: w.ix, totaal: w.vragen.length, klaar, eindigt: w.eindigt || null };
    if (klaar) { uit.aantalGoed = w.goed; uit.bericht = 'Ingeleverd. Je leraar kijkt naar de uitslag en geeft het cijfer.'; }
    else { const vv = w.vragen[w.ix]; uit.vraag = vv.v; uit.opties = vv.opties; }
    res.json(uit);
  });

};
