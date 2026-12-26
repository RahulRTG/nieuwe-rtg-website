/* Backoffice (deelmodule): centrale diensttarieven beheren vanuit de boardroom.

   Alleen `boardroomAuth`: een tarief bepaalt wat RTG in de toekomst in rekening
   kan brengen. `PARTNER_COMMISSIE` (over omzet) blijft bewaakt in
   kern/commercie/vergoeding.js en is hier bewust alleen-lezen (0%).

   Gemount vanuit routes/office.js. */
module.exports = (octx) => {
  const { kern } = octx;
  const { app, boardroomAuth, boardroomWie, dienstTarieven } = kern;

  app.post('/api/office/tarieven', boardroomAuth, (req, res) => {
    if (!dienstTarieven) return res.status(503).json({ error: 'Tarieventabel is nog niet geladen.' });
    res.json(dienstTarieven.overzicht());
  });

  app.post('/api/office/tarieven/zet', boardroomAuth, (req, res) => {
    if (!dienstTarieven) return res.status(503).json({ error: 'Tarieventabel is nog niet geladen.' });
    const b = req.body || {};
    const r = dienstTarieven.zet({
      sleutel: b.sleutel,
      waarde: b.waarde,
      reden: b.reden,
      ingangsDatum: b.ingangsDatum,
      door: boardroomWie(req)
    });
    res.status(r.status || 200).json(r);
  });
};
