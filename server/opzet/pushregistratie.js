/* Opstarteigenaar: pushregistratie. Ontvangt uitsluitend de hieronder genoemde
   afhankelijkheden; de aanroep in server.js bewaart de registratievolgorde. */
'use strict';
module.exports = ({ app, auth, webpush, ssrf, beveilig, db, save }) => {
app.post('/api/push/subscribe', auth, (req, res) => {
  if (!webpush) return res.status(501).json({ error: 'Push niet beschikbaar.' });
  const sub = req.body.subscription;
  if (!sub || !sub.endpoint) return res.status(400).json({ error: 'Ongeldige subscription.' });
  // SSRF-afweer: het endpoint komt van de client en de server POST daar later
  // naartoe. Alleen https naar bekende push-diensten; anders weigeren en melden
  // (een intern/metadata-adres hier is een SSRF-poging).
  if (!ssrf.pushEndpointOk(sub.endpoint)) {
    if (beveilig) beveilig.meld('ssrf-push', 'kritiek',
      'Push-subscription met een niet-vertrouwd endpoint geweigerd (mogelijke SSRF): ' + String(sub.endpoint).slice(0, 120),
      { bron: 'user:' + (req.session.account ? req.session.account.id : req.ip) });
    return res.status(400).json({ error: 'Ongeldig push-endpoint.' });
  }
  const list = db.data.pushSubs[req.session.tier] = (db.data.pushSubs[req.session.tier] || []);
  if (!list.some(s => s.endpoint === sub.endpoint)) list.push(sub);
  // echte accounts krijgen ook een persoonlijke push-lijst (voor o.a. RTFoundation-meldingen)
  if (req.session.account) {
    const uid = req.session.account.id;
    const ulist = db.data.pushSubsUser[uid] = (db.data.pushSubsUser[uid] || []);
    if (!ulist.some(s => s.endpoint === sub.endpoint)) ulist.push(sub);
  }
  save();
  res.json({ ok: true });
});
};
