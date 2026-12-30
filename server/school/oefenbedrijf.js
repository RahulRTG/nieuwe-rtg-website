/* School (deelmodule): het oefenbedrijf, de kant van de LERAAR. Een klas runt
   verzonnen zaken; de regels staan in kern/oefenbedrijf.js.

   Vier grenzen:

   1. HET BLIJFT IN DE KLAS. Er wordt geen zaak, klant of betaling van RTG
      aangeraakt, en er gaat niets naar WorkOS.
   2. GEEN CIJFER EN GEEN BEWIJS. Winst in een oefening zegt niet wat iemand kan.
      Wie wil beoordelen, zet er een inleveropdracht naast.
   3. GEEN RANGLIJST. De lijst staat op naam, en nooit op geld.
   4. DE SPELREGELS STAAN VAST zodra hij klaarstaat. De leraar kan weken openen,
      geld bijlenen en sluiten; een week overdoen kan niet. */
'use strict';
const { leesGroepen } = require('../kern/opdracht');
const { SOORTEN, NIEUWS, euro } = require('../kern/oefenbedrijf-soorten');
const { MIN_WEKEN, MAX_WEKEN, maakSpel, leenBij } = require('../kern/oefenbedrijf');
const { regels, bedrijfBeeld } = require('../kern/oefenbedrijf-beeld');

const MAX_OEFENINGEN = 20;

module.exports = (sctx) => {
  const { router, save, rid, nu, schoon, klasVan } = sctx;
  const naamVan = (k, sleutel) => ((k.leerlingen || []).find(l => l.sleutel === sleutel) || {}).naam || 'oud-leerling';
  const zoek = (k, id) => (k.oefenbedrijven || []).find(x => x.id === String(id || '')) || null;

  function oefeningVan(k, req, res) {
    if (!k) return null;
    const o = zoek(k, req.body.oefeningId);
    if (!o) { res.status(404).json({ error: 'Deze oefening staat niet in uw klas.' }); return null; }
    return { k, o };
  }
  function bedrijfUit(v, req, res) {
    if (!v) return null;
    const b = v.o.bedrijven.find(x => x.id === String(req.body.bedrijfId || ''));
    if (!b) { res.status(404).json({ error: 'Dit bedrijf bestaat niet.' }); return null; }
    return b;
  }
  const kort = (k, o, b) => {
    const { stand, kas, lening, tekort } = bedrijfBeeld(o.spel, b);
    return { id: b.id, naam: b.naam, leden: b.leden.map(s => naamVan(k, s)), stand, kas, lening, tekort };
  };
  const beeld = (k, o) => ({ id: o.id, titel: o.titel, uitleg: o.uitleg, status: o.status, regels: regels(o.spel), groepen: o.groepen.length,
    nieuws: Object.keys(o.spel.nieuws).map(w => ({ week: Number(w), naam: NIEUWS[o.spel.nieuws[w]].naam })),
    bedrijven: o.bedrijven.map(b => kort(k, o, b)).sort((a, b) => a.naam.localeCompare(b.naam)),
    nogNiet: (k.leerlingen || []).filter(l => !o.bedrijven.some(b => b.leden.includes(l.sleutel))).map(l => l.naam) });

  router.post('/school/oefenbedrijf/lijst', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    res.json({ ok: true, oefeningen: (k.oefenbedrijven || []).map(o => beeld(k, o)),
      keuzes: { minWeken: MIN_WEKEN, maxWeken: MAX_WEKEN,
        soorten: Object.keys(SOORTEN).map(id => ({ id, naam: SOORTEN[id].naam, over: SOORTEN[id].over, startCenten: SOORTEN[id].startCenten })),
        nieuws: Object.keys(NIEUWS).map(id => ({ id, naam: NIEUWS[id].naam, tekst: NIEUWS[id].tekst })) } });
  });

  router.post('/school/oefenbedrijf/maak', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const titel = schoon(req.body.titel, 80);
    if (!titel) return res.status(400).json({ error: 'Geef de oefening een titel.' });
    const s = maakSpel(req.body);
    if (s.error) return res.status(400).json({ error: s.error });
    const g = leesGroepen(req.body.groepen, k.leerlingen);
    if (g.error) return res.status(400).json({ error: g.error });
    if (!Array.isArray(k.oefenbedrijven)) k.oefenbedrijven = [];
    if (k.oefenbedrijven.length >= MAX_OEFENINGEN) return res.status(400).json({ error: 'Deze klas heeft al ' + MAX_OEFENINGEN + ' oefeningen. Haal er eerst een weg.' });
    const o = { id: rid(5), titel, uitleg: schoon(req.body.uitleg, 2000), spel: s.spel, groepen: g.groepen, bedrijven: [], status: 'open', at: nu() };
    k.oefenbedrijven.unshift(o);
    save();
    res.json({ ok: true, oefening: beeld(k, o) });
  });

  router.post('/school/oefenbedrijf/bedrijf', (req, res) => {
    const v = oefeningVan(klasVan(req, res), req, res), b = bedrijfUit(v, req, res); if (!b) return;
    res.json({ ok: true, titel: v.o.titel, regels: regels(v.o.spel), leden: b.leden.map(s => naamVan(v.k, s)), bedrijf: bedrijfBeeld(v.o.spel, b) });
  });

  /* Weken openen en dichtdoen, en de hele oefening sluiten. Een week die iemand
     al speelde, kan niet meer dicht: dan stond er een uitslag onder een deur
     die nooit open was. */
  router.post('/school/oefenbedrijf/stel', (req, res) => {
    const v = oefeningVan(klasVan(req, res), req, res); if (!v) return;
    const { o } = v, open = req.body.open == null ? o.spel.open : req.body.open, status = req.body.status == null ? o.status : req.body.status;
    if (!['open', 'dicht'].includes(status)) return res.status(400).json({ error: 'Kies open of dicht.' });
    if (!Number.isInteger(open) || open < 1 || open > o.spel.weken) return res.status(400).json({ error: 'Kies een week van 1 tot ' + o.spel.weken + '.' });
    const verst = o.bedrijven.reduce((n, b) => Math.max(n, b.weken.length), 0);
    if (open < verst) return res.status(409).json({ error: 'Een bedrijf speelde al week ' + verst + '. Die kan niet meer dicht.' });
    o.spel.open = open; o.status = status;
    save();
    res.json({ ok: true, oefening: beeld(v.k, o) });
  });

  router.post('/school/oefenbedrijf/leen', (req, res) => {
    const v = oefeningVan(klasVan(req, res), req, res), b = bedrijfUit(v, req, res); if (!b) return;
    const r = leenBij(v.o.spel, b, req.body.centen);
    if (r.error) return res.status(r.status).json({ error: r.error });
    save();
    res.json({ ok: true, bedrijf: kort(v.k, v.o, b), uitleg: b.naam + ' leende ' + euro(req.body.centen) + '. De leerlingen zien dat als lening staan.' });
  });

  router.post('/school/oefenbedrijf/weg', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const o = zoek(k, req.body.oefeningId);
    if (!o) return res.json({ ok: true, al: true });
    if (o.bedrijven.length && req.body.zeker !== true) return res.status(409).json({ error: 'Er zijn al leerlingen bezig. Hun werk gaat mee weg. Bevestig dat eerst.', bezig: o.bedrijven.length });
    k.oefenbedrijven = k.oefenbedrijven.filter(x => x !== o);
    save();
    res.json({ ok: true });
  });

  require('./oefenbedrijf-leerling')(sctx, { zoek, naamVan });
};
