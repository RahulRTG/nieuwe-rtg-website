/* Routes "festival" (deelmodule): DE VERKOOP.

   DE VOLGORDE IS DE HELE BEVEILIGING. Reserveren verbruikt de plek synchroon,
   dan pas gaat er geld heen en weer, en pas daarna komt de pas. Draai je dat om
   -- eerst betalen, dan kijken of er nog plek is -- dan verkoop je de laatste
   plek twee keer aan twee mensen die allebei betaald hebben, en dan mag er
   iemand aan de poort uitleggen wie er niet naar binnen mag.

   MISLUKT DE BETALING, DAN GAAT DE PLEK TERUG. Meteen, en niet pas als de
   reservering vervalt: een koper die zijn code verkeerd typt, hoort de zaal
   niet een kwartier bezet te houden.

   EN WIE BETAALT, HOUDT DE VERKOOP VAST: de betaling claimt haar eerst
   (kern/festival/verkoop.js), zodat een tweede tik de plek niet loslaat terwijl
   het geld van de eerste al onderweg is.

   HET GELD LOOPT OVER DE BETAALLAAG EN NERGENS ANDERS. kern/pay/kassa.js
   consumeert de kascode voor zijn eigen awaits en is idempotent; deze route
   voegt daar niets aan toe en houdt vooral geen tweede saldo bij.

   DE KLOK KOMT VAN DE SERVER, om dezelfde reden als bij de scan: wie het moment
   mag meesturen, maakt een verlopen reservering weer geldig. */
'use strict';

module.exports = (kern, deur) => {
  const { app, festival, logActivity, pay, supplierAuth } = kern;
  const { mijn, editieVan, geenFestival, stuur } = deur;

  const nu = () => new Date().toISOString();

  /* HET AANBOD MET DE RUIMTE ER METEEN BIJ. Een kassa die eerst de producten
     ophaalt en daarna per product de ruimte, doet N+1 aanroepen op de drukste
     minuut van de dag. Hier komt het in een keer -- en uit dezelfde berekening,
     zodat er geen tweede telling ontstaat. */
  app.post('/api/festival/producten', supplierAuth, (req, res) => {
    const f = mijn(req);
    if (!f) return stuur(res, geenFestival);
    const eid = editieVan(req);
    const e = festival.editieVind(f.id, eid);
    if (!e) return stuur(res, { status: 404, error: 'Deze editie bestaat niet.' });
    const moment = nu();
    const uit = Object.values(e.producten || {}).map(p => {
      const r = festival.ruimte(f.id, eid, p.id, moment);
      return { id: p.id, naam: p.naam, prijs: p.prijs, voorraad: p.voorraad,
        onderdelen: p.onderdelen || [], rechten: (p.rechten || []).length,
        ruimte: r.error ? null : r.ruimte, krapste: r.error ? null : r.krapste,
        fout: r.error || null };
    });
    res.json({ ok: true, producten: uit });
  });

  app.post('/api/festival/ruimte', supplierAuth, (req, res) => {
    const f = mijn(req);
    if (!f) return stuur(res, geenFestival);
    stuur(res, festival.ruimte(f.id, editieVan(req), (req.body || {}).product, nu()));
  });

  /* Stap 1: de plek vastzetten. Elk personeelslid mag verkopen -- dat is het
     werk aan de kassa en aan de deur. */
  app.post('/api/festival/verkoop', supplierAuth, async (req, res) => {
    const f = mijn(req);
    if (!f) return stuur(res, geenFestival);
    const b = req.body || {};
    const r = await festival.reserveer(f.id, editieVan(req), {
      product: b.product, koper: b.koper, minuten: b.minuten, moment: nu()
    });
    stuur(res, r);
  });

  app.post('/api/festival/verkoop/los', supplierAuth, async (req, res) => {
    const f = mijn(req);
    if (!f) return stuur(res, geenFestival);
    stuur(res, await festival.verkoopLos(f.id, editieVan(req), { id: (req.body || {}).id }));
  });

  /* Stap 2: betalen en de pas uitgeven. Wat er te betalen valt, komt uit de
     RESERVERING en niet uit het lichaam: een prijs die de koper meestuurt is
     geen prijs. */
  app.post('/api/festival/verkoop/rond', supplierAuth, async (req, res) => {
    const f = mijn(req);
    if (!f) return stuur(res, geenFestival);
    const eid = editieVan(req), b = req.body || {}, id = String(b.id || '');
    const methode = b.methode === 'rtgpay' ? 'rtgpay' : 'contant';
    let betaald = { methode }, claim = null;
    if (methode === 'rtgpay') {
      const c = await festival.verkoopClaim(f.id, eid, { id, code: b.payCode, moment: nu() });
      if (c.error) return stuur(res, c);
      claim = c.claim;
      if (c.centen > 0) {
        /* EEN VERKOOP IS EEN BETALING: de sleutel volgt uit de verkoop, dus een
           herhaling met dezelfde code vindt de betaling terug in plaats van er
           een bij te maken. Het scherm hoeft er geen te verzinnen. */
        const p = await pay.kasInt({ supplierCode: req.supplier.code, code: b.payCode, centen: c.centen,
          oms: 'Festival ' + f.naam, idem: 'festival:' + id });
        if (p.error) {
          /* DE PLEK METEEN TERUG, ook al is het antwoord een weigering -- maar
             alleen als er zeker niets betaald is. Bij "wordt nog verwerkt" en bij
             een storing met een code die al is aangenomen weten we dat niet. */
          const onbeslist = p.code === 'KASCODE_BEZIG' || (p.status >= 500 && !pay.kasStand(b.payCode));
          await festival[onbeslist ? 'verkoopOnbeslist' : 'verkoopLos'](f.id, eid, { id, claim, moment: nu() });
          return stuur(res, { status: p.status || 400, error: p.error, losgelaten: !onbeslist });
        }
        betaald = { methode, betaler: p.van, centen: c.centen };
      }
    }
    const r = await festival.verkoopRond(f.id, eid, { id, claim, moment: nu(), betaald });
    if (r.ok) logActivity(req.supplier.code, req.actor, 'verkocht een pas aan ' + r.verkoop.koper);
    stuur(res, r);
  });
};
