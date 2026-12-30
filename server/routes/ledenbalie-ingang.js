/* De Ledenbalie: een jongere van 18 van wie de ouder niet meewerkt (foundation/gezinachttien-hulp.js).
   Zelfde drie grendels als de rest van de balie; de medewerker ziet niets uit het gezin. */
'use strict';
const inzagelog = require('../inzagelog');
module.exports = ({ app, officeAuth, rtf }, { balieAuth, veilig }) => {
  app.post('/api/office/balie/ingang', officeAuth, balieAuth, (req, res) =>
    veilig(res, () => ({ ok: true, vragen: rtf.achttien.hulp.rij(req.balieKey) })));
  app.post('/api/office/balie/ingang/beslis', officeAuth, balieAuth, (req, res) => veilig(res, () => {
    const b = req.body || {};
    return rtf.achttien.hulp.beslis({ id: b.id, besluit: b.besluit, reden: b.reden, door: req.balieKey, noteer: inzagelog.noteerVast });
  }));
};
