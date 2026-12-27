/* Domein "reispolis": het lid koppelt zijn reisverzekering en legt een andere
   vlucht voor; de verzekeraar (achter de polis-cap) nodigt uit en antwoordt.
   De regels staan in kern/reispolis.js, het overzicht in kern/reisoverzicht.js. */
'use strict';
module.exports = (kern) => {
  const { app, db, auth, supplierAuth, reispolis } = kern;
  const stuur = (res, r) => { const { status, ...rest } = r; return r.error ? res.status(status || 400).json({ error: r.error }) : res.json(rest); };
  const veilig = async (res, werk) => { try { stuur(res, await werk()); } catch (e) { res.status(503).json({ error: 'Dit lukte nu niet. Probeer het zo opnieuw.' }); } };
  const lid = werk => (req, res) => (req.session.tier === 'guest' ? res.status(403).json({ error: 'Dit is voor leden.' }) : veilig(res, () => werk(req.session, req.body || {})));
  const zaak = werk => (req, res) => (!db.capsVan(req.supplier).includes('polis') ? res.status(403).json({ error: 'Deze zaak is geen verzekeraar.' })
    : veilig(res, () => werk(req.supplier.code, req.body || {}, req.actor && req.actor.name)));

  app.post('/api/member/reisoverzicht', auth, lid(sess => kern.reisoverzicht(sess)));
  app.post('/api/member/reispolis', auth, lid(sess => reispolis.mijn(sess.key)));
  app.post('/api/member/reispolis/koppel', auth, lid((sess, b) => reispolis.koppel(sess.key, b)));
  app.post('/api/member/reispolis/vraag', auth, lid((sess, b) => reispolis.vraag(sess, b)));
  app.post('/api/supplier/reispolis', supplierAuth, zaak(code => reispolis.overzicht(code)));
  app.post('/api/supplier/reispolis/uitnodigen', supplierAuth, zaak((code, b, wie) => reispolis.nodigUit(code, b, wie)));
  app.post('/api/supplier/reispolis/antwoord', supplierAuth, zaak((code, b, wie) => reispolis.antwoord(code, b, wie)));
};
