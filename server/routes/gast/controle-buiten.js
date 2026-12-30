/* Guest OS (deellaag van ./bezorgen.js): KIJKEN VOOR JE BESTELT. Wordt hier bezorgd, en wat
   kost het precies. Er wordt niets opgeslagen; bestellen rekent alles opnieuw. */
'use strict';

module.exports = ({ kern, zaakVan, bezorglaag, checkoutVan, publiekCheckout, geremd, telMislukt, lidVan, betaalBuiten }) => {
  const { app, auth, schoon, stuur } = kern;

  /* ---------- kan het hier bezorgd worden ----------
     Bewust ook te stellen VOORDAT er iets in het mandje zit: wie eerst een
     kwartier een bestelling samenstelt en dan hoort dat er niet bezorgd wordt,
     is terecht boos. */
  app.post('/api/gast/bezorg/check', auth, (req, res) => {
    const s = zaakVan(req, res); if (!s) return;
    const b = req.body || {};
    const uit = bezorglaag.bezorgCheck(s.code, s, { postcode: b.postcode, lat: b.lat, lng: b.lng,
      bedragCenten: b.bedragCenten });
    if (uit.error) return stuur(res, uit);
    const sloten = bezorglaag.slotenVan(s.code, schoon(b.datum, 10));
    res.json(Object.assign(uit, { zaak: { code: s.code, naam: s.name },
      datum: sloten.datum, sloten: sloten.sloten.filter(x => !x.vol) }));
  });

  /* Eén controlepoort voor bezorgen én afhalen; het veld `kanaal` maakt het
     antwoord ondubbelzinnig. */
  app.post('/api/gast/bezorg/checkout', auth, (req, res) => {
    if (kern.gegevensStop(req, res, 'bestelling')) return;
    const s = zaakVan(req, res); if (!s) return;
    const b = req.body || {};
    const kanaal = b.kanaal === 'afhaal' ? 'afhaal' : 'bezorging';
    if (geremd(req, res)) return;
    const uit = checkoutVan(s, b, kanaal, lidVan(req));
    if (uit.error) return stuur(res, uit);
    telMislukt(req, uit);
    res.json(betaalBuiten.verrijkCheckout(req, publiekCheckout(uit)));
  });
};
