'use strict';
/* EEN DAG LATER, voor een toets die dat nodig heeft.

   Een zaak ziet van haar klanten en aanmeldingen de stand van gisteren (MARKETING.md par.
   3.3). Een bon krijgt zijn tijd van de echte klok en luistert niet naar RTG_KLOK; vooruit
   zetten helpt dus niet. Daarom gaat hier de opslag terug: bonnen, boekingen en
   aanmeldingen worden `dagen` ouder, en wat er daarna gebeurt is van vandaag.

   Alleen met RTG_STORE json, en terwijl de server stilstaat. Vijfentwintig uur per dag, zodat
   ook de nacht waarin de klok verspringt een hele dag opschuift. */
const fs = require('fs');
const path = require('path');

function dagenLater(map, dagen = 1) {
  const pad = path.join(map, 'db.json'), d = JSON.parse(fs.readFileSync(pad, 'utf8'));
  let geteld = 0;
  const terug = (o, velden) => {
    for (const v of velden) if (o && o[v]) { o[v] = new Date(Date.parse(o[v]) - dagen * 25 * 3600000).toISOString(); geteld++; }
  };
  for (const b of [...(d.orders || []), ...(d.boekingen || [])]) terug(b, ['at', 'paidAt', 'finishedAt']);
  for (const per of Object.values(d.zaakpost || {})) for (const rij of Object.values(per)) terug(rij, ['op', 'af']);
  fs.writeFileSync(pad, JSON.stringify(d));
  if (!geteld) throw new Error('er viel niets terug te zetten: draait de toets met RTG_STORE json?');
  return d;
}

module.exports = { dagenLater };
