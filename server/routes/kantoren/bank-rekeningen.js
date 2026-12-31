/* Kantoren, deel "bank-rekeningen": de dagelijkse bankzaken vanuit de
   backoffice -- rekeningen openen, rood-staan-ruimte, bevriezen, afschriften,
   de spaarrente en de renteronde, kredietbesluiten, de salarisrun en de
   incasso.

   De REGIE (de drie-standen-knop, het vier-ogen-principe daarop en de noodstop)
   staat in ./bank.js. Dat is een ander soort handeling: die verandert WAT RTG
   Bank is, deze voeren uit wat hij doet. Afgesplitst toen bank.js de 10 KB
   passeerde.

   `naam(req)` komt uit ./bank.js mee via de context: wie er handelt komt uit de
   sessie, nooit uit req.body. Zie de toelichting daar.

   TWEE DEUREN IN DIT BESTAND, EN DE SCHEIDSLIJN IS UITVOEREN TEGENOVER LEZEN.
   Zes knoppen hier verplaatsen geld of verlenen een recht -- een rekening
   openen, rood-staan-ruimte geven, bevriezen, krediet toekennen, de salarisrun
   uitbetalen, incasseren -- en die staan achter `kluisAuth`: die vraagt geen
   extra recht maar een NAAM, want een spoor dat eindigt bij een gedeelde code
   is geen spoor. De rest (het kredietbord, het salarisvoorstel, het afschrift,
   de tarieven) blijft achter de gedeelde `officeAuth`, en dat is een besluit en
   geen vergeetachtigheid: KANTOORMACHT.md zet ENFORCE_EXECUTE bewust vóór
   ENFORCE_READ, omdat lezen élk scherm raakt voor de kleinste risicoreductie.
   Verhuist er ooit een, dan zakt test/bankdeuren.test.js. */
const { KANTOOR } = require('../../kern/bank/eigendom');

module.exports = (ctx) => {
  const { app, officeAuth, kluisAuth, veilig, afdelingen, sseToOffice, kern, naam, tweedeHand } = ctx;
  const bank = kern.bank;
  const sync = () => sseToOffice('sync', { scope: 'bank' });

  app.post('/api/office/bank/rekening/open', kluisAuth, async (req, res) => {
    const idem = req.body.idem || req.body.idempotentieSleutel;
    if (typeof idem !== 'string' || !idem.trim() || idem.length > 200)
      return res.status(400).json({ error: 'Een geldige herhaalsleutel is verplicht om een rekening te openen.' });
    if (!req.officeKey) return res.status(403).json({ error: 'Een herleidbare kantoormedewerker is vereist.' });
    try { const r = await bank.rekeningOpen({ codenaam: req.body.codenaam, soort: req.body.soort, naam: req.body.naamRek, wie: 'kantoor', idem, kantoorActor: req.officeKey });
      if (r.ok && !r.herhaald) { afdelingen.audit(naam(req), 'Bankrekening geopend voor ' + r.rekening.iban); sync(); }
      r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r);
    } catch (e) { res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  });
  app.post('/api/office/bank/rekening/rood', kluisAuth, (req, res) => veilig(res, () => {
    /* HET LIJF WORDT HIER GEKEURD EN NIET PAS BIJ DE BEVESTIGING. Een aanvraag
       die vastloopt op een onbekend IBAN of een bedrag buiten de grenzen, hoort
       de aanvrager meteen te zien -- niet de collega die tien minuten later
       bevestigt en dan een fout krijgt die niet de zijne is. */
    const keur = bank.rekeningRoodKeur(String(req.body.iban || ''), req.body.euro);
    if (keur.error) return keur;
    return tweedeHand.vraag({
      actie: 'bank.rood',
      lijf: { iban: String(req.body.iban || ''), euro: req.body.euro },
      onderwerp: String(req.body.iban || ''),
      door: req.officeKey
    });
  }));
  app.post('/api/office/bank/rekening/bevries', kluisAuth, (req, res) => veilig(res, () => {
    /* KANTOOR en geen lege plek. Deze aanroep leunde erop dat een ONTBREKENDE
       codenaam de eigendomscontrole oversloeg; dat is nu geen vrijbrief meer
       (zie server/kern/bank/eigendom.js). Het kantoor zegt voortaan wie het is. */
    const r = bank.rekeningBevries(String(req.body.iban || ''), req.body.aan === true, KANTOOR);
    if (r.ok) { afdelingen.audit(naam(req), 'Rekening ' + r.iban + ' ' + (r.bevroren ? 'bevroren' : 'ontdooid')); sync(); }
    return r;
  }));
  app.post('/api/office/bank/afschrift', officeAuth, (req, res) => veilig(res, () => bank.afschrift({ iban: String(req.body.iban || ''), limit: Number(req.body.limit) || 50, offset: Number(req.body.offset) || 0 })));

  // de renteronde met de hand draaien (normaal een dagelijkse achtergrondronde)
  app.post('/api/office/bank/rente', officeAuth, async (req, res) => {
    const r = await bank.bankRenteRonde(req.body && req.body.dagen != null ? { dagen: Number(req.body.dagen) } : {});
    veilig(res, () => {
      if (r.ok && r.bijgeschrevenCenten > 0) { afdelingen.audit(naam(req), 'Spaarrente bijgeschreven: € ' + (r.bijgeschrevenCenten / 100).toFixed(2) + ' op ' + r.rekeningen + ' rekening(en)'); sync(); }
      return r;
    });
  });

  /* Krediet: de openstaande leningaanvragen en het besluit. Een mens beslist,
     nooit de AI. Afwijzen kan een medewerker alleen; goedkeuren is een AANVRAAG die een
     tweede mens bevestigt, en pas dan stort ./bank-tweedehand.js de hoofdsom. */
  app.post('/api/office/bank/krediet', officeAuth, (req, res) => veilig(res, () => bank.bankKredietOpenstaand()));
  app.post('/api/office/bank/krediet/besluit', kluisAuth, async (req, res) => {
    const id = String(req.body.id || '');
    if (req.body.akkoord === true) return veilig(res, () => {
      const keur = bank.bankKredietKeur(id);
      if (keur.error) return keur;
      const onderwerp = id + ' · € ' + (keur.krediet.bedragCenten / 100).toFixed(2);
      if (tweedeHand.open().aanvragen.some(a => a.actie === 'bank.krediet' && a.onderwerp === onderwerp))
        return { status: 409, error: 'Deze lening wacht al op een tweede goedkeurder.' };
      const r = tweedeHand.vraag({ actie: 'bank.krediet', lijf: { id }, onderwerp, door: req.officeKey });
      if (r.ok) { afdelingen.audit(naam(req), 'Goedkeuring van kredietaanvraag ' + id + ' aangevraagd; wacht op een tweede handtekening'); sync(); }
      return r;
    });
    const r = await bank.bankKredietBesluit({ id, akkoord: false });
    veilig(res, () => {
      if (r.ok) { afdelingen.audit(naam(req), 'Kredietaanvraag ' + r.krediet.id + ' afgewezen'); sync(); }
      return r;
    });
  });

  /* Salarisrun gekoppeld aan de personeelskosten: het voorstel rekent de
     geklokte maanduren van een zaak om naar posten (zelfde uurloon als het
     fiscale bord, gematcht op de lid-koppeling van het personeel); de run
     voert dat voorstel uit vanaf een gekozen bronrekening, door dezelfde
     batch-voorcontrole als elke bulkbetaling. */
  app.post('/api/office/bank/salaris/voorstel', officeAuth, (req, res) => veilig(res, () =>
    bank.bankSalarisVoorstel({ zaak: req.body.zaak })));
  /* DE SALARISRUN LOOPT VIA DE LOONRUN, EN NERGENS OMHEEN.

     Hier stond: haal het voorstel uit de geklokte uren en betaal die posten
     uit. Die posten waren BRUTO -- uren x uurloon -- dus er ging loon de deur
     uit zonder ingehouden loonheffing, zonder loonstrook, zonder vier ogen en
     zonder aangifte. Ondertussen maakt kern/payroll precies het goede bestand
     (netto per persoon, alleen uit een DEFINITIEVE run, met twee controles op
     het totaal) en betaalde niemand het uit. Twee administraties van hetzelfde
     loon, en de verkeerde had de knop.

     Nu levert de loonrun de BEDRAGEN en de bank de BESTEMMINGEN: de payroll
     kent staffId's en netto's, de bank weet welk personeelslid aan welk
     RTG-lid hangt en welke rekening dat lid heeft. Elk levert wat hij echt
     weet, en niemand rekent het werk van de ander na. */
  app.post('/api/office/bank/salaris/run', kluisAuth, async (req, res) => {
    const runId = String((req.body || {}).runId || '');
    if (!runId) { veilig(res, () => ({ status: 400,
      error: 'Een salarisrun betaalt een definitieve loonrun uit; geef de runId mee. Uitbetalen op geklokte uren zou het brutoloon overmaken.' })); return; }
    const run = kern.payrollOS.run.haal(runId);
    if (!run) { veilig(res, () => ({ status: 404, error: 'Die loonrun bestaat niet.' })); return; }

    const reks = bank.bankSalarisRekeningen({ zaak: run.code, staffIds: run.stroken.map(s => s.staffId) });
    if (reks.error) { veilig(res, () => reks); return; }
    /* Het betaalbestand controleert zelf of de run definitief is en of het
       totaal klopt met de run en met het loonjournaal. Die controles hier
       overdoen zou een tweede oordeel opleveren dat kan afwijken; dit is er
       een dat kan weigeren, en dan gaat er niets. */
    const best = kern.payrollOS.journaal.betaalbestand(run, reks.rekeningen);
    if (best.error) { veilig(res, () => best); return; }
    const bestand = best.bestand;
    if (!bestand.posten.length) { veilig(res, () => ({ status: 400, error: 'Niemand met een netto bedrag om uit te betalen.' })); return; }

    const posten = bestand.posten.map(p => ({ naarIban: p.iban, centen: p.centen, oms: 'Salaris ' + run.periode }));
    // zelfde reden als hierboven: het kantoor maakt zich kenbaar
    /* DE SLEUTEL IS DE LOONRUN ZELF, en niet iets dat de client meestuurt.

       De geldgrens in lib/idem.js weigert een batch zonder sleutel, en dat is
       hier geen hindernis maar een verbetering: een loonrun hoort exact een keer
       te worden uitbetaald, en die eigenschap zit in de runId. Een sleutel van
       de client zou zwakker zijn -- twee kantoormedewerkers die allebei op
       "uitbetalen" drukken sturen twee verschillende sleutels en betalen twee
       keer. Zo kan dat niet meer. */
    const r = await bank.bankSalarisRun({ vanIban: String(req.body.vanIban || ''), posten, codenaam: KANTOOR,
      idem: 'loonrun:' + run.id });
    veilig(res, () => {
      if (r.ok) { afdelingen.audit(naam(req), 'Salarisrun ' + run.code + ' (' + run.periode + ') uit loonrun ' + run.id + ': ' +
        r.geboekt + ' netto loonbetaling(en), € ' + (r.totaalCenten / 100).toFixed(2)); sync(); }
      return r.ok ? { ...r, zaak: run.code, periode: run.periode, runId: run.id,
        betaalbestandId: bestand.id, terugtevorderenCenten: bestand.terugtevorderenCenten,
        zonderKoppeling: reks.zonderRekening } : r;
    });
  });

};
