/* Routes "stuur": het universele stuur van de AI (kern/stuur.js) voor de
   drie werelden. Rahul voert hiermee acties uit op ELK toegestaan API-pad,
   altijd met de eigen inlog van wie het vraagt:
   - /api/member/doe    het lid (en de gratis app), met de leden-token
   - /api/supplier/doe  de zaak (eigenaar of manager)
   - /api/staff/doe     het personeel op de PDA (logt in binnen de zaak)
   - /api/office/doe    het kantoor, op NAAM en uitsluitend op tonen (besluit C2)
   De /kaart-varianten geven uitsluitend de expliciet beoordeelde paden terug.
   Een wijziging levert een eenmalig servervoorstel; alleen /doe/bevestig kan
   dat exacte voorstel uitvoeren. De tool-lus zelf mag die route nooit zien. */
const { dragersVanVerzoek } = require('../kern/isolatie/sessiedragers');
const { routeUitkomst } = require('../kern/stuur/bon');

module.exports = (kern) => {
  const { app, auth, supplierAuth, naamAuth, stuurRoep, stuurPaden } = kern;

  /* DE ISOLATIECONTEXT HOORT OOK HIER, en dat werd bijna vergeten. De tool-lus
     (kern/stuur/lus.js) versmalt zijn kaart al op de stand van de aanroeper --
     maar deze drie /kaart-routes zijn een TWEEDE weg naar dezelfde lijst, en die
     versmalde niet. Een lid in de beschermstand kreeg hier gewoon te lezen wat
     hij normaal mag, en dat is precies de faalvorm waar de laag tegen is: de
     weigering komt dan pas bij de aanroep, dus na de belofte.

     Hij komt uit de SESSIE en niet uit het verzoek -- zelfde reden als in
     kern/stuur/luscontext.js: zou de aanroeper hem meesturen, dan kiest hij zelf
     welke stand op hem van toepassing is. */
  const isoContext = (req) => {
    const s = (req && req.session) || null;
    if (!s || !kern.isolatie) return null;
    /* De vertaling verzoek -> dragers staat op EEN plek
       (kern/isolatie/sessiedragers.js). Hier stond hem met de hand, met een
       geraden `s.id || s.sid` erin die nergens bestaat -- de derde kopie van
       dezelfde regel, en de derde die anders was. */
    try { return kern.isolatie.context(dragersVanVerzoek(req).sleutels); }
    catch (e) { return null; }
  };

  require('./edge-plan')({ app, auth }, req => stuurPaden(app, 'member', isoContext(req)));
  require('./edge-eap')({ app, auth }, kern.stuurBevestiging.eap);

  /* Wat er door een stand wegviel, gaat MEE in het antwoord. Een kaart die
     stilletjes korter is, laat de aanroeper denken dat die vermogens niet
     bestaan (EXECUTIE.md blok 0). */
  const metUitleg = (paden) => {
    const iso = paden.isolatie;
    if (!iso || !iso.actief || !iso.weggevallen.length) return { ok: true, paden };
    return { ok: true, paden, beveiligingsstand: { weggevallen: iso.weggevallen.length, uitleg: iso.uitleg } };
  };

  const antwoord = (res, r) => {
    if (r.bevestigNodig) return res.status(428).json(r);
    if (r.error) return res.status(r.status || 500).json({ error: r.error,
      ...(r.onzeker ? { onzeker: true } : {}), ...(r.bon ? { bon: r.bon } : {}) });
    // de buitenkant is gelukt; de binnenkant vertelt hoe de actie afliep
    return res.json({ ok: routeUitkomst(r).gelukt,
      status: r.status, antwoord: r.antwoord, agent: r.agent || null, oorzaak: r.oorzaak || null,
      ...(r.bon ? { bon: r.bon } : {}) });
  };
  const alleenPersoneel = (req, res, wereld) => {
    if (wereld === 'staff' && (!req.actor || !req.actor.staffId)) {
      res.status(403).json({ error: 'Het personeelsstuur vereist een persoonlijke personeelslogin.' });
      return false;
    }
    return true;
  };
  const doeHandler = (wereld) => async (req, res) => {
    if (!alleenPersoneel(req, res, wereld)) return;
    const r = await stuurRoep(req, String(req.body.pad || ''), req.body.body,
      { wereld, alleenVoorbereiden: req.body.alleenVoorbereiden === true });
    antwoord(res, r);
  };
  const bevestigHandler = (wereld) => async (req, res) => {
    if (!alleenPersoneel(req, res, wereld)) return;
    if (req.body.akkoord !== true)
      return res.status(400).json({ error: 'Bevestig dit voorstel uitdrukkelijk met akkoord=true.' });
    const r = await kern.stuurBevestiging.bevestig(req, String(req.body.goedkeuringId || ''), wereld);
    antwoord(res, r);
  };
  /* ---- INTREKKEN: een klaargezet voorstel laten vervallen voor het loopt ----

     WAAROM DEZE ROUTE NIET ONDER /doe HANGT. `kern/stuur/classificatie.js`
     verbiedt `/api/(member|supplier|staff)/doe(/|$)` voor het stuur zelf, tegen
     rondzingen -- en die grens blijft onaangeraakt. Zou intrekken daaronder
     vallen, dan was hij per definitie onbereikbaar voor de laag die hem juist
     moet kunnen gebruiken, en de verleiding was geweest die regex te verzachten.
     Dat zou de bevestiging meeopenen, en dat is exact het gat.

     DE ASYMMETRIE IS DE HELE GRAP: bevestigen geeft een handeling VRIJ en blijft
     daarom buiten het gesprek; intrekken kan alleen iets WEGNEMEN. Een route die
     uitsluitend vermogen inlevert, kan door misbruik niets laten gebeuren -- het
     ergste geval is dat een lid opnieuw moet vragen.

     GEEN ID IN HET LIJF. Zie kern/stuur/goedkeuring.js: er is niets om aan te
     wijzen, dus bij twee open voorstellen kan hier niet gegokt worden. Het lijf
     wordt met opzet niet gelezen. */
  const intrekHandler = (wereld) => (req, res) => {
    if (!alleenPersoneel(req, res, wereld)) return;
    const r = kern.stuurBevestiging.intrek(req, wereld);
    if (r.error) return res.status(r.status || 500).json(r);
    return res.json({ ok: true, ingetrokken: r.ingetrokken, aantal: r.aantal });
  };
  /* ALLEEN HET LID, en dat is een besluit en geen halve oplevering. De eerste
     versie hing hem ook voor supplier en staff op, "voor de symmetrie". De
     deltapoort wees dat terecht af: die twee stonden in geen enkele toets, en
     een endpoint dat later een toets krijgt, krijgt hem niet.

     Maar de echte reden is een maat dieper. Het besluit van de eigenaar ging
     over een LID, en de allowlist opent het pad ook alleen daar
     (kern/stuur/beleid-lijsten.js). Een route voor een zaak zou dus bestaan
     zonder dat Rahul hem mag gebruiken en zonder dat een scherm hem aanroept --
     een ingang naar niets. Die twee komen er zodra er besloten is hoe de
     werkwerelden erin staan; tot dan is het gat zichtbaar in plaats van
     dichtgeplamuurd. */
  app.post('/api/member/voorstel/intrek', auth, intrekHandler('member'));

  app.post('/api/member/doe', auth, doeHandler('member'));
  app.post('/api/member/doe/bevestig', auth, bevestigHandler('member'));
  app.post('/api/supplier/doe', supplierAuth, doeHandler('supplier'));
  app.post('/api/supplier/doe/bevestig', supplierAuth, bevestigHandler('supplier'));
  app.post('/api/staff/doe', supplierAuth, doeHandler('staff'));
  app.post('/api/staff/doe/bevestig', supplierAuth, bevestigHandler('staff'));

  // de kaart per wereld: leden zien geen werk-paden en andersom
  const WERK = ['/api/supplier', '/api/staff', '/api/office', '/api/foundation', '/api/partner'];
  app.post('/api/member/doe/kaart', auth, (req, res) => {
    /* GEEN VIERDE ARGUMENT, EN DAT IS EEN BESLUIT. De drie /kaart-routes hier
       zijn een tweede weg naar dezelfde lijst; ze kregen ooit al de
       isolatiecontext vergeten. De KANALEN krijgen ze bewust NIET mee: hier
       vraagt een client om de lijst, en een client mag zijn eigen herkomst niet
       opgeven -- precies dezelfde reden waarom de isolatiecontext uit de sessie
       komt en niet uit het lijf. Zij vallen terug op het vertrouwde begin
       (kern/stuur/besmetting.js START). */
    const alle = stuurPaden(app, 'member', isoContext(req));
    const paden = alle.filter(p => !WERK.some(w => p.startsWith(w)));
    /* De vlag reist mee over het filteren heen: `filter` levert een gewone array
       en die draagt de niet-opsombare eigenschap niet. */
    Object.defineProperty(paden, 'isolatie', { value: alle.isolatie, enumerable: false });
    res.json(metUitleg(paden));
  });
  app.post('/api/supplier/doe/kaart', supplierAuth, (req, res) => {
    res.json(metUitleg(stuurPaden(app, 'supplier', isoContext(req))));
  });
  app.post('/api/staff/doe/kaart', supplierAuth, (req, res) => {
    if (!alleenPersoneel(req, res, 'staff')) return;
    res.json(metUitleg(stuurPaden(app, 'staff', isoContext(req))));
  });

  /* ---- HET KANTOOR (besluit C2 van de eigenaar, 25 september 2026) ----

     OP NAAM, en dat is de reden dat hier naamAuth staat en geen officeAuth. Wat
     de AI namens het kantoor doet, draagt de naam van de mens die het vroeg; een
     spoor dat eindigt bij de gedeelde kantoorcode is een alibi (KANTOOR.md). De
     gedeelde code krijgt de weigering MET de weg ernaartoe (inloggen op naam).

     GEEN /doe/bevestig, en dat is geen halve oplevering: `office` staat alleen
     in de lezen-lijst van kern/stuur/beleid-lijsten.js, er ontstaat dus nooit
     een voorstel om te bevestigen. Een bevestigroute zou een deur zijn naar een
     kamer die het besluit met opzet leeg liet. */
  app.post('/api/office/doe', naamAuth, doeHandler('office'));
  app.post('/api/office/doe/kaart', naamAuth, (req, res) => {
    res.json(metUitleg(stuurPaden(app, 'office', null)));
  });
};
