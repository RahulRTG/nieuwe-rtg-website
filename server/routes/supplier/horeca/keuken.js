/* Horeca OS (deellaag): het keukenscherm (KDS) -- de bonnen zonder papier,
   verdeeld over stations, met tijden die kloppen.

   Het scherm werkt op de regels van de rekeningen (horeca/rekening.js): een
   regel draagt zijn station, zijn gang, zijn allergie en zijn vrijgavetijd.
   Er komt hier dus GEEN tweede bestellijst naast; de keuken kijkt naar
   dezelfde waarheid als de zaal (LAT-regel 4).

   Vier dingen die dit een keukenscherm maken in plaats van een lijst:

   1. DE ALLERGIE STAAT BOVENAAN EN VERDWIJNT NOOIT. Hij zit in een eigen veld,
      wordt niet afgekapt en gaat mee in elke weergave -- ook op het
      regiescherm. Een allergie die tussen de opmerkingen verdwijnt, is de
      duurste bug die een horecasysteem kan hebben.
   2. TIJD IS EEN FEIT, GEEN KLEURTJE. Elke regel draagt hoe lang hij al loopt
      (vanaf de vrijgave door de zaal, niet vanaf het aanslaan) en of hij over
      zijn eigen bereidingstijd heen is. De kleur volgt uit dat getal; het
      getal staat er altijd bij, zodat niemand hoeft te raden wat oranje betekent.
   3. EEN GANG GAAT TEGELIJK DE DEUR UIT. Het regiescherm
      (horeca/keuken-regie.js) zegt per tafel en gang of alles klaar is en welk
      station de laatste is. Zonder dat staat de helft van tafel 24 koud te
      worden terwijl de grill nog bezig is.
   4. DE STANDEN LOPEN EEN KANT OP: besteld -> gestart -> bereid -> klaar ->
      uitgegeven. Terugzetten kan, maar alleen met een reden, en dat blijft
      staan op de regel. Anders is "klaar" een knop die niets betekent. */
module.exports = (kern) => {
  const { app, save, schoon, supplierAuth, sseToSupplier, horeca } = kern;
  const { REGELSTANDEN, H, Hlees, nu } = horeca;

  /* Hoe lang een gerecht normaal duurt staat in kern/horeca/keukenlaag.js en
     niet hier: de polslaag toont dezelfde wachttijd aan een gast, en die kan
     niet bij een functie die in een leveranciersroute wordt gemaakt. */
  const { bereidingsMinuten } = require('../../../kern/horeca/keukenlaag');
  /* De cadans rekent TERUG vanaf het serveermoment; het bord hieronder rekent
     vooruit vanaf de vrijgave. Allebei nodig, en allebei op dezelfde regels:
     `loopt`/`norm` zeggen wat er al mis is, `startOm`/`baan` zeggen wat er nu
     moet gebeuren. Zie kern/horeca/cadans.js en HORECA.md. */
  const cadanslaag = require('../../../kern/horeca/cadans');
  const stappenlaag = require('../../../kern/horeca/stappen');
  /* De stoel hoort op de bon. Een gang komt samen de deur uit (punt 3
     hieronder), maar bij de tafel moet elk bord bij de juiste persoon staan --
     en dan is "gastNr 3" een nummer waar een runner niets aan heeft. De naam
     erbij komt uit kern/horeca/gezelschap.js, want daar staat wie er zit. */
  const gezelschap = require('../../../kern/horeca/gezelschap')({ horeca, schoon });
  const paslaag = require('../../../kern/horeca/pas')({ horeca, schoon });
  /* De stempels bij een standwissel staan in keukenlaag.js en niet hier: de pas
     geeft een hele gang in een tik uit, en twee plekken die `stand` zetten,
     zetten op een dag niet meer dezelfde tijdstempels erbij (LAT-regel 4). */
  const { zetStand } = require('../../../kern/horeca/keukenlaag');
  const minutenSinds = (at) => at ? Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60000)) : 0;

  /* Een regel zoals de keuken hem ziet. `loopt` telt vanaf de vrijgave door de
     zaal; is die er niet, dan telt hij niet mee op het scherm -- de keuken
     hoort niet te beginnen aan een gang die nog niet vrij is. */
  function bord(h, rek, regel) {
    const minuten = minutenSinds(regel.startAt || regel.vrijAt);
    const norm = bereidingsMinuten(h, regel);
    return {
      rekeningId: rek.id, regelId: regel.id, tafel: rek.tafel, kanaal: rek.kanaal,
      gast: rek.naam, gasten: rek.gasten, kamer: rek.kamer || null,
      naam: regel.naam, aantal: regel.aantal, gang: regel.gang, station: regel.station || 'warm',
      allergie: regel.allergie || null, notitie: regel.notitie || null,
      gastNr: regel.gastNr, stoel: gezelschap.handleVan(rek, regel.gastNr),
      stand: regel.stand, besteldAt: regel.at, vrijAt: regel.vrijAt || null, serveerOm: regel.serveerOm || null,
      loopt: minuten, norm, over: Math.max(0, minuten - norm),
      urgentie: minuten > norm + 5 ? 'te laat' : minuten > norm ? 'let op' : 'op tijd'
    };
  }

  kern.horecaBord = bord;

  /* ---------- het scherm van een station ---------- */
  app.post('/api/supplier/horeca/keuken/bord', supplierAuth, (req, res) => {
    const h = H(req.supplier.code);
    const station = schoon(req.body.station, 30);
    const rijen = [];
    for (const rek of Object.values(h.rekeningen)) {
      if (rek.status !== 'open' && rek.status !== 'betaald') continue;
      for (const regel of (rek.regels || [])) {
        if (!regel.vrijAt) continue;               // nog niet vrijgegeven door de zaal
        if (regel.stand === 'uitgegeven') continue; // van het bord af
        /* Wacht deze gastbestelling nog op een mens (allergie, plafond), dan
           hoort de keuken er niet aan te beginnen. De belofte "een ernstige
           allergie gaat eerst langs een medewerker" is anders alleen een
           melding op een scherm en geen grendel. */
        if (regel.bevestiging === 'wacht') continue;
        /* WELK STATION ZIET DIT GERECHT. Met bereidingsstappen is dat elk
           station dat eraan werkt en niet alleen dat van de regel -- een
           tournedos met een grill-stap die op het warme bord staat, is precies
           de fout die de stappen moesten oplossen. Zonder stappen verandert er
           niets (kern/horeca/stappen.js). */
        const mijne = stappenlaag.stationsVanRegel(h, regel);
        if (station && !mijne.includes(String(station).toLowerCase())) continue;
        const rij = bord(h, rek, regel);
        /* WIE MAG DE STAND ZETTEN: het LAATSTE station, want daar verlaat het
           gerecht de keuken richting de pas. Zou de grill "klaar" mogen melden
           terwijl de saus nog moet, dan staat er een bord bij de pas dat niet af
           is. Elk ander station ziet zijn eigen stap en kijkt verder mee. */
        rij.eigenaarStation = stappenlaag.eigenaarStation(h, regel);
        rij.magZetten = !station || String(station).toLowerCase() === rij.eigenaarStation;
        rij.mijnStap = station ? stappenlaag.stapVoorStation(h, regel, station) : null;
        rijen.push(rij);
      }
    }
    /* De cadans erbij, per regel. Additief: geen bestaand veld verandert, dus
       een scherm dat hem nog niet kent, blijft precies werken zoals het deed. */
    const cadans = new Map(cadanslaag.cadansVanZaak(h).map(r => [r.regelId, r]));
    for (const r of rijen) {
      const c = cadans.get(r.regelId);
      if (!c) continue;
      r.baan = c.baan; r.startOm = c.startOm; r.startOver = c.startOver;
      r.doelOm = c.doelOm; r.doelOver = c.doelOver; r.passOm = c.passOm;
      r.gangCompleet = c.gangCompleet; r.samenMet = c.samenMet; r.cadans = c.rekensom;
      /* De bereidingsstappen, elk met hun eigen startmoment (kern/horeca/stappen.js).
         `null` als de zaak er geen heeft vastgelegd -- en dan is er niets
         veranderd aan wat dit bord altijd al toonde. */
      r.stappen = c.stappen; r.stations = c.stations;
    }
    /* Volgorde: wat het eerst AAN moet, staat bovenaan. Waar geen cadans is
       (een regel zonder vrijgave haalt het bord niet, maar wees voorzichtig),
       valt hij terug op de oude volgorde: afgesproken serveertijd, dan wie het
       langst loopt. Bewust NIET op wie het duurst is. */
    rijen.sort((a, b) =>
      (a.startOm && b.startOm ? Date.parse(a.startOm) - Date.parse(b.startOm) : 0) ||
      String(a.serveerOm || '~').localeCompare(String(b.serveerOm || '~')) || b.loopt - a.loopt);
    /* `perStation` telt op WELKE BORDEN een gerecht staat, en dat is met
       stappen meer dan een. Op het station van de REGEL tellen geeft hier het
       verkeerde getal: de grill ziet dan nul terwijl er acht minuten
       grillwerk op zijn bord staat. */
    const stations = { __proto__: null };
    for (const r of rijen) {
      for (const st of stappenlaag.stationsVanRegel(h, { naam: r.naam, station: r.station })) {
        stations[st] = (stations[st] || 0) + 1;
      }
    }
    res.json({ ok: true, station: station || 'alle', aantal: rijen.length, bonnen: rijen.slice(0, 200),
      perStation: stations, teLaat: rijen.filter(r => r.urgentie === 'te laat').length,
      banen: cadanslaag.banen(rijen), standen: REGELSTANDEN });
  });

  /* ---------- een regel doorzetten ---------- */
  app.post('/api/supplier/horeca/keuken/stand', supplierAuth, (req, res) => {
    /* Hlees en niet H: dat laatste zet de doos van een zaak neer zodra iemand
       ernaar vraagt, ook als het verzoek daarna met een 404 terug moet. Staat de
       bon er wel, dan is dit de ECHTE doos (zie kern/horeca.js). */
    const h = Hlees(req.supplier.code);
    const rek = require('../../../kern/util').eigenVeld(h.rekeningen, req.body.rekeningId);
    const regel = rek && (rek.regels || []).find(x => x.id === String(req.body.regelId || ''));
    if (!regel) return res.status(404).json({ error: 'Die bon staat niet meer op het bord.' });
    const naar = String(req.body.stand || '');
    if (!REGELSTANDEN.includes(naar)) return res.status(400).json({ error: 'Onbekende stand. Kies uit: ' + REGELSTANDEN.join(', ') + '.' });
    const van = regel.stand;
    const vooruit = REGELSTANDEN.indexOf(naar) > REGELSTANDEN.indexOf(van);
    if (!vooruit && !schoon(req.body.reden, 120))
      return res.status(400).json({ error: 'Terugzetten van "' + van + '" naar "' + naar + '" kan, maar noteer waarom; dat blijft op de bon staan.' });
    zetStand(regel, naar, nu());
    /* Ging de laatste regel van een gang de deur uit, dan hoort de claim van de
       pas niet te blijven staan. */
    if (naar === 'uitgegeven') paslaag.ruimOp(rek);
    if (!vooruit) regel.correcties = (regel.correcties || []).concat([{ van, naar, reden: schoon(req.body.reden, 120), at: nu(), door: req.actor.name }]).slice(-10);
    save();
    sseToSupplier(req.supplier.code, 'sync', { scope: 'keuken' });
    res.json({ ok: true, regel: bord(h, rek, regel) });
  });
};
