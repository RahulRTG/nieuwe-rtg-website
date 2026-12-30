/* Opstarteigenaar: beschikbaarheidsroutes. Ontvangt uitsluitend de hieronder genoemde
   afhankelijkheden; de aanroep in server.js bewaart de registratievolgorde. */
'use strict';
module.exports = ({ app, testomgeving, anthropic, betaal, dataBeschikbaar, clusterStand, opslagKlaar, pgPoolStatus, STORE, postgresSchrijfStand }) => {
// Liveness: draait het proces? (Voor de load balancer/monitor, altijd 200 als
// het proces leeft.)
app.get('/api/health', (req, res) => {
  const omgeving = testomgeving.status(process.env);
  const model = require('../ai-stand').beschikbaarheid(anthropic);
  res.json({
    ok: true, ...omgeving, ai: model.modus, verwerking: model.verwerking,
    betalen: betaal.AANBIEDER,
    /* `active`: schrijft dit proces? `leider`: doet het het werk dat per
       installatie een keer gebeurt (de backup)? Alleen in spreidingsmodus
       (RTG_SPREIDING=1) verschillen ze. */
    server: Number(process.env.RTG_SERVER || 1), active: clusterStand().writable, leider: clusterStand().leider,
    domeinen: process.env.RTG_DOMAINS || 'alle',
    // B10: code of passkey (kern/kantoor/productiedeur.js deurStand)
    kantoordeur: require('../kern/kantoor/productiedeur').deurStand(),
    pid: process.pid, up: Math.round(process.uptime())
  });
});

/* De satelliet-ping en de /api/doos/-vloot (sleutelwacht, kloon, status,
   meting, buurmelding, rapport) staan in server/routes/doos.js en worden
   verderop met de andere routers gemount, nadat kern klaar is. De proxy- en
   journaallagen die elke aanvraag omhullen, staan hierboven. */

/* Alleen in de testsuite: twee opzettelijke storingen om de foutisolatie te
   BEWIJZEN. /api/test/bug gooit een async fout (die ene aanvraag krijgt 500,
   het proces leeft door); /api/test/crash laat dit proces echt sterven (de
   vloot-toezichthouder moet hem herstarten, de andere apps merken niets). */
if (process.env.NODE_ENV === 'test') {
  app.post('/api/test/bug', async () => { throw new Error('opzettelijke testbug'); });
  app.post('/api/test/crash', (req, res) => { res.json({ ok: true, doei: true }); setTimeout(() => process.exit(1), 50); });
}

// Readiness: mag deze instance verkeer krijgen? Controleert dat de datalaag
// echt bruikbaar is (kan lezen). Een standby- of half-gestarte server geeft 503,
// zodat de load balancer hem overslaat tot hij klaar is.
app.get('/api/ready', (req, res) => {
  let dataOk = false;
  try { dataOk = dataBeschikbaar(); } catch (e) { dataOk = false; }
  // Echt klaar = de duurzame opslag is geladen. In Postgres-modus telt "geladen"
  // pas als de gedeelde data binnen is en het RAM-venster uit het grootboek is
  // bijgewerkt; zo krijgt een nog warmdraaiende instance nog geen verkeer van de
  // load balancer (het boot-bottleneck-risico bij een herstart onder druk).
  let klaar = dataOk;
  try { klaar = opslagKlaar(); } catch (e) { klaar = false; }
  let intrekking = { gekoppeld: false, soort: 'geen', gereed: false };
  try { intrekking = require('../kern/intreksignaal').stand(); } catch (e) {}
  const redisGereed = !process.env.REDIS_URL ||
    (intrekking.gekoppeld && intrekking.soort === 'redis' && intrekking.gereed);
  klaar = klaar && redisGereed;
  let pool = null;
  try { pool = pgPoolStatus(); } catch (e) { pool = null; }
  let betaalbewijs = 'onbekend';
  try { betaalbewijs = require('../kern/betaalwaarheid/bewijsruimte').stand(); } catch (e) {}
  res.status(klaar ? 200 : 503).json({
    ready: klaar, data: dataOk, writable: !!clusterStand().writable, store: STORE,
    ...(STORE === 'postgres' ? postgresSchrijfStand() : {}),
    ...(pool ? { pool } : {}),
    redis: process.env.REDIS_URL ? 'geconfigureerd' : 'uit', redisGereed,
    intrekking, betaalbewijs, up: Math.round(process.uptime())
  });
});
};
