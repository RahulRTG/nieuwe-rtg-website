/* Opstarteigenaar: clusterbesturing. Ontvangt uitsluitend de hieronder genoemde
   afhankelijkheden; de aanroep in server.js bewaart de registratievolgorde. */
'use strict';
module.exports = ({ app, veiligGelijk, db, load, migreerLokaleToegang, initRealtime, startSqliteSync, startPostgres, backupData }) => {
/* ---- failover-cluster (server/trio.js): drie servers, een actief ----
   De poortwachter promoveert of degradeert een server via deze endpoints.
   Alleen bereikbaar met de clustersleutel die het trio bij de start deelt;
   draait de server los (zonder sleutel), dan bestaan ze feitelijk niet. */
const CLUSTER_KEY = process.env.RTG_CLUSTER_KEY || null;
let overname = 0;
app.post('/api/cluster/:actie', async (req, res) => {
  /* veiligGelijk en geen !==: dit is de sleutel waarmee een server actief wordt
     gemaakt of teruggezet naar standby, en een gewone vergelijking stopt bij het
     eerste verschillende teken. Op een netwerk waar je duizenden pogingen kunt
     doen is dat een meetbaar verschil per positie. Overal elders in dit huis
     staat al veiligGelijk; uitgerekend de zwaarste knop van het cluster stond
     nog op de kale vergelijking. */
  if (!CLUSTER_KEY || !veiligGelijk(String(req.get('x-rtg-cluster') || ''), CLUSTER_KEY)) return res.status(404).json({ error: 'Onbekend.' });
  const nr = process.env.RTG_SERVER || '1';
  if (req.params.actie === 'promote') {
    const poging = ++overname;
    /* `promote` maakt schrijvend EN leider; `promote?leider=0` maakt alleen
       schrijvend. Dat tweede is de spreidingsmodus (server/trio-spreiding.js):
       daar nemen alle gezonde servers verkeer aan, maar de klussen die per
       installatie een keer horen te gebeuren blijven bij een. Zonder de
       queryparameter verandert er niets aan wat de poortwachter altijd al deed. */
    const wordtLeider = String(req.query && req.query.leider) !== '0';
    // Eerst schrijfrecht, dan de verse data van schijf laden (bestaat er nog
    // geen database, dan wordt de seed nu ook echt bewaard) en tot slot de
    // realtime-tabellen (sessies, notificaties) opnieuw opbouwen.
    db.writable = true;
    db.leider = wordtLeider;
    try {
      // Herladen en migreren vervangen de procesbron, niet de werkkopie van
      // dit beheerverzoek. De normale verkeerspoort blijft intussen gesloten.
      await require('../db/verzoekcontext').zonder(async () => {
        load(); migreerLokaleToegang(); initRealtime();
      // load vervangt de bron. Ook na een overname moet dezelfde ledgerstart
      // aflopen; een oude gereedverklaring hoort bij de vorige werkkopie.
        await startSqliteSync();
        await startPostgres();
      });
    } catch (e) {
      if (poging !== overname) return res.status(409).json({ error: 'Deze overname is door een nieuwere clusteropdracht vervangen.' });
      db.writable = false;
      db.leider = false;
      return res.status(500).json({ error: 'Data laden, migreren of herstellen mislukte: ' + e.message });
    }
    if (poging !== overname) return res.status(409).json({ error: 'Deze overname is door een nieuwere clusteropdracht vervangen.' });
    console.log('[cluster] server ' + nr + (wordtLeider ? ' neemt over en is nu actief' : ' loopt mee en neemt verkeer aan'));
    /* En meteen een backup. backupData() slaat alles over wat geen leider is
       (die maken er terecht geen), en draait verder alleen op zijn eigen klok. In de
       trio-opstelling start ELKE server als standby, dus tot deze regel was er
       na een overname tot de volgende ronde geen verse backup -- juist in het uur
       waarin er net iets is omgevallen. Een meelopende server valt hier vanzelf
       doorheen: die is wel schrijvend maar geen leider. */
    try { backupData(); } catch (e) { console.warn('[cluster] backup na overname mislukt:', e.message); }
  } else if (req.params.actie === 'demote') {
    overname++;
    db.writable = false;
    db.leider = false;
    console.log('[cluster] server ' + nr + ' gaat terug naar standby');
  } else return res.status(400).json({ error: 'Onbekende actie.' });
  res.json({ ok: true, active: db.writable, leider: !!db.leider });
});
  return { CLUSTER_KEY };
};
