/* Domein "mobiliteit" (deelmodule): de hele reis. Vlucht, ritten en kaartjes
   van losse vervoerders in een keer (kern/mobiliteit/heelreis.js).

   Boeken en bijwerken raken DERDEN -- een airline, een chauffeur, een
   vervoerder -- en gaan dus langs de gegevenspoort, met beide vragen: de papieren
   voor de vlucht en het telefoonnummer voor de rit. Plannen, kijken en een
   vastgelopen boeking loslaten vragen niets nieuws van het lid. */
'use strict';
module.exports = (kern, { stuur }) => {
  const { app, auth, gegevensStop } = kern;
  const reis = kern.mobiliteitReis;
  // de weigering staat bij de toets, zoals in routes/mobiliteit.js: zo leest de gastmeter haar tekst
  const geenGast = (req, res) => {
    if (req.session.tier === 'guest') { res.status(403).json({ error: 'Een hele reis boeken is voor leden.' }); return true; }
    return false;
  };
  const veilig = async (res, werk) => {
    try { stuur(res, await werk()); }
    catch (e) { res.status(503).json({ error: 'Dit lukte nu niet. Kijk bij Mijn reizen wat er vastligt.' }); }
  };
  // de punten van het plan zijn voor de server; het scherm toont namen
  const zonderPunten = plan => JSON.parse(JSON.stringify(plan, (k, v) => (['punten', 'aankomst', 'lat', 'lng'].includes(k) ? undefined : v)));

  app.post('/api/mob/heelreis/plan', auth, (req, res) => {
    if (!geenGast(req, res)) veilig(res, () => zonderPunten(reis.heelPlan(req.session, req.body || {})));
  });
  app.post('/api/mob/heelreis/boek', auth, (req, res) => {
    if (geenGast(req, res) || gegevensStop(req, res, 'vlucht') || gegevensStop(req, res, 'reservering')) return;
    const b = req.body || {};   // de herhaalsleutel: EIGEN in middleware/idempotentie-eigen.js
    veilig(res, () => reis.heelBoek(req.session, Object.assign({}, b, { idem: b.idem })));
  });
  // wat er op de bestemming echt te regelen is; aanvragen gaat langs de eigen wegen
  app.post('/api/mob/heelreis/aanbod', auth, (req, res) => {
    if (!geenGast(req, res)) veilig(res, () => kern.bestemmingsaanbod(req.session, req.body || {}));
  });
  app.post('/api/mob/heelreis/mijn', auth, (req, res) => {
    if (!geenGast(req, res)) veilig(res, () => reis.heelMijn(req.session));
  });
  app.post('/api/mob/heelreis/loslaten', auth, (req, res) => {
    if (!geenGast(req, res)) veilig(res, () => reis.heelLoslaten(req.session, String((req.body || {}).id || '')));
  });
  app.post('/api/mob/heelreis/bijwerken', auth, (req, res) => {
    if (geenGast(req, res)) return;
    const b = req.body || {};
    if (b.akkoord !== undefined && gegevensStop(req, res, 'reservering')) return;
    veilig(res, () => reis.heelBijwerken(req.session, { id: String(b.id || ''), akkoord: b.akkoord }));
  });
};
