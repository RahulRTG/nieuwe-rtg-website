/* EEN EIGEN SALON-POST WEGHALEN namens de zaak. Een lid kon dat al (kern/salon), een zaak niet:
   een post met een fout erin bleef staan.

   Liggen er nog codes van een aanbieding die iemand kan verzilveren, dan verdwijnt de post wel
   uit De Salon maar blijft de rij bestaan (archief): de zaak houdt zich aan wat zij uitgaf, en
   wie zo'n code heeft krijgt bericht dat hij geldig blijft. */
'use strict';
module.exports = (kern, { posts }) => {
  const { app, supplierAuth, managerOnly, save, logActivity, broadcastSync, notify } = kern;
  const { salon } = kern.salonZaak, { salonClaimcode } = kern.codebewijsZaak;

  app.post('/api/supplier/salon/weg', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const lijst = posts(), i = lijst.findIndex(p => p.partnerCode === req.supplier.code && String(p.id) === String(req.body.id));
    const p = lijst[i];
    if (!p || p.archief) return res.status(404).json({ error: 'Deze post staat niet meer in De Salon.' });
    const open = ((p.deal && p.deal.claims) || []).filter(c => salonClaimcode.publiek(p, c).status === 'actief');
    if (open.length) p.archief = true; else lijst.splice(i, 1);
    save();
    if (!open.length) salon.ruim([p]); // de foto's gaan mee
    for (const c of open) if (c.key) notify(c.key, { icon: 'attenties', title: 'De Salon', scope: 'salon',
      body: req.supplier.name + ' haalde "' + p.deal.titel + '" uit De Salon. Uw code blijft geldig.' });
    logActivity(req.supplier.code, req.actor, 'haalde een post van De Salon');
    broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
    res.json({ ok: true, codesOpen: open.length });
  });
};
