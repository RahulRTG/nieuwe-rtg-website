/* De maandgift aan de lokale foundation (kern/rtfos/gift-maand.js). Zelfde deur
   en zelfde rem als de andere giften van een lid (./ruil.js).

   Of het samen met de pas gaat of via een machtiging, beslist de kern uit het
   account in de sessie -- het verzoek kan dat niet meesturen.

   ZETTEN EN STOPPEN DRAGEN EEN HERHAALSLEUTEL. Een dubbeltik tekende anders een
   tweede machtiging met een nieuw kenmerk, en wie na een weggevallen verbinding
   nog eens op stoppen drukte, kreeg een foutmelding voor iets wat gelukt was.

   Hij wordt in opzet/aanbouw.js gemonteerd en niet via ./index.js: de meter van
   machinedekking zou de sleutel anders ook bij alle buurroutes meetellen. */
'use strict';

const rem = require('../../rem');

module.exports = ({ app, auth, geenGast, liveCodename, rtfos }) => {
  const veilig = async (res, werk) => {
    try { const r = await werk(); if (r.error) res.status(r.status || 400).json({ error: r.error }); else res.json(r); }
    catch (e) { console.error('[rtfos]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
  };
  const ik = req => liveCodename(req.session);
  const lijf = req => req.body || {};
  const schrijfRem = rem({ windowMs: 60000, limit: 20, key: req => 'rtfmaand|' + String(ik(req) || req.ip) });
  const leesRem = rem({ windowMs: 60000, limit: 120, key: req => 'rtfmaand-lees|' + String(ik(req) || req.ip) });

  const accountVan = req => (req.session && req.session.account && req.session.account.id) || null;
  const idemSleutel = req => (typeof lijf(req).idem === 'string' && lijf(req).idem.slice(0, 80)) || null;

  app.post('/api/rtfos/gift/maand/mijn', auth, leesRem, (req, res) => {
    if (geenGast(req, res)) return;
    veilig(res, () => rtfos.gift.maand.mijn(ik(req), lijf(req), { accountId: accountVan(req) }));
  });
  app.post('/api/rtfos/gift/maand/zet', auth, schrijfRem, (req, res) => {
    if (geenGast(req, res)) return;
    veilig(res, () => rtfos.gift.maand.zet(ik(req), lijf(req), { accountId: accountVan(req), idemSleutel: idemSleutel(req) }));
  });
  app.post('/api/rtfos/gift/maand/stop', auth, schrijfRem, (req, res) => {
    if (geenGast(req, res)) return;
    veilig(res, () => rtfos.gift.maand.stop(ik(req), { idemSleutel: idemSleutel(req) }));
  });
};
