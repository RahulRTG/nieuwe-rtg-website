/* Werk (deelmodule van ./rtf.js): een RTF-gezinslid trekt zijn sollicitatie terug. */
'use strict';
const { sollicitatieTerug } = require('../../../kern/sollicitatiestand');
const { datum: klokDatum } = require('../../../lib/klok');
module.exports = (wctx, werving) => {
  const { app, rtf, save, notifySupplier, sseToSupplier } = wctx;

  /* Terugtrekken: alleen het profiel dat zelf solliciteerde. De werkgever leest niets
     over de herkomst (zie hierboven). */
  app.post('/api/rtf/solliciteer/intrek', (req, res) => {
    const b = req.body || {}, sess = rtf.verifieerProfiel(b.code, b.token);
    if (!sess) return res.status(403).json({ error: 'Log opnieuw in bij je gezin.' });
    for (const [code, lijst] of Object.entries(werving.alleSollicitaties())) {
      const a = lijst.find(x => x.id === String(b.id || '') && x.rtf && x.rtf.code === String(b.code).toUpperCase() && x.rtf.profielId === sess.p.id);
      if (!a) continue;
      const r = sollicitatieTerug(a, klokDatum().toISOString());
      if (r.error) return res.status(r.status).json({ error: r.error });
      save();
      notifySupplier(code, { icon: 'werk', title: 'Sollicitatie ingetrokken', body: 'Een kandidaat voor ' + a.func + ' heeft zich teruggetrokken.', beperkt: 'werving' });
      sseToSupplier(code, 'sync', { scope: 'team' }, { staffId: null });
      return res.json({ ok: true });
    }
    res.status(404).json({ error: 'Deze sollicitatie staat niet op je naam.' });
  });
};
