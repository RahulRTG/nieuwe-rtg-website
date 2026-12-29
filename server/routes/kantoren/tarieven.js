/* Kantoren, deel "tarieven": centrale diensttarieven beheren vanuit de boardroom.

   Alleen `boardroomAuth`: een tarief bepaalt wat RTG in de toekomst in rekening
   kan brengen. `PARTNER_COMMISSIE` (over omzet) blijft bewaakt in
   kern/commercie/vergoeding.js en is hier bewust alleen-lezen (0%).

   Gemount vanuit ./geld.js (op dezelfde db/save zonder extra kern-sleutel). */
'use strict';

const { wie: envelopWie } = require('../../opzet/envelop');
const { maakDienstTarieven } = require('../../kern/commercie/tarieven');

module.exports = (ctx) => {
  const { app, boardroomAuth, db, save } = ctx;
  const dienstTarieven = maakDienstTarieven({ db, save });

  app.post('/api/office/tarieven', boardroomAuth, (req, res) => {
    res.json(dienstTarieven.overzicht());
  });

  app.post('/api/office/tarieven/zet', boardroomAuth, (req, res) => {
    const b = req.body || {};
    const r = dienstTarieven.zet({
      sleutel: b.sleutel,
      waarde: b.waarde,
      reden: b.reden,
      ingangsDatum: b.ingangsDatum,
      door: envelopWie(req) || 'boardroom'
    });
    res.status(r.status || 200).json(r);
  });
};
