/* Opstarteigenaar: zegelroutes. Ontvangt uitsluitend de hieronder genoemde
   afhankelijkheden; de aanroep in server.js bewaart de registratievolgorde. */
'use strict';
module.exports = ({ app, auth, supplierAuth, accounts, DATA_DIR, logActivity }) => {
/* ---------- RTG Zegel: bewijs zonder tonen (offline verifieerbaar) ----------
   Een lid bewijst een FEIT aan een partner (18+, geldig lid, welke pas) zonder
   de onderliggende data te tonen. Het zegel is een Ed25519-token dat de partner-
   /PDA-app met alleen de publieke sleutel controleert -- dus offline. Het
   onderwerp is een paarsgewijs pseudoniem: twee venues kunnen een lid niet
   matchen. Zie server/lib/zegel.js. */
const zegel = require('../lib/zegel').maakZegel({ dataDir: DATA_DIR });
const zegelfeiten = require('../kern/zegelfeiten').maakZegelfeiten({ accounts });
// de publieke sleutel: hiermee verifieert een partner-app een zegel zonder server.
app.get('/api/zegel/sleutel', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json({ sleutel: zegel.publiekeSleutel(), alg: 'ed25519' });
});
// een lid maakt een momentbewijs voor een partner: alleen de GEVRAAGDE en WARE
// feiten gaan mee (selectieve onthulling); ruwe gegevens komen er nooit in.
app.post('/api/zegel/maak', auth, (req, res) => {
  const sess = req.session;
  const partner = typeof req.body.partner === 'string' ? req.body.partner.slice(0, 64) : null;
  const gevraagd = Array.isArray(req.body.claims) && req.body.claims.length ? req.body.claims : ['lid'];
  // wat er getekend mag worden staat in kern/zegelfeiten.js (een leeftijd alleen als hij GEZIEN is)
  const { claims, nietBewezen } = zegelfeiten(sess, gevraagd);
  const seed = sess.key || (sess.account && sess.account.id) || 'onbekend';
  const geldigMin = Math.max(1, Math.min(60, Number(req.body.geldigMin) || 5));
  const token = zegel.zegel({ codenaam: seed, partner, claims, geldigMin });
  res.json({ token, claims, sub: zegel.pseudoniem(seed, partner), geldigMin, nietBewezen });
});
// een partner/PDA controleert een zegel (kan ook offline met de publieke sleutel).
app.post('/api/zegel/controleer', (req, res) => {
  res.json(zegel.controleer(String((req.body && req.body.token) || '')));
});
// een leverancier voert een officiele ID-/leeftijdscontrole uit met het Zegel:
// de server verifieert opnieuw (vertrouwt de client niet) en legt de controle
// vast in het activiteitenlog. Nooit de echte naam, alleen het bewezen feit en
// het paarsgewijze pseudoniem; RTG staat er met de handtekening garant voor.
app.post('/api/supplier/zegel/check', supplierAuth, (req, res) => {
  const r = require('../../public/shared/zegelcheck').voorPartner(
    zegel.controleer(String((req.body && req.body.token) || '')), req.supplier.code);
  const claims = r.geldig ? (r.claims || {}) : {};
  const samenvatting = r.geldig
    ? (Object.keys(claims).map(k => k === 'pas' ? 'pas ' + claims[k] : k).join(', ') || 'geen claims')
    : ('afgewezen (' + (r.reden || 'ongeldig') + ')');
  logActivity(req.supplier.code, req.actor, 'ID-/leeftijdscheck via Zegel: ' + (r.geldig ? 'geldig · ' + samenvatting : samenvatting));
  res.json(r);
});
  return { zegel };
};
