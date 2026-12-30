/* Backoffice (deelmodule): Salon-ontmoetingen (SOS, live meekijken) en de Salon-naleving.
   Draait op de gedeelde kern; gemount vanuit routes/office.js. */
module.exports = (octx) => {
  const { kern, officeQueryMag } = octx;
  const { app, db, officeAuth, ontmoetKantoorState, ontmoetSosAf, ontmoetSignaalLid } = kern;
  const { salonProfielCompleet, salonItemsVan } = kern.salonKantoor;

  /* Salon-ontmoetingen: het RTG-veiligheidsteam ziet de lopende afspraken met
     live-locatie, handelt SOS-en af en kan bij een SOS live meekijken (WebRTC). */
  app.post('/api/office/ontmoetingen', officeAuth, (req, res) => {
    res.json(ontmoetKantoorState());
  });
  app.post('/api/office/ontmoeting/sos-af', officeAuth, (req, res) => {
    const r = ontmoetSosAf(String(req.body.dateId || ''), String(req.body.sosId || ''), req.actor && req.actor.name);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json({ ok: true, ontmoetingen: ontmoetKantoorState() });
  });
  // WebRTC-antwoord van kantoor naar het lid (live meekijken bij een SOS)
  app.post('/api/office/ontmoeting/signaal', officeAuth, (req, res) => {
    const r = ontmoetSignaalLid(String(req.body.dateId || ''), String(req.body.naarKey || ''), req.body.payload || null);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json({ ok: true });
  });

  // Naleving van de Salon-verplichting: welke partners zijn (niet) zichtbaar
  app.post('/api/office/salon-naleving', officeAuth, (req, res) => {
    const lijst = db.data.suppliers.map(s => {
      const t = Object.assign({}, db.data.supplierTypes[s.type] || {}, { caps: db.capsVan(s) });
      const bio = ((s.salon && s.salon.bio) || '').trim();
      const heeftFoto = !!(s.salon && s.salon.foto) || (Array.isArray(s.photos) && s.photos.length > 0);
      return {
        code: s.code, name: s.name, type: t.label || s.type, city: s.city,
        compleet: salonProfielCompleet(s), bio: bio.length >= 15, foto: heeftFoto,
        items: salonItemsVan(s.code), volgers: (s.salon && s.salon.volgers.length) || 0
      };
    });
    res.json({
      totaal: lijst.length,
      compleet: lijst.filter(x => x.compleet).length,
      achter: lijst.filter(x => !x.compleet),
      partners: lijst.sort((a, b) => (a.compleet === b.compleet ? 0 : a.compleet ? 1 : -1))
    });
  });
};
