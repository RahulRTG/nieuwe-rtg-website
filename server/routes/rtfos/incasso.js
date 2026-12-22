/* Het incassocontract van de stichting (kern/rtfos/gift-incasso.js). Achter
   dezelfde deur als de giftstand: alleen de boardroom. Deze routes innen niets. */
'use strict';

module.exports = ({ app, boardroomAuth, wie, rtfos, veilig }) => {
  app.post('/api/rtfos/gift/incasso/stand', boardroomAuth,
    (req, res) => veilig(res, () => rtfos.giftIncasso.overzicht()));
  app.post('/api/rtfos/gift/incasso/contract/zet', boardroomAuth,
    (req, res) => veilig(res, () => rtfos.giftIncasso.contractZet(req.body, wie(req))));
};
