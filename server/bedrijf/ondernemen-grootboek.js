'use strict';
// Alleen de leesketen. Facturen, WorkOS-uitgaven en Bank blijven bronhouder;
// deze route maakt geen journaal aan en activeert geen financiële schrijver.
module.exports = sctx => {
  const { app, db, kern, werkPoort, productieIdentiteit } = sctx;
  const { verkoper } = require('./ondernemen-eigenaar')(sctx);
  const collecties = ['werkruimtes', 'concern', 'ondernemingen', 'suppliers',
    'facturen', 'bankBoekingen', 'bankSaldi', 'bankRekeningen'];

  app.post('/api/bedrijf/ondernemen/grootboek/beeld', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      if (typeof db.verversVerzoekCollectie !== 'function')
        return res.status(503).json({ error: 'De actuele grootboekbronnen zijn niet beschikbaar.' });
      for (const naam of collecties) await db.verversVerzoekCollectie(naam, { bewaarLezing: true });
      const lees = () => {
        const g = werkPoort(req, res, 'geld'); if (!g) return;
        if (g.directie || g.l.extern)
          return res.status(403).json({ error: 'Deze inzage vraagt een persoonlijk intern lidmaatschap.' });
        const eigenaar = verkoper(g);
        if (eigenaar.error) return res.status(eigenaar.status).json(eigenaar);
        const uit = kern.ondernemingGrootboekBeeld(eigenaar.onderneming, eigenaar.entiteitId, req.body);
        return res.status(uit.error ? uit.status : 200).json({ ...uit, magSchrijven: false });
      };
      // Verversen kan het werkruimteobject vervangen. Laat de canonieke
      // productiepoort ook lid en tenant opnieuw binden vóór werkPoort leest.
      if (productieIdentiteit?.productie) return await productieIdentiteit.laadContext(req, res, lees);
      if (process.env.NODE_ENV === 'production')
        return res.status(503).json({ error: 'De actuele WerkOS-identiteit is niet beschikbaar.' });
      return lees();
    } catch (_) {
      return res.status(503).json({ error: 'De actuele grootboekbronnen konden niet worden gelezen.' });
    }
  });
};
