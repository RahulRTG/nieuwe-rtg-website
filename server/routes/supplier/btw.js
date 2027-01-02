/* Domein "supplier" (deelmodule): DE BTW-AANGIFTE van de zaak.

   Vier handelingen op de motor in kern/fiscaal/btwaangifte.js: opmaken uit het
   factuurregister, teruglezen, indienen vastleggen en corrigeren.

   TWEE GRENZEN DIE HIER NIET MOGEN VERVAGEN -- dezelfde twee als bij de
   loonaangifte van de werkgever (routes/payroll-os-zaak.js):

   1. DE ZAAK KOMT UIT HET TOKEN, niet uit het verzoek. Een zaakcode in het lijf
      zou betekenen dat elke manager de btw-aangifte van de buurman opvraagt --
      en die bevat zijn complete omzet per tarief.
   2. ALLEEN EEN MANAGER. Dit is de aangifte waar de zaak op wordt afgerekend;
      dat is dezelfde lat als de rest van het financiele bord (./financien.js).

   EN EEN VERSCHIL MET DE LOONAANGIFTE, met opzet. Daar dient het RTG-kantoor in
   en leest de werkgever alleen mee, want RTG voert die administratie. Hier is de
   ondernemer zelf de belastingplichtige: hij maakt op, hij controleert, hij
   dient in. Dat is ook wat het btw-draaiboek hem belooft
   (kern/automatisering.js): Rahul zet klaar en herinnert, en dient nooit voor
   iemand in. Er is hier dus bewust GEEN kantoorroute die dat overneemt. */
module.exports = (kern) => {
  const { app, btwAangifte, overheid, herkomst, aansluiting, preflight, supplierAuth, schoon } = kern;
  if (!btwAangifte) return;

  const antwoord = (res, r) => (r && r.error) ? res.status(r.status || 400).json(r) : res.json(r);
  const managerOf = (req, res) => {
    if (!req.actor || !req.actor.manager) { res.status(403).json({ error: 'Alleen voor management.' }); return null; }
    return req.actor.name || 'manager';
  };

  /* Opmaken (of, zolang de periode loopt, bijwerken). `correctie: true` maakt de
     correctie op een al ingediende aangifte; de motor weigert allebei de
     verkeerde volgordes. */
  app.post('/api/supplier/btw/opmaken', supplierAuth, (req, res) => {
    const door = managerOf(req, res); if (!door) return;
    const b = req.body || {};
    antwoord(res, btwAangifte.maak(req.supplier, schoon(b.periode, 10), door, { correctie: b.correctie === true }));
  });

  /* Teruglezen: alleen de eigen zaak, uit het token. */
  app.post('/api/supplier/btw/aangiftes', supplierAuth, (req, res) => {
    const door = managerOf(req, res); if (!door) return;
    const b = req.body || {};
    res.json({ ok: true, lopendePeriode: btwAangifte.lopendePeriode(),
      aangiftes: btwAangifte.vanZaak(req.supplier.code, schoon(b.jaar, 4) || null) });
  });

  /* Een aangifte in detail. De eigendomscontrole staat hier en niet in de motor:
     die kent geen sessies. Een aangifte van een andere zaak bestaat voor deze
     zaak niet -- vandaar 404 en niet 403, want ook het BESTAAN ervan is
     omzetinformatie van een ander. */
  app.post('/api/supplier/btw/aangifte', supplierAuth, (req, res) => {
    const door = managerOf(req, res); if (!door) return;
    const a = btwAangifte.haal(String((req.body || {}).id || ''));
    if (!a || a.code !== String(req.supplier.code).toUpperCase())
      return res.status(404).json({ error: 'Deze aangifte kennen we niet.' });
    res.json({ ok: true, aangifte: a });
  });

  /* Indienen vastleggen. Het kenmerk is wat de Belastingdienst teruggaf; RTG
     verzendt niets. De motor weigert een periode die nog loopt, een aangifte die
     al is ingediend, en cijfers die sinds het opmaken zijn veranderd. */
  app.post('/api/supplier/btw/indienen', supplierAuth, (req, res) => {
    const door = managerOf(req, res); if (!door) return;
    const b = req.body || {};
    const a = btwAangifte.haal(String(b.id || ''));
    if (!a || a.code !== String(req.supplier.code).toUpperCase())
      return res.status(404).json({ error: 'Deze aangifte kennen we niet.' });
    antwoord(res, btwAangifte.dienIn(a.id, door, schoon(b.kenmerk, 40)));
  });

  /* ---- de naheffing die de Belastingdienst oplegde (kern/overheid/naheffing.js) ----

     De zaak leest hier ZIJN naheffingen en maakt er bezwaar tegen. Concepten
     zitten er niet bij: een concept is een gedachte van het kantoor en nog geen
     besluit, en iets bekendmaken dat nog niet is vastgesteld zou de zaak laten
     schrikken van iets wat misschien nooit komt. Dat filter staat in de motor,
     niet hier.

     Zoals overal: de zaakcode komt uit het TOKEN. Een code in het lijf zou
     betekenen dat elke manager de naheffingen van de buurman opvraagt, en daar
     staat zijn omzet in. */
  app.post('/api/supplier/btw/naheffingen', supplierAuth, (req, res) => {
    const door = managerOf(req, res); if (!door) return;
    if (!overheid) return res.status(503).json({ error: 'De overheidslaag draait niet.' });
    res.json(overheid.naheffingVanZaak(req.supplier.code));
  });

  /* Betalen. Hier beweegt ECHT geld: van de zakelijke rekening van de zaak naar
     de Belastingdienst, als dubbele boeking in het grootboek van RTG Bank. De
     naheffing gaat pas op betaald als die boeking is gelukt -- en de motor zegt
     zelf waarom het niet lukte (bank nog niet live, geen zakelijke rekening, te
     weinig saldo). Die tekst geven we ongeschonden door: dat is precies wat de
     ondernemer moet lezen. */
  app.post('/api/supplier/btw/naheffing/betaal', supplierAuth, async (req, res) => {
    const door = managerOf(req, res); if (!door) return;
    if (!overheid) return res.status(503).json({ error: 'De overheidslaag draait niet.' });
    try { antwoord(res, await overheid.naheffingBetaal(req.supplier.code, String((req.body || {}).id || ''))); }
    catch (e) { console.error('[naheffing-betaal]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  });

  app.post('/api/supplier/btw/naheffing/bezwaar', supplierAuth, (req, res) => {
    const door = managerOf(req, res); if (!door) return;
    if (!overheid) return res.status(503).json({ error: 'De overheidslaag draait niet.' });
    const b = req.body || {};
    antwoord(res, overheid.naheffingBezwaar(req.supplier.code, String(b.id || ''), schoon(b.reden, 800)));
  });

  /* ---- de bewijsketen (kern/fiscaal/herkomst.js) ----

     DEZELFDE TWEE GRENZEN als hierboven: de zaak komt uit het token en het is
     managerwerk. Een verklaring vouwt de complete omzet per tarief open, met de
     factuurnummers eronder -- dat is zo mogelijk gevoeliger dan de aangifte
     zelf, dus daar hoort geen ruimere poort omheen.

     `verklaar` mag over ELKE periode, ook een lopende: het is een overzicht en
     geen aangifte, en juist tijdens het kwartaal wil je zien wat er staat.
     `herbouw` gaat over een BESTAANDE aangifte en haalt hem zelf op, zodat er
     geen bedragen uit het verzoek in de vergelijking kunnen komen. */
  app.post('/api/supplier/btw/verklaar', supplierAuth, (req, res) => {
    const door = managerOf(req, res); if (!door) return;
    if (!herkomst) return res.status(503).json({ error: 'De bewijsketen draait niet.' });
    antwoord(res, herkomst.verklaar(req.supplier, schoon((req.body || {}).periode, 10)));
  });

  /* WAT GEBEURT ER ALS IK INDIEN. Dezelfde vragen die `indienen` straks stelt,
     maar voor de klik -- zodat de ondernemer niet eerst een kenmerk intikt om
     daarna te horen dat de cijfers zijn veranderd. De uitslag komt uit dezelfde
     routines; dit scherm controleert niets zelf. */
  app.post('/api/supplier/btw/preflight', supplierAuth, (req, res) => {
    const door = managerOf(req, res); if (!door) return;
    if (!preflight) return res.status(503).json({ error: 'De pre-flight draait niet.' });
    const b = req.body || {};
    const a = btwAangifte.haal(String(b.id || ''));
    if (!a || a.code !== String(req.supplier.code).toUpperCase())
      return res.status(404).json({ error: 'Deze aangifte kennen we niet.' });
    res.json(preflight.keur('btw.indienen',
      { aangifte: a, kenmerk: schoon(b.kenmerk, 60), getekendDoor: [door] }));
  });

  /* De afsluiting van een periode: hoeveel van dit geld is bewezen, hoeveel
     wijkt af, en hoeveel valt onder geen enkele controle. Die laatste is de
     reden dat dit scherm bestaat -- ontbrekende dekking ziet er in elk
     dashboard uit als nul. */
  app.post('/api/supplier/btw/afsluiting', supplierAuth, (req, res) => {
    const door = managerOf(req, res); if (!door) return;
    if (!aansluiting) return res.status(503).json({ error: 'De afsluiting draait niet.' });
    antwoord(res, aansluiting.sluiting(req.supplier, schoon((req.body || {}).periode, 10)));
  });

  app.post('/api/supplier/btw/herbouw', supplierAuth, (req, res) => {
    const door = managerOf(req, res); if (!door) return;
    if (!herkomst) return res.status(503).json({ error: 'De bewijsketen draait niet.' });
    const a = btwAangifte.haal(String((req.body || {}).id || ''));
    /* De eigen zaak, uit het token. Zonder deze regel is elk aangifte-id van
       elke zaak te herbouwen, en dan lekt deze route de omzet van de buurman. */
    if (!a || a.code !== String(req.supplier.code).toUpperCase())
      return res.status(404).json({ error: 'Deze aangifte kennen we niet.' });
    antwoord(res, herkomst.herbouw(a));
  });
};
