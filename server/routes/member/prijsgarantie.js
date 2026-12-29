/* DE MELDKNOP VAN DE LEDENPRIJSGARANTIE.

   De voorwaarden beloven: "Ziet u het bij de zaak zelf toch goedkoper, meld het
   via de app: de partner past de prijs aan en het verschil wordt voor u
   rechtgezet." Het plafond was gebouwd, deze knop niet (PRIJZEN.md 4.11).

   Drie kanten, drie poorten:
   - het LID meldt en ziet zijn eigen meldingen
   - de ZAAK erkent of betwist, en ziet alleen die van haarzelf
   - het KANTOOR komt erbij als het vastloopt: het lid gelijk geven, of met een
     reden afwijzen

   De zaak kan NIET zelf rechtzetten zonder eerst te erkennen, en het kantoor kan
   niet rechtzetten wat niet erkend is -- die volgorde staat in de kern
   (kern/commercie/prijsmelding.js) en niet hier. */
module.exports = (kern) => {
  const { app, db, save, auth, supplierAuth, officeAuth, managerOnly, schoon } = kern;
  /* `veilig` is geen kern-sleutel maar een helper die elk routebestand zelf
     opzet -- zie routes/aanmeldingen.js. Hier stond hem uit kern halen, en dan
     is hij undefined en geeft elke aanroep een 500 zonder dat je ziet waarom. */
  const veilig = (res, werk) => {
    try { const r = werk(); res.status(r && r.status ? r.status : 200).json(r); }
    catch (e) { console.error('[prijsgarantie]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  };
  const meldingen = require('../../kern/commercie/prijsmelding')
    .maakPrijsmeldingen({ db, save });

  /* DE CODENAAM en niet de sessiesleutel. Hier stond eerst de sleutel, en die
     ging als naam mee naar de zaak; bovendien boekt de ronde het verschil op de
     rekening van deze naam, en de portemonnee van een lid staat op zijn codenaam. */
  const lidVan = req => kern.liveCodename(req.session);
  const geld = c => '\u20ac ' + (c / 100).toFixed(2).replace('.', ',');
  /* Wie moet er iets mee? De zaak hoort van een nieuwe melding, het lid van elk
     besluit. Een bericht dat niet aankomt, houdt het besluit niet tegen. */
  async function bericht(id, tekst) {
    try {
      const m = meldingen.vind(id), lid = m && await kern.keyVanCodenaam(m.codenaam);
      if (lid) kern.notify(lid.key, { icon: 'geld', title: 'Ledenprijsgarantie', body: tekst(m) });
    } catch (e) { /* het besluit staat; het lid ziet het ook in zijn lijst */ }
  }
  const besluit = (r, id, tekst) => { if (r.ok) bericht(id, tekst); return r; };
  const zaakNaam = m => Object.assign(m, { zaak: (kern.findSupplier(m.supplierCode) || {}).name || m.supplierCode });

  /* Uit een eigen, betaalde bestelling: dan komt de betaalde prijs van de bon en
     niet uit een invoerveld. Het bedrag telt voor het hele aantal op die regel. */
  function vanDeBon(req, b) {
    const o = kern.transactiesLid.ordersVanKlant(req.session.key).find(x => x.ref === String(b.ref));
    if (!o) return { status: 404, error: 'Deze bestelling staat niet bij uw recente bestellingen.' };
    if (!o.paid || o.refunded) return { status: 409, error: 'Melden kan over een bestelling die u hebt betaald.' };
    const i = (o.items || []).find(x => x.id === String(b.regel || ''));
    if (!i) return { status: 404, error: 'Kies waar het om gaat.' };
    /* Kreeg het lid al ledenvoordeel op de bon, dan betaalde het minder dan er op
       de regel staat. Dat deel telt mee, anders krijgt het hetzelfde geld twee keer. */
    const som = o.items.reduce((n, x) => n + x.price * x.qty, 0);
    const deel = som > 0 ? Math.max(0, 1 - (o.regieKorting || 0) / som) : 1;
    return { supplierCode: o.supplierCode, ref: o.ref, regel: i.id, omschrijving: (i.qty > 1 ? i.qty + 'x ' : '') + i.name,
      betaaldCenten: Math.round(i.price * 100 * i.qty * deel), gezienCenten: Math.round(Number(b.gezien) * 100) * i.qty };
  }

  /* --- het lid --- */
  app.post('/api/member/prijsgarantie/meld', auth, (req, res) => veilig(res, () => {
    const b = req.body || {};
    if (req.session.tier === 'guest') return { status: 403, error: 'De ledenprijsgarantie is er voor leden.' };
    if (!Number.isFinite(Number(b.gezien)) || String(b.gezien).trim() === '') return { status: 400, error: 'Vul in welke prijs u bij de zaak zelf zag.' };
    const over = b.ref ? vanDeBon(req, b) : { supplierCode: b.supplierCode, omschrijving: schoon(b.omschrijving, 200),
      betaaldCenten: Math.round(Number(b.betaald) * 100), gezienCenten: Math.round(Number(b.gezien) * 100) };
    if (over.error) return over;
    if (over.supplierCode && !kern.findSupplier(over.supplierCode)) return { status: 404, error: 'Deze zaak kennen wij niet.' };
    const r = meldingen.meld(Object.assign({ codenaam: lidVan(req), bewijs: schoon(b.bewijs, 500) }, over));
    if (r.ok && !r.al) try {
      kern.notifySupplier(r.melding.supplierCode, { icon: 'geld', title: 'Ledenprijsgarantie',
        body: r.melding.codenaam + ' zag een lagere prijs bij u: ' + r.melding.omschrijving + '. Reageren kan bij Facturen.' });
    } catch (e) { /* de melding staat; de zaak ziet hem ook in haar lijst */ }
    if (r.ok) zaakNaam(r.melding);
    return r;
  }));
  app.post('/api/member/prijsgarantie', auth, (req, res) => veilig(res, () =>
    ({ status: 200, ok: true, meldingen: meldingen.lijst({ codenaam: lidVan(req) }).map(zaakNaam) })));

  /* --- de zaak --- */
  app.post('/api/supplier/prijsgarantie', supplierAuth, (req, res) => veilig(res, () =>
    ({ status: 200, ok: true, meldingen: meldingen.lijst({ supplierCode: req.supplier.code }),
      stand: meldingen.stand(req.supplier.code) })));
  // een zaak bindt zich hiermee; dat doet de leiding en niet wie toevallig dienst heeft
  app.post('/api/supplier/prijsgarantie/erken', supplierAuth, (req, res) => { if (!managerOnly(req, res)) return; veilig(res, () => {
    const b = req.body || {};
    const m = meldingen.vind(b.id);
    if (!m || m.supplierCode !== req.supplier.code)
      return { status: 404, error: 'Deze melding hoort niet bij uw zaak.' };
    const nieuw = b.nieuwePrijs == null || b.nieuwePrijs === '' ? undefined : Math.round(Number(b.nieuwePrijs) * 100);
    return besluit(meldingen.erken(b.id, req.supplier.name, nieuw), b.id,
      x => req.supplier.name + ' geeft u gelijk over ' + x.omschrijving + '. RTG zet ' + geld(x.verschilCenten) + ' recht.');
  }); });
  app.post('/api/supplier/prijsgarantie/betwist', supplierAuth, (req, res) => { if (!managerOnly(req, res)) return; veilig(res, () => {
    const b = req.body || {};
    const m = meldingen.vind(b.id);
    if (!m || m.supplierCode !== req.supplier.code)
      return { status: 404, error: 'Deze melding hoort niet bij uw zaak.' };
    return besluit(meldingen.betwist(b.id, req.supplier.name, schoon(b.reden, 300)), b.id,
      x => req.supplier.name + ' is het niet eens met uw melding over ' + x.omschrijving + '. Een medewerker van RTG kijkt ernaar.');
  }); });

  /* --- het kantoor --- */
  app.post('/api/office/prijsgarantie', officeAuth, (req, res) => veilig(res, () =>
    ({ status: 200, ok: true, meldingen: meldingen.lijst(req.body || {}).map(zaakNaam), stand: meldingen.stand() })));
  /* Betwist de zaak het, dan kan een mens van RTG het lid gelijk geven. Zonder
     deze weg kon een betwiste melding alleen nog worden afgewezen. */
  app.post('/api/office/prijsgarantie/erken', officeAuth, (req, res) => veilig(res, () =>
    besluit(meldingen.erken((req.body || {}).id, 'RTG'), (req.body || {}).id,
      x => 'RTG geeft u gelijk over ' + x.omschrijving + '. Wij zetten ' + geld(x.verschilCenten) + ' recht.')));
  app.post('/api/office/prijsgarantie/rechtzetten', officeAuth, (req, res) => veilig(res, () => {
    const b = req.body || {}, m = meldingen.vind(b.id);
    // een teruggestorte bestelling is al helemaal terug; het verschil komt daar niet nog eens bij
    const o = m && m.ref && (db.data.orders || []).find(x => x.ref === m.ref);
    if (o && o.refunded) return { status: 409, error: 'Deze bestelling is al helemaal terugbetaald. Wijs de melding af met die reden.' };
    return besluit(meldingen.zetRecht(b.id, b.ref), b.id, x => geld(x.verschilCenten) + ' voor ' + x.omschrijving + ' komt op uw RTG-tegoed.');
  }));
  app.post('/api/office/prijsgarantie/afwijzen', officeAuth, (req, res) => veilig(res, () =>
    meldingen.wijsAf((req.body || {}).id, (req.body || {}).naam || 'backoffice', schoon((req.body || {}).reden, 300))));

  return { prijsmeldingen: meldingen };
};
