/* Horeca OS (deellaag): verplaatsen, samenvoegen en splitsen -- de drie
   handelingen waaraan je een horecasysteem herkent, en de drie waar geld
   verdwijnt als ze slordig zijn.

   Alle drie lopen ze langs dezelfde controle: `controleerSom()` uit
   kern/horeca.js vergelijkt de netto waarde vóór en ná de handeling, tot op de
   cent. Klopt het niet, dan gebeurt er niets. Dat is geen extra veiligheid
   maar de kern van de zaak: splitsen en samenvoegen zijn VERPLAATSINGEN, geen
   berekeningen -- er hoort geen cent bij te komen en geen cent af te gaan.

   Het splitsen kan op twee manieren, en ze zijn allebei nodig:
   - PER PRODUCT: je wijst regels toe aan delen ("die twee biertjes zijn van
     hem"). De regels verhuizen; er wordt niets herrekend.
   - PER PERSOON: het bedrag wordt in gelijke delen geknipt. Dan komt de
     centenkwestie: 10,00 door drie is 3,33 + 3,33 + 3,33 = 9,99. De rest gaat
     naar de EERSTE delen, en de som is daarmee weer exact het geheel. Dat is
     de klassieke fout in kassasystemen, en hij staat hier in een toets. */
const { eigenVeld } = require('../../../kern/util');
const { eenOpen } = require('../../../kern/horeca/tegelijk');

module.exports = (kern) => {
  const { app, save, schoon, supplierAuth, logActivity, sseToSupplier, horeca } = kern;
  const { H, Hlees, nu, id, totaal, openstaand, controleerSom } = horeca;
  const voorstel = require('../../../kern/horeca/schuifvoorstel')(horeca);
  const rekVan = kern.horecaRekVan;
  const publiek = kern.horecaPubliek;

  /* KIJKEN IS Hlees EN NIET H. H() zet de horecadoos van een zaak neer zodra
     iemand ernaar vraagt -- ook als het verzoek daarna op een 400, 404 of 409
     eindigt, en dan zeggen de statuscode en de opslag twee verschillende dingen
     over hetzelfde verzoek. Bestaat de doos wel, dan geeft Hlees hem ECHT
     terug: de rekening die hieronder wordt bijgewerkt landt gewoon in de opslag
     (zie kern/horeca.js bij Hlees). Alleen het splitsen zet er werkelijk
     rekeningen BIJ, en daar staat H() dus nog -- maar pas na de somcontrole. */

  const openCheck = (r, res) => {
    if (r.status !== 'open') { res.status(409).json({ error: 'Deze rekening is al ' + r.status + '.' }); return false; }
    if ((r.betalingen || []).length) { res.status(409).json({ error: 'Er is al (deels) betaald op deze rekening; schuiven kan dan niet meer.' }); return false; }
    return true;
  };

  /* ---------- verplaatsen ---------- */
  app.post('/api/supplier/horeca/rekening/verplaats', supplierAuth, (req, res) => {
    const r = rekVan(req, res); if (!r) return;
    if (!openCheck(r, res)) return;
    const h = Hlees(req.supplier.code);
    const naar = schoon(req.body.naarTafel, 30);
    if (!naar) return res.status(400).json({ error: 'Naar welke tafel?' });
    const daar = x => x.kanaal === 'tafel' && x.tafel === naar;
    const bezet = Object.values(h.rekeningen).find(x => x.status === 'open' && x.id !== r.id && daar(x));
    if (bezet) return res.status(409).json({ error: 'Op ' + naar + ' staat al een open rekening. Voeg ze samen als de gasten zijn geschoven.', rekeningId: bezet.id });
    eenOpen(req.supplier.code, 'rekeningen', daar);
    const van = r.tafel;
    r.tafel = naar; r.kanaal = 'tafel';
    r.verplaatsingen = (r.verplaatsingen || []).concat([{ van, naar, at: nu(), door: req.actor.name }]).slice(-20);
    save();
    logActivity(req.supplier.code, req.actor, 'verplaatste de rekening van ' + (van || '-') + ' naar ' + naar);
    sseToSupplier(req.supplier.code, 'sync', { scope: 'horeca' });
    res.json({ ok: true, rekening: publiek(r) });
  });

  /* ---------- samenvoegen ---------- */
  app.post('/api/supplier/horeca/rekening/voeg-samen', supplierAuth, (req, res) => {
    const r = rekVan(req, res); if (!r) return;
    if (!openCheck(r, res)) return;
    const h = Hlees(req.supplier.code);
    const ander = eigenVeld(h.rekeningen, req.body.metId);
    if (!ander) return res.status(404).json({ error: 'Die tweede rekening kennen we niet.' });
    if (ander.id === r.id) return res.status(400).json({ error: 'Een rekening samenvoegen met zichzelf doet niets.' });
    if (!openCheck(ander, res)) return;

    const voor = [Object.assign({}, r), Object.assign({}, ander)];
    // Percentagekortingen blijven aan hun oorspronkelijke bonwaarde gebonden.
    const samen = voorstel.samenvoegen(voor);

    if (!controleerSom(voor, [samen]))
      return res.status(500).json({ error: 'De som klopt niet na samenvoegen; er is niets gewijzigd.' });

    r.regels = samen.regels; r.kortingen = samen.kortingen;
    r.gasten = Math.min(500, (r.gasten || 1) + (ander.gasten || 1));
    r.samengevoegdUit = (r.samengevoegdUit || []).concat([{ id: ander.id, tafel: ander.tafel, at: nu() }]);
    ander.status = 'samengevoegd'; ander.regels = []; ander.kortingen = [];
    ander.samengevoegdIn = r.id; ander.geslotenAt = nu();
    save();
    logActivity(req.supplier.code, req.actor, 'voegde ' + (ander.tafel || ander.id) + ' samen met ' + (r.tafel || r.id));
    sseToSupplier(req.supplier.code, 'sync', { scope: 'horeca' });
    res.json({ ok: true, rekening: publiek(r), somKlopt: true });
  });

  /* ---------- splitsen ---------- */
  app.post('/api/supplier/horeca/rekening/splits', supplierAuth, (req, res) => {
    const r = rekVan(req, res); if (!r) return;
    if (!openCheck(r, res)) return;
    const uit = voorstel.splitsen(r, req.body, req.actor.name);
    if (uit.error) return res.status(400).json({ error: uit.error });
    const voor = [Object.assign({}, r)], nieuw = uit.nieuw;

    if (!controleerSom(voor, nieuw))
      return res.status(500).json({ error: 'De som klopt niet na splitsen; er is niets gewijzigd.' });

    /* Hier komen er werkelijk rekeningen BIJ, dus hier hoort H(). Pas NA de
       somcontrole: die zegt met zoveel woorden dat er niets is gewijzigd, en
       dan hoort er ook niets te zijn ontstaan. */
    const h = H(req.supplier.code);
    const herhaling = require('../../../kern/horeca/gastherhaling');
    const gemaakt = nieuw.map((deel, i) => {
      const n = { id: id(5), kanaal: r.kanaal, tafel: r.tafel, naam: (r.naam || 'Rekening') + ' · deel ' + (i + 1),
        gasten: 1, status: 'open', regels: deel.regels, kortingen: deel.kortingen, betalingen: [], fooiCenten: 0,
        ...(herhaling.bewezen(r, h.rekeningen) ? { gastherhaling: herhaling.nieuw() } : {}),
        gastId: null, kamer: r.kamer || null, gesplitstUit: r.id, geopendAt: nu(), door: req.actor.name, at: nu() };
      h.rekeningen[n.id] = n;
      return n;
    });
    r.status = 'gesplitst'; r.regels = []; r.kortingen = []; r.geslotenAt = nu();
    r.gesplitstIn = gemaakt.map(x => x.id);
    save();
    logActivity(req.supplier.code, req.actor, 'splitste de rekening van ' + (r.tafel || r.id) + ' in ' + gemaakt.length + ' delen');
    sseToSupplier(req.supplier.code, 'sync', { scope: 'horeca' });
    res.json({ ok: true, somKlopt: true, delen: gemaakt.map(x => ({ id: x.id, naam: x.naam, totalen: totaal(x), openstaand: openstaand(x) })) });
  });
};
