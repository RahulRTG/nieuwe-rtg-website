/* Kantoren, deel "geld/commissie": wie heeft de verkoopafspraak aanvaard, wat staat
   er open en waar moet een mens beslissen. Lezen mag het kantoor; een btw-behandeling
   of een besluit over een verkoop vraagt de boardroom en komt met naam in het journaal. */
'use strict';
const matrix = require('../../../kern/commercie/commissiematrix');
const btw = require('../../../kern/commercie/btw');

module.exports = (ctx) => {
  const { app, officeAuth, boardroomAuth, veilig, afdelingen, kern } = ctx;
  const wie = req => require('../../../opzet/envelop').wie(req) || 'boardroom';

  app.post('/api/office/commissie', officeAuth, (req, res) => veilig(res, () => ({ status: 200, ok: true,
    matrix: matrix.MATRIX, versie: matrix.VERSIE,
    behandelingen: matrix.DIENSTPROFIELEN.map(id => ({ id, naam: btw.profiel(id).naam })),
    afspraken: kern.zaakAbonnement.verkoopafspraak.alleAfspraken().map(a => ({ code: a.code, at: a.at, door: a.door, land: a.land,
      btwProfiel: a.btwProfiel, verkoper: a.regimes[a.regimes.length - 1].verkoper })),
    ...kern.zaakAbonnement.verkoopcommissie.commissieOpen() })));

  app.post('/api/office/commissie/btw', boardroomAuth, (req, res) => veilig(res, () => {
    const r = kern.zaakAbonnement.verkoopafspraak.zetAfspraakBtw(req.body.zaak, req.body.profiel, wie(req));
    if (r.ok && !r.herhaald) afdelingen.audit(wie(req), 'Btw op commissie voor ' + r.code + ' gezet op ' + r.btwProfiel);
    return r;
  }));

  app.post('/api/office/commissie/besluit', boardroomAuth, (req, res) => veilig(res, () => {
    const b = req.body || {}, r = kern.zaakAbonnement.verkoopcommissie.beslisCommissie({ code: b.zaak, ref: b.ref, besluit: b.besluit, door: wie(req) });
    if (r.ok) afdelingen.audit(wie(req), 'Commissie op ' + r.ref + ': besluit ' + b.besluit);
    return r;
  }));
};
