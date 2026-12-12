/* Opstarteigenaar: meldingsroutes. Ontvangt uitsluitend de hieronder genoemde
   afhankelijkheden; de aanroep in server.js bewaart de registratievolgorde. */
'use strict';
module.exports = ({ app, auth, leesMeldingen, save }) => {
/* Welke bakken een lid ziet en afvinkt: ./opzet/meldingenlezen.js. */
const { meldingenVan, markeerGelezen } = require('../opzet/meldingenlezen').maakMeldingenLezer(leesMeldingen);

app.post('/api/notifications', auth, (req, res) => {
  res.json({ notifications: meldingenVan(req.session) });
});
app.post('/api/notifications/read', auth, (req, res) => {
  markeerGelezen(req.session.key); // alleen de eigen bak, nooit de gedeelde pas-bak
  save();
  res.json({ ok: true });
});
  return { meldingenVan };
};
