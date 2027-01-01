/* Sociale laag RTF (deelmodule): de verplichte onboarding en het gezinscontract.
   Gemount vanuit ./vrienden.js op de gedeelde context. */
'use strict';
module.exports = (sctx) => {
  const { kern, rtfOnbSess, rtfSociaal } = sctx;
  const { app, express, db, onboarding } = kern;
/* Verplichte onboarding + contract voor RTF-leden: dezelfde platform-scope 'rtg',
   maar met de RTF-handle als sleutel. RTF vraagt standaard de contactgegevens + het
   contract (geen paspoort; dat is voor de reispas). */
async function actueleOnboarding(req, res, next) {
  try {
    if (typeof db.verversVerzoekCollectie === 'function') await db.verversVerzoekCollectie('foundation');
    else if (process.env.DATABASE_URL || process.env.PG_URL) throw new Error('Geen actuele gedeelde gezinsstand');
    next();
  } catch (_) {
    res.status(503).json({ error: 'De gezinssessie kan nu niet veilig worden gecontroleerd. Probeer het opnieuw.' });
  }
}
app.post('/api/rtf/onboarding/status', actueleOnboarding, (req, res) => {
  const s = rtfSociaal(req, res); if (!s) return;
  res.json(onboarding.status('rtg', rtfOnbSess(s)));
});
app.post('/api/rtf/onboarding/opslaan', express.json({ limit: '256kb' }), actueleOnboarding, (req, res) => {
  const s = rtfSociaal(req, res); if (!s) return;
  res.json(onboarding.slaOp('rtg', rtfOnbSess(s), req.body.velden || {}));
});
app.post('/api/rtf/onboarding/teken', actueleOnboarding, async (req, res) => {
  const s = rtfSociaal(req, res); if (!s) return;
  const r = await onboarding.tekenGezinVast(req.body.code, req.body.token, req.body.naam, req.body.akkoord === true, req.body.expectedVersion);
  if (r.error) return res.status(r.status).json({ error: r.error, ...(r.code ? { code: r.code } : {}) });
  res.json(r);
});
};
