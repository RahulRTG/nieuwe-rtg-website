/* Het chatantwoord als stroom: een regel JSON per gebeurtenis
   (application/x-ndjson), over dezelfde POST als het gewone antwoord, zodat
   inlog, taal en limieten niet opnieuw hoeven.

     {"type":"tekst","tekst":"..."}     een stuk voorproef (mag vaker)
     {"type":"klaar", ...}              het echte antwoord, zelfde vorm als zonder stroom
     {"type":"fout","error":"..."}      het lukte niet; de app haalt het gesprek opnieuw op

   De voorproef is nooit de waarheid: "klaar" draagt het bewaarde gesprek, en de
   app vervangt daarmee wat er live stond. Zo kan de schrobber aan het eind nog
   iets weghalen zonder dat het lid een ander antwoord bewaard ziet dan het las.

   Een lid dat weggaat, breekt het antwoord niet af: het gesprek wordt gewoon
   bewaard en staat er bij de volgende keer. We schrijven alleen niet meer. */
'use strict';
const { maakStroomSchrobber } = require('../../kern/rahul/stroomschrob');

module.exports = async function chatstroom(res, werk) {
  res.status(200);
  res.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no' });
  if (typeof res.flushHeaders === 'function') res.flushHeaders();
  const schrijf = (o) => { if (!res.writableEnded && !res.destroyed) res.write(JSON.stringify(o) + '\n'); };
  try {
    /* De voorproef gaat door de stroomschrobber: geen opener, geen sluiter. */
    const uit = await werk(maakStroomSchrobber((tekst) => { if (tekst) schrijf({ type: 'tekst', tekst: String(tekst) }); }));
    schrijf(Object.assign({ type: 'klaar' }, uit));
  } catch (e) {
    console.error('[chatstroom]', e && e.message);
    schrijf({ type: 'fout', error: 'Versturen mislukt.' });
  }
  if (!res.writableEnded) res.end();
};
