/* Edge uses the existing plan/authority owners, without a model or new action registry. */
'use strict';
const { compileer } = require('../kern/stuur/plan');
const { bouw } = require('../kern/stuur/plantweeling');
module.exports = (kern, isoContext) => {
  const motor = require('../kern/stuur/edge-planmotor')();
  kern.app.post('/api/member/doe/plan', kern.auth, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const input = req.body || {};
      if (!Array.isArray(input.stappen) || input.stappen.length > 24 || JSON.stringify(input).length > 16000)
        return res.status(400).json({ error: 'Ongeldig of te groot plan.' });
      const plan = compileer(input, 'member');
      const allowed = kern.stuurPaden(kern.app, 'member', isoContext(req));
      if (plan.stappen.some(s => !allowed.includes(s.capability)))
        return res.status(403).json({ error: 'Een stap is niet beschikbaar binnen uw huidige bevoegdheden.' });
      if (!plan.uitvoerbaar) return res.status(409).json({ error: plan.samenvatting, plan });
      const controle = await motor(plan);
      if (!controle.geldig) return res.status(503).json({ error: controle.reden, motor: controle });
      res.json({ ok: true, plan, motor: controle, tweeling: bouw(plan), uitgevoerd: false });
    } catch (_) { res.status(400).json({ error: 'Het plan kon niet worden gecontroleerd.' }); }
  });
};
