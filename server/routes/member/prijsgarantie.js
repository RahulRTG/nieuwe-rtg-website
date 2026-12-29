/* DE MELDKNOP VAN DE LEDENPRIJSGARANTIE.

   De voorwaarden beloven: "Ziet u het bij de zaak zelf toch goedkoper, meld het
   via de app: de partner past de prijs aan en het verschil wordt voor u
   rechtgezet." Het plafond was gebouwd, deze knop niet (PRIJZEN.md 4.11).

   Drie kanten, drie poorten:
   - het LID meldt en ziet zijn eigen meldingen
   - de ZAAK erkent of betwist, en ziet alleen die van haarzelf
   - het KANTOOR komt erbij als het vastloopt, en wijst af met een reden

   De zaak kan NIET zelf rechtzetten zonder eerst te erkennen, en het kantoor kan
   niet rechtzetten wat niet erkend is -- die volgorde staat in de kern
   (kern/commercie/prijsmelding.js) en niet hier. */
module.exports = (kern) => {
  const { app, db, save, auth, supplierAuth, officeAuth, schoon, liveCodename, managerOnly, findSupplier,
    notify, notifySupplier, sseToSupplier, sseToOffice, logActivity } = kern;
  /* `veilig` is geen kern-sleutel maar een helper die elk routebestand zelf
     opzet -- zie routes/aanmeldingen.js. Hier stond hem uit kern halen, en dan
     is hij undefined en geeft elke aanroep een 500 zonder dat je ziet waarom. */
  const veilig = (res, werk) => {
    try { const r = werk(); res.status(r && r.status ? r.status : 200).json(r); }
    catch (e) { console.error('[prijsgarantie]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  };
  const meldingen = require('../../kern/commercie/prijsmelding').maakPrijsmeldingen({ db, save });
  const bon = require('../../kern/commercie/prijsbon')(kern.transactiesLid);
  const euro = (centen) => '€ ' + (centen / 100).toFixed(2).replace('.', ',');
  const zaaknaam = (code) => (findSupplier(code) || {}).name || code;
  const metZaak = (rijen) => rijen.map(m => ({ ...m, zaak: zaaknaam(m.supplierCode) }));

  /* Wie aan zet is hoort dat te weten, anders blijft een melding liggen. */
  const naarZaak = (m, title, body) => {
    notifySupplier(m.supplierCode, { icon: 'betalen', title, body });
    sseToSupplier(m.supplierCode, 'sync', { scope: 'prijsgarantie' });
  };
  const naarLid = (m, body) => { if (m.key) notify(m.key, { icon: 'betalen', title: 'Ledenprijsgarantie', body }); };
  const naarKantoor = () => sseToOffice('sync', { scope: 'prijsgarantie' });
  const na = (uit, werk) => { if (uit.ok) werk(meldingen.vind(uit.melding.id)); return uit; };

  /* --- het lid ---
     Wat er betaald is komt van de eigen bon (kern/commercie/prijsbon.js); van het
     lid komt alleen wat het bij de zaak zelf zag, per stuk. */
  app.post('/api/member/prijsgarantie/meld', auth, (req, res) => veilig(res, () => {
    const b = req.body || {};
    const p = bon.post(req.session.key, { ref: b.ref, itemId: b.itemId });
    if (p.error) return p;
    const gezien = Math.round(Number(b.gezien) * 100);
    if (!(gezien > 0)) return { status: 400, error: 'Vul in welke prijs u bij de zaak zelf zag.' };
    return na(meldingen.meld({
      codenaam: liveCodename(req.session), key: req.session.key,
      supplierCode: p.supplierCode, omschrijving: p.naam, ref: p.ref, itemId: p.itemId, aantal: p.aantal,
      betaaldCenten: p.betaaldCenten, gezienCenten: gezien * p.aantal,
      bewijs: schoon(b.bewijs, 500)
    }), m => {
      naarZaak(m, 'Lagere prijs gemeld', m.omschrijving + ': een lid zag bij u ' + euro(gezien) + '.');
      naarKantoor();
    });
  }));
  app.post('/api/member/prijsgarantie', auth, (req, res) => veilig(res, () =>
    ({ status: 200, ok: true, meldingen: metZaak(meldingen.lijst({ key: req.session.key || '-' })) })));

  /* --- de zaak --- inzien mag het team; toezeggen of weigeren is voor de manager,
     net als de kaart en de prijzen (routes/supplier/menukaart.js). */
  const vanZaak = (req) => {
    const m = meldingen.vind((req.body || {}).id);
    return m && m.supplierCode === req.supplier.code ? m : null;
  };
  const NIET_VAN_U = { status: 404, error: 'Deze melding hoort niet bij uw zaak.' };
  app.post('/api/supplier/prijsgarantie', supplierAuth, (req, res) => veilig(res, () =>
    ({ status: 200, ok: true, meldingen: meldingen.lijst({ supplierCode: req.supplier.code }),
      stand: meldingen.stand(req.supplier.code) })));
  app.post('/api/supplier/prijsgarantie/erken', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    veilig(res, () => {
      const m = vanZaak(req);
      if (!m) return NIET_VAN_U;
      const nieuw = Math.round(m.gezienCenten / (m.aantal || 1));
      return na(meldingen.erken(m.id, req.supplier.name, nieuw), () => {
        const aangepast = bon.pasPrijsAan(req.supplier, m.itemId, nieuw);
        if (aangepast) { save(); sseToSupplier(m.supplierCode, 'sync', { scope: 'menu' }); }
        logActivity(m.supplierCode, req.actor, 'erkende een prijsmelding: ' + m.omschrijving +
          (aangepast ? ', prijs nu ' + euro(nieuw) : ''));
        naarLid(m, req.supplier.name + ' geeft u gelijk over ' + m.omschrijving + '. RTG kijkt het na; daarna betaalt de zaak u ' + euro(m.verschilCenten) + '.');
        naarKantoor();
      });
    });
  });
  app.post('/api/supplier/prijsgarantie/betwist', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    veilig(res, () => {
      const m = vanZaak(req);
      if (!m) return NIET_VAN_U;
      return na(meldingen.betwist(m.id, req.supplier.name, schoon((req.body || {}).reden, 300)), () => {
        naarLid(m, req.supplier.name + ' is het niet eens met uw melding over ' + m.omschrijving + '. RTG kijkt ernaar.');
        naarKantoor();
      });
    });
  });

  /* --- het kantoor --- wie besluit komt uit de sessie en nooit uit de aanvraag. */
  const kantoor = (req) => 'RTG' + (req.officeKey ? ' ' + req.officeKey : '');
  app.post('/api/office/prijsgarantie', officeAuth, (req, res) => veilig(res, () =>
    ({ status: 200, ok: true, meldingen: metZaak(meldingen.lijst(req.body || {}))
      .map(m => ({ ...m, boekfout: meldingen.vind(m.id).laatsteFout || null })), stand: meldingen.stand() })));
  /* Het lid gelijk geven waar de zaak betwist of niet antwoordt. De prijs op de
     kaart blijft van de zaak. */
  app.post('/api/office/prijsgarantie/erken', officeAuth, (req, res) => veilig(res, () =>
    na(meldingen.erken((req.body || {}).id, kantoor(req)), m => {
      naarLid(m, 'RTG geeft u gelijk over ' + m.omschrijving + ' bij ' + zaaknaam(m.supplierCode) + '.');
      naarZaak(m, 'Prijsmelding toegekend', 'RTG geeft het lid gelijk over ' + m.omschrijving + '. Pas uw prijs aan; het verschil van ' + euro(m.verschilCenten) + ' komt voor uw rekening.');
    })));
  app.post('/api/office/prijsgarantie/rechtzetten', officeAuth, (req, res) => veilig(res, () => {
    const b = req.body || {}, m = meldingen.vind(b.id);
    if (m && bon.teruggestort(m.ref))
      return { status: 409, error: 'Deze bestelling is al teruggestort; er is geen verschil meer om recht te zetten.' };
    return na(meldingen.zetRecht(b.id, b.ref), x => {
      naarLid(x, euro(x.rechtgezetCenten) + ' voor ' + x.omschrijving + ' is goedgekeurd. De zaak betaalt het op uw RTG Pay-saldo.');
      naarZaak(x, 'Prijsverschil van uw saldo', euro(x.rechtgezetCenten) + ' voor ' + x.omschrijving + ' gaat van uw RTG Pay-saldo naar het lid, zodra dat saldo toereikend is.');
    });
  }));
  app.post('/api/office/prijsgarantie/afwijzen', officeAuth, (req, res) => veilig(res, () =>
    na(meldingen.wijsAf((req.body || {}).id, kantoor(req), schoon((req.body || {}).reden, 300)), m =>
      naarLid(m, 'Uw melding over ' + m.omschrijving + ' is afgewezen: ' + m.reden))));

  return { prijsmeldingen: meldingen };
};
