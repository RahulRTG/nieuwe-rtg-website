/* DE KLACHT VAN EEN LID, EN DE RIJ DIE DE BALIE AFWERKT. Hangt aan ./service.js
   (het lid) en ./service-kantoor.js (de medewerker) omdat het dezelfde twee lezers
   en dezelfde twee poorten zijn. De regels staan in kern/ledenbalie-klacht.js;
   beslissen gebeurt op de route die er al was, /api/office/balie/klacht/status. */
'use strict';
const lijf = (req) => req.body || {};
const kort = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

module.exports = {
  lid(app, auth, veilig, klacht) {
    app.post('/api/service/klacht', auth, (req, res) => veilig(res, () => klacht.lidKlachtOpen(req.session,
      { soort: kort(lijf(req).soort, 20), ref: kort(lijf(req).ref, 60), tekst: kort(lijf(req).tekst, 4000) })));
    app.post('/api/service/klacht/bezwaar', auth, (req, res) => veilig(res, () => klacht.lidKlachtBezwaar(req.session,
      { id: kort(lijf(req).id, 40), tekst: kort(lijf(req).tekst, 4000) })));
    app.post('/api/service/klachten', auth, (req, res) => veilig(res, () => klacht.lidKlachten(req.session.key)));
  },
  kantoor(app, { officeAuth, balieAuth }, veilig, klacht) {
    app.post('/api/office/service/klachten', officeAuth, balieAuth, (req, res) => veilig(res, () => klacht.balieKlachtRij(req.balieKey)));
    // een besluit met geld: hoeveel de gast terugkrijgt van een verblijf dat via RTG is betaald
    app.post('/api/office/service/klacht/geld', officeAuth, balieAuth, (req, res) => veilig(res, () => klacht.balieKlachtGeld(kort(lijf(req).klachtId, 40),
      { door: req.balieKey, uitleg: kort(lijf(req).uitleg, 500), terug: lijf(req).terug })));
  }
};
