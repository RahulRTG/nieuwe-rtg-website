/* Opstarteigenaar: taalroutes. Ontvangt uitsluitend de hieronder genoemde
   afhankelijkheden; de aanroep in server.js bewaart de registratievolgorde. */
'use strict';
module.exports = ({ app, talen, aiPoort, i18n }) => {
/* Vertaal een bericht naar de taal van de ontvanger. Iedereen schrijft in de
   eigen taal; de lezer krijgt het in de zijne (en andersom). */
/* Publiek, want de taalkiezer staat al op het inlogscherm. Maar wel met een
   rem, en zonder inlog gaat er niets naar de AI-aanbieder: het woordenboek
   volstaat voor de knoppen die een uitgelogde bezoeker ziet. Zie de toelichting
   bij magAi in server/translate.js. */
app.post('/api/translate', require('../rem')({ windowMs: 60000, limit: 30 }), async (req, res) => {
  const text = String(req.body.text || '').slice(0, 1500);
  const to = talen.taalVan(req.body.to); // elke actieve wereldtaal mag als doel
  const from = req.body.from || undefined; // translate valideert tegen het register
  // De beslissing staat in kern/aipoort.js, zodat hij beproefd kan worden zonder
  // server en zonder AI-sleutel. Hier stond een regex op de HEADER, en die keurde
  // "Bearer x" goed: een doorgeefluik naar de aanbieder zonder enig account.
  const ingelogd = aiPoort.magAi(req);
  try {
    const out = await i18n.translate(text, to, from, { ai: ingelogd });
    res.json(out);
  } catch (e) {
    if (e.code === 'AI_BEVOEGDHEID_INGETROKKEN') return res.status(403).json({ error: 'Log opnieuw in om te vertalen.' });
    res.json({ text, translated: false });
  }
});

/* Wereldtalen: de actieve talen voor de taalkiezers in alle apps (publiek;
   ook de inlogschermen tonen de kiezer al). De schakelaars zelf zitten in de
   RTG Boardroom (/api/boardroom/talen). */
// Publiek en voor iedereen gelijk (alleen Boardroom-schakelaars sturen het), en
// bij elke app-boot geraakt: een response-cache haalt dit uit de staart. De
// sleutel is de handtekening van de actieve set, dus een taal aan/uit zetten
// verandert de sleutel en de cache is meteen ongeldig (geen staleness).
const talenCache = require('../lib/cache').antwoordCache({ ttl: 3600000, max: 8, sleutel: () => 'talen:' + talen.handtekening() });
/* De losse GitHub Pages-voordeur (index.html in de repositoryroot) draait op
   rahulrtg.github.io en gebruikt dezelfde taal-API. Alleen die vaste publieke
   voordeuren krijgen CORS; andere oorsprongen kunnen de response niet lezen. */
const { OORSPRONGEN: UI_CORS_ORIGINS } = require('../lib/voordeuren');
app.use(['/api/talen', '/api/vertaal/ui'], (req, res, next) => {
  const origin = String(req.get('origin') || '');
  if (UI_CORS_ORIGINS.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});
// talen: de actieve set (voor autodetectie + vertaling) en de VOLLEDIGE wereld
// (alle 114, met een aan/uit-vlag) zodat de taalkiezer alle landvlaggen toont.
app.post('/api/talen', talenCache, (req, res) => res.json({ talen: talen.actieve(), alle: talen.alle() }));
};
