/* School (deelmodule): toetsen op de leerstof-motor. De leraar vinkt
   leerdoelen aan en heeft in een tik een SO, proefwerk of examen klaar; de
   motor maakt voor ELKE leerling verse opgaven (afkijken heeft geen zin) en
   kijkt na. Bij een MO krijgt juist de LERAAR de vragen met antwoorden en
   vinkt hij af tijdens het gesprek. De uitslag is per leerdoel uitgesplitst
   (wat vindt de klas nog moeilijk); het cijfervoorstel is een ADVIES: de
   leraar beslist en zet het met een tik in het bestaande cijferboek. */
const { DOELEN } = require('../kern/leerstof');
const { eigenVeld } = require('../kern/util');
const { oefenbaar, GEEN_TOETS } = require('../kern/leerstof-fabric');
const vw = require('../kern/toetsvoorwaarden');
const { TE_WEINIG } = require('./toets-vragen');
const { eisGrondslag } = require('../kern/leerstof-officieel');

const SOORTEN = { __proto__: null, so: 'SO', mo: 'MO (mondeling)', proefwerk: 'Proefwerk', examen: 'Examen' };
const voorstel = (goed, totaal) => Math.round((1 + 9 * (goed / Math.max(1, totaal))) * 10) / 10;

module.exports = (sctx) => {
  const { router, save, rid, nu, schoon, eigenVeld, K, klasVan } = sctx;

  const bewijsNaarPaspoort = require('./toets-bewijs')(sctx, SOORTEN);
  const toetsenVan = k => { if (!Array.isArray(k.toetsen)) k.toetsen = []; return k.toetsen; };
  const { maakWerk, voorraadUit } = require('./toets-vragen')(sctx);
  // ook werk waarvan de tijd om is, is ingeleverd: er blijft niets eeuwig "bezig"
  const uitslagVan = (w) => vw.isKlaar(w, nu()) ? { goed: w.goed, totaal: w.vragen.length, perDoel: w.perDoel, voorstel: voorstel(w.goed, w.vragen.length) } : null;

  /* ---------- leraar: maken, overzicht, MO afnemen, cijfer geven ---------- */
  router.post('/school/toets/maak', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const soort = SOORTEN[String(req.body.soort || '')] ? String(req.body.soort) : null;
    if (!soort) return res.status(400).json({ error: 'Kies so, mo, proefwerk of examen.' });
    const doelen = [...new Set((Array.isArray(req.body.doelen) ? req.body.doelen : []).map(d => String(d)))].filter(d => DOELEN[d]);
    if (!doelen.length || doelen.length > 10) return res.status(400).json({ error: 'Kies 1 tot 10 leerdoelen uit de leerlijn.' });
    if (!doelen.every(d => oefenbaar(DOELEN[d]))) return res.status(400).json({ error: GEEN_TOETS });
    // kiest de leraar geen aantal, dan komt elke vorm van een leerdoel minstens een keer langs
    const perDoel = Math.min(5, Math.max(1, Number(req.body.perDoel) || Math.max(3, ...doelen.map(d => (DOELEN[d].vormen || []).length))));
    const matrijs = vw.leesAantallen(req.body.aantallen, doelen); // per leerdoel een eigen aantal, als de leraar dat wil
    const bron = voorraadUit(k, req.body.bron, { doelen, perDoel, ...matrijs });
    if (bron.error) return res.status(400).json({ error: bron.error });
    const t = { id: rid(5), soort, naam: schoon(req.body.naam, 80) || (SOORTEN[soort] + ' ' + DOELEN[doelen[0]].naam),
      vak: schoon(req.body.vak, 40) || DOELEN[doelen[0]].vak, doelen, perDoel, ...matrijs,
      weging: Math.min(10, Math.max(1, Number(req.body.weging) || (soort === 'examen' ? 3 : soort === 'proefwerk' ? 2 : 1))),
      /* De dag waarop hij wordt afgenomen. Optioneel, want een SO kan ook
         "gewoon een keer" zijn -- maar zonder dag telt hij niet mee in de week
         van de leerling, en juist daar hoort een proefwerk te wegen. */
      datum: schoon(req.body.datum, 10) || null,
      ...vw.lees(req.body), // tijdslimiet (of geen) en het aantal pogingen
      grondslag: eisGrondslag(doelen, sctx.nakijkStand), // tegen welke officiele uitgave; verandert daarna niet meer
      ...bron, status: 'open', werk: {}, at: nu() };
    toetsenVan(k).unshift(t); k.toetsen = k.toetsen.slice(0, 200);
    save();
    res.json({ ok: true, toets: { id: t.id, soort: t.soort, naam: t.naam, vak: t.vak, weging: t.weging,
      datum: t.datum, minuten: t.minuten, pogingen: t.pogingen, doelen: doelen.map(d => ({ id: d, naam: DOELEN[d].naam })), vragen: vw.totaalVan(t) } });
  });

  router.post('/school/toets/lijst', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    res.json({ ok: true, toetsen: toetsenVan(k).map(t => ({
      id: t.id, soort: t.soort, naam: t.naam, vak: t.vak, weging: t.weging, status: t.status, at: t.at,
      minuten: t.minuten || null, pogingen: t.pogingen || 1,
      doelen: t.doelen.map(d => ({ id: d, naam: (DOELEN[d] || {}).naam || d, vragen: vw.aantalVan(t, d) })),
      leerlingen: (k.leerlingen || []).map(l => {
        const w = t.werk[l.sleutel];
        return { sleutel: l.sleutel, naam: l.naam, klaar: vw.isKlaar(w, nu()), becijferd: !!(w && w.becijferd),
          bezig: !!w && !vw.isKlaar(w, nu()), uitslag: uitslagVan(w),
          poging: vw.pogingenGebruikt(t, l.sleutel), aanpassing: eigenVeld(t.aanpassingen || {}, l.sleutel) || null };
      })
    })) });
  });

  router.post('/school/toets/sluit', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const t = toetsenVan(k).find(x => x.id === String(req.body.toetsId || ''));
    if (!t) return res.status(404).json({ error: 'Toets niet gevonden.' });
    t.status = 'dicht'; save();
    res.json({ ok: true });
  });

  // MO: de leraar krijgt de vragen MET antwoorden en vinkt af na het gesprek
  router.post('/school/toets/mo', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const t = toetsenVan(k).find(x => x.id === String(req.body.toetsId || ''));
    if (!t || t.soort !== 'mo') return res.status(404).json({ error: 'Geen mondelinge toets met dit id.' });
    const l = (k.leerlingen || []).find(x => x.sleutel === String(req.body.leerling || ''));
    if (!l) return res.status(404).json({ error: 'Deze leerling zit niet in jouw klas.' });
    if (!t.werk[l.sleutel]) {
      const vers = maakWerk(k, t);
      if (!vers) return res.status(409).json({ error: TE_WEINIG });
      t.werk[l.sleutel] = vers; save();
    }
    const w = t.werk[l.sleutel];
    res.json({ ok: true, naam: l.naam, vragen: w.vragen.map(v => ({ doel: v.doel, doelNaam: (DOELEN[v.doel] || {}).naam, v: v.v, a: v.a })) });
  });
  router.post('/school/toets/mo-invoer', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const t = toetsenVan(k).find(x => x.id === String(req.body.toetsId || ''));
    const w = t && eigenVeld(t.werk, req.body.leerling);
    if (!t || t.soort !== 'mo' || !w) return res.status(404).json({ error: 'Neem eerst het mondeling af via /toets/mo.' });
    const goed = Number(req.body.goed);
    if (!(goed >= 0 && goed <= w.vragen.length)) return res.status(400).json({ error: 'Aantal goed is 0 tot ' + w.vragen.length + '.' });
    w.goed = Math.round(goed); w.klaar = true; save();
    res.json({ ok: true, uitslag: uitslagVan(w) });
  });

  // het cijfer: standaard het voorstel, maar de leraar beslist; landt in het cijferboek
  router.post('/school/toets/cijfer', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const t = toetsenVan(k).find(x => x.id === String(req.body.toetsId || ''));
    const w = t && eigenVeld(t.werk, req.body.leerling);
    if (!t || !vw.isKlaar(w, nu())) return res.status(404).json({ error: 'Deze leerling heeft de toets nog niet af.' });
    const cijfer = req.body.cijfer != null ? Number(req.body.cijfer) : voorstel(w.goed, w.vragen.length);
    if (!(cijfer >= 1 && cijfer <= 10)) return res.status(400).json({ error: 'Een cijfer is van 1 t/m 10.' });
    /* Een nieuw cijfer voor dezelfde toets VERVANGT het vorige: na een
       herkansing, een bijstelling of een dubbele tik telt er een, en welk
       cijfer dat is besluit de leraar. */
    k.cijfers = (k.cijfers || []).filter(x => !(x.toetsId === t.id && x.leerling === String(req.body.leerling)));
    const c = { id: rid(4), leerling: String(req.body.leerling), vak: t.vak, cijfer: Math.round(cijfer * 10) / 10,
      weging: t.weging, omschrijving: t.naam + ' (' + SOORTEN[t.soort] + ')', at: nu(), toetsId: t.id, grondslag: t.grondslag || null };
    k.cijfers.unshift(c); k.cijfers = k.cijfers.slice(0, 2000);
    w.klaar = true; w.becijferd = true; save();
    const naarPaspoort = bewijsNaarPaspoort(k, String(req.body.leerling), t, w, k.leraar || 'de leraar');
    res.json({ ok: true, cijfer: c, voorstelWas: voorstel(w.goed, w.vragen.length),
      bewijs: naarPaspoort
        ? naarPaspoort + ' leerdoel(en) kregen bewijs in het leerpaspoort van deze leerling.'
        : 'Geen bewijs naar het leerpaspoort: de leerdoelen zijn onvoldoende gemaakt, of deze leerling heeft geen eigen profiel.' });
  });

  /* De kant van de LEERLING (toets zien, maken, inleveren) woont in
     ./toets-leerling.js: dezelfde toetsen, maar een andere poort (gezins-
     sessie in plaats van klasCode) en een andere belofte -- een leerling ziet
     tijdens het maken nooit goed of fout. */
  require('./toets-leerling')(sctx, { toetsenVan, maakWerk, TE_WEINIG });
  require('./toets-aanpassing')(sctx, { toetsenVan }); // extra tijd of een extra poging voor een leerling

  // de leerdoelen-bibliotheek voor het maak-scherm woont in ./toetsbieb.js
};
