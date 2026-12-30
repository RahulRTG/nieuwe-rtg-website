/* VRIJWILLIGER WORDEN EN STOPPEN, met het eigen account (kern/rtfos/vrijwilligeraanmelding.js).
   Geen code nodig. Wie er is komt uit de sessie, nooit uit het lijf; de naam op de
   aanmelding is de codenaam. Het besluit staat achter de kantoordeur en wordt per stad
   gepoort in de kern. */
'use strict';
const rem = require('../../rem');

module.exports = ({ app, auth, officeAuth, rtfos, veilig, H, liveCodename, accounts, rtf }) => {
  const A = rtfos.vrijwilligerportaal.aanmelding;
  const ik = req => (req.session.account ? 'user-' + req.session.account.id : null);
  const schrijfRem = rem({ windowMs: 60000, limit: 20, key: req => 'rtfvrijw|' + String(ik(req) || req.ip) });
  const wie = req => ({ codenaam: liveCodename(req.session), geboren: req.session.account ? (accounts.getMemberState(req.session.account.id) || {}).geboren : null });

  app.post('/api/rtfos/vrijwilliger-mijn', auth, (req, res) => veilig(res, () => A.mijn(ik(req), wie(req))));
  // de ouder van een vrijwilliger van 16 of 17 (kern/rtfos/vrijwilligerouder.js)
  app.post('/api/rtfos/vrijwilliger-ouder', auth, (req, res) => veilig(res, () => A.ouder.overzicht(ik(req))));
  app.post('/api/rtfos/vrijwilliger-ouder/beslis', auth, schrijfRem, (req, res) => veilig(res, () => A.ouder.beslis(ik(req), !!(req.session.account && rtf.volwassenAccount(req.session.account.id)), req.body)));
  app.post('/api/rtfos/vrijwilliger-mijn/aanmelden', auth, schrijfRem, (req, res) => veilig(res, () => A.meldAan(ik(req), wie(req), req.body)));
  app.post('/api/rtfos/vrijwilliger-mijn/zet', auth, schrijfRem, (req, res) => veilig(res, () => A.zet(ik(req), (req.body || {}).id, req.body)));
  app.post('/api/rtfos/vrijwilliger-mijn/uren', auth, schrijfRem, (req, res) => veilig(res, () => A.uren(ik(req), (req.body || {}).id, req.body)));
  app.post('/api/rtfos/vrijwilliger-mijn/stop', auth, schrijfRem, (req, res) => veilig(res, () => A.stop(ik(req), (req.body || {}).id)));
  app.post('/api/rtfos/vrijwilliger/besluit', officeAuth, H((req, b) => A.besluit(req, b.id, b)));
};
