/* Kantoren, deel "bank-bevoegd": wat er onderweg is naar buiten, en wat RTG
   zelf mag. Twee vragen die bij elkaar horen en niet bij de regie.

   De RECONCILIATIE (de betaalopdrachten) staat hier omdat ze over dezelfde
   grens gaat als de bevoegdheid: die tussen RTG en de buitenwereld. De
   sluitcontrole in ./bank.js kijkt naar binnen -- kloppen de boekingen
   onderling -- en kan per definitie niet zien of er ook echt geld is vertrokken;
   een boeking naar extern:sepa sluit ook als de rail hem nooit heeft
   aangenomen. Wie hier een oplopend getal ziet, kijkt naar een storing bij de
   rail en niet naar een fout in de boekhouding.

   De BEVOEGDHEID is bewust een REGISTRATIE en geen knop: wie een vergunning kan
   aanzetten alsof het een instelling is, heeft geen vergunning maar een
   instelling. Vastleggen staat daarom achter de boardroom (een persoon), lezen
   achter de kantoorcode (het werk).

   `naam(req)` komt uit ./bank.js mee via de context: wie er handelt komt uit de
   sessie, nooit uit req.body. Zie de toelichting daar. */
module.exports = (ctx) => {
  const { app, officeAuth, boardroomAuth, veilig, afdelingen, sseToOffice, kern, naam,
          zwaar, boardroomUser } = ctx;
  const bank = kern.bank;
  const sync = () => sseToOffice('sync', { scope: 'bank' });

  app.post('/api/office/bank/opdrachten', officeAuth, (req, res) => veilig(res, () => ({
    ...bank.bankOpdrachten({ limit: Number(req.body.limit) || 50, status: req.body.status, bron: req.body.bron }),
    open: bank.bankOpdrachtenOpen()
  })));
  // met de hand een ronde draaien (de tik doet dit vanzelf elke minuut)
  app.post('/api/office/bank/opdrachten/ronde', officeAuth, async (req, res) => {
    const r = await bank.bankOpdrachtenRonde({});
    if (r.gedaan) afdelingen.audit(naam(req), 'RTG Bank opdrachtenronde met de hand: ' + r.gedaan + ' ingediend, ' + r.opgegeven + ' opgegeven');
    res.json(r);
  });
  /* Het afschrift van de bank naast de rij (kern/betaalopdracht/afschrift.js). Leest
     alleen: sluiten gaat met vier ogen via ./bank-afstemming.js. Het bestand zelf wordt
     niet bewaard; de controlesom staat in het auditlog, zodat na te gaan is welk bestand
     er is vergeleken. */
  app.post('/api/office/bank/opdrachten/afschrift', officeAuth, (req, res) => veilig(res, () => {
    const maand = String(req.body.maand || '');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(maand)) return { status: 400, error: 'Kies de maand van het afschrift.' };
    const gelezen = require('../../kern/bankingos/bankbestand').lees(req.body.bestand, maand);
    if (gelezen.error) return gelezen;
    const uit = bank.bankOpdrachtenAfschrift(gelezen.rijen, { vanaf: maand + '-01', tot: maand + '-31' });
    afdelingen.audit(naam(req), 'Bankafschrift ' + maand + ' naast de betaalopdrachten gelegd (' + gelezen.bestand.sha256.slice(0, 16) +
      '): ' + uit.klopt + ' klopt, ' + uit.sluitbaar.length + ' te bevestigen, ' + uit.aandacht + ' vraagt aandacht');
    return Object.assign(uit, { maand, bestand: gelezen.bestand });
  }));
  /* Een opgegeven opdracht opnieuw indienen. Dat is een BESLUIT van het
     kantoor -- de automaat heeft het al zes keer geprobeerd en het geld is
     teruggeboekt -- dus hij komt in het auditlog en niet stil door. */
  app.post('/api/office/bank/opdrachten/opnieuw', officeAuth, async (req, res) => {
    const r = await bank.bankOpdrachtOpnieuw(String(req.body.id || ''));
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    afdelingen.audit(naam(req), 'RTG Bank betaalopdracht ' + r.id + ' met de hand opnieuw ingediend (' + r.status + ')');
    sync();
    res.json(r);
  });

  app.post('/api/office/bank/bevoegdheid', officeAuth, (req, res) => veilig(res, () => kern.bevoegd.matrix({ land: req.body.land })));
  app.post('/api/office/bank/vergunning', boardroomAuth, (req, res) => veilig(res, () => {
    const r = kern.bankVergunningZet({ soort: req.body.soort, nummer: req.body.nummer, entiteit: req.body.entiteit,
      landen: req.body.landen, tot: req.body.tot, wie: naam(req) });
    if (r.ok) {
      afdelingen.audit(naam(req), r.vergunning
        ? 'RTG Bank-vergunning vastgelegd: ' + r.vergunning.soort + ' (' + (r.vergunning.nummer || 'zonder nummer') + ')'
        : 'RTG Bank-vergunning INGETROKKEN -- de eigen rails clearen niet meer');
      sync();
    }
    return r;
  }));
  app.post('/api/office/bank/partnerrail', officeAuth, (req, res) => veilig(res, () => {
    const r = kern.bankPartnerRailZet({ rail: String(req.body.rail || ''), aan: req.body.aan === true });
    if (r.ok) { afdelingen.audit(naam(req), 'Partnerrail ' + req.body.rail + ' ' + (req.body.aan === true ? 'aan' : 'uit')); sync(); }
    return r;
  }));

  /* HET GELDMODEL (kern/bankregie/geldmodel.js): een partner bewaart het geld, het
     gaat direct naar de zaak, of het blijft binnen RTG. Het pad heet nog naar de
     terugstortstand, die uit het model volgt. De enige knop in dit huis die niet
     regelt wat RTG doet maar wat RTG JURIDISCH IS: krijgen leden hun saldo terug (dan is aangehouden
     saldo elektronisch geld) of niet (dan is het een gesloten circuit, een
     beperkt netwerk).

     Achter de BOARDROOM-poort en niet achter de gewone kantoorpoort, zoals de
     vergunning. Een medewerker kan een partnerrail uitzetten -- dat is
     bedrijfsvoering; hij hoort de juridische positie van het huis niet te kunnen
     verleggen. De auditregel zegt daarom niet alleen WAT er is omgezet maar ook
     wat dat betekent, want dat is precies het stuk dat je later terug wilt
     kunnen lezen. */
  /* DE VINGER OP DE JURIDISCHE POSITIE. CLAUDE.md zegt het met zoveel woorden:
     deze schakelaar *ís* de juridische stand van het huis -- `gesloten` maakt
     van het saldo een besluit met een grond, `open` maakt RTG uitgever van
     elektronisch geld. Zo'n omzetting hoort niet te kunnen uit een sessie die
     iemand open liet staan, dus hij vraagt de passkey opnieuw. */
  app.post('/api/office/bank/terugstorting', boardroomAuth, async (req, res) => {
    const bewijs = await zwaar.eis(boardroomUser(req), 'eigenaar-terugstorting',
      zwaar.sessieSleutel(req), req, 'Het omzetten van het geldmodel');
    if (bewijs.error) return zwaar.stuur(res, bewijs);
    return veilig(res, async () => {
      const r = await kern.bankGeldmodelZet({ model: req.body.model, tegoedGezien: req.body.tegoedGezien === true, wie: naam(req),
        audit: (u) => { if (!u.ongewijzigd) return afdelingen.audit(naam(req), 'Geldmodel van "' + u.van + '" naar "' + u.geldmodel + '" gezet. ' + u.uitleg); } });
      if (r.ok && !r.ongewijzigd) sync();
      return r;
    });
  });

  /* DE CADEAUBON VAN RTG (kern/cadeaubon.js, besluit C14). Een bon die ook bij
     zaken te besteden is, is elektronisch geld; de schakelaar IS die positie, en
     staat daarom naast de terugstortstand, achter dezelfde boardroom en met
     dezelfde verse passkey. Het beeld zegt ook wat de bevoegdheidsvraag ervan
     vindt, want de schakelaar alleen is niet genoeg: open zonder vergunning
     weigert nog steeds. */
  app.post('/api/office/cadeaubon', boardroomAuth, (req, res) =>
    res.json(Object.assign({ ok: true, uitgifte: kern.bevoegd.mag('RTG_CADEAUBON') }, kern.cadeaubonBeeld())));
  app.post('/api/office/cadeaubon/stand', boardroomAuth, async (req, res) => {
    const bewijs = await zwaar.eis(boardroomUser(req), 'eigenaar-cadeaubon',
      zwaar.sessieSleutel(req), req, 'Het omzetten van de cadeaubon');
    if (bewijs.error) return zwaar.stuur(res, bewijs);
    return veilig(res, () => {
      const r = kern.cadeaubonStandZet({ stand: String((req.body || {}).stand || ''), wie: naam(req) });
      if (r.ok && !r.ongewijzigd) { afdelingen.audit(naam(req), 'De cadeaubon op "' + r.stand + '" gezet. ' + r.uitleg); sync(); }
      return r.ok ? Object.assign(r, { uitgifte: kern.bevoegd.mag('RTG_CADEAUBON') }) : r;
    });
  });
};
