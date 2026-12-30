/* Het werknemersportaal: komt er een LOONSTROOK uit, van de klok tot het
   scherm van de medewerker?

   WAAROM DEZE TOETS ER IS. De hele loonlaag (regelpakket, motor, run, journaal)
   was in stukken getoetst en elk stuk stond groen -- maar er kwam nooit een
   strook uit, want er was geen enkele manier om een CONTRACT vast te leggen.
   /api/office/payroll/run/open slaat iedereen zonder contract over (terecht: een
   uurloon verzinnen is erger dan een lege run), dus elke run was leeg. Geen
   enkele losse toets kon dat zien; ze leverden hun eigen contract mee.

   Deze toets loopt daarom de HELE keten af, over echte HTTP:
     wervingslink -> RTG-account -> contract -> klok -> loonrun -> vier ogen
     -> definitief -> /api/member/loonstroken
   en eist aan het eind een bedrag met een uitleg erbij.

   TWEE DINGEN DIE DE OPZET BEPALEN, en allebei zijn het regels en geen hindernis:

   1. DE UREN KOMEN UIT DE KLOK VAN DE ZAAK, niet uit het verzoek. Een toets kan
      dus geen uren meesturen. Daarom draait de server twee keer: een keer om te
      werven, dan zetten we diensten in db.json zoals de klok ze schrijft, en dan
      pas de loonrun. Omslachtig, maar het alternatief is een achterdeur in
      run/open -- en die zou in productie ook openstaan.
   2. DE ZAAK MOET IN NEDERLAND STAAN. De run vraagt het regelpakket van het land
      van de zaak, en er ligt alleen een NL-jaargang. Vandaar Meridiaan Toren en
      niet een van de tweeenzeventig Spaanse demo-zaken: die kunnen tot er een
      ES-jaargang ligt geen loonrun draaien, en dat hoort ook zo -- met Nederlandse
      tarieven Spaans loon rekenen is erger dan niet rekenen.

   De mutatie die hem hoort te laten zakken: haal
   /api/supplier/payroll/contract uit server/routes/payroll-os-zaak.js. Dan is
   de run weer leeg en heeft de medewerker geen strook.

   Draai los: node --test test/loonstrook-portaal.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('van de wervingslink tot de loonstrook van de medewerker', async () => {
  await require('./lib/loonstrook-portaal')();
});

/* Het scherm stuurde bij elk verzoek '{}' als lijf, ook bij het dossier: de
   runId kwam nooit aan en elk dossier antwoordde 404. Deze toets haalt de
   api-functie uit het scherm en kijkt wat er werkelijk over de lijn gaat. */
test('het loonstrookscherm stuurt de runId van het dossier echt mee', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'apps', 'loonstrook.html'), 'utf8');
  const bron = html.match(/function api\([^)]*\) \{[\s\S]*?\n  \}/);
  assert.ok(bron, 'de api-functie staat in het scherm');
  const verstuurd = [];
  const fetch = async (pad, opties) => { verstuurd.push({ pad, lijf: opties.body }); return { ok: true, json: async () => ({}) }; };
  const api = new Function('fetch', 'tok', bron[0] + '; return api;')(fetch, 'sleutel');
  await api('/api/member/dossier', { runId: 'run_abc' });
  assert.equal(verstuurd[0].pad, '/api/member/dossier');
  assert.equal(JSON.parse(verstuurd[0].lijf).runId, 'run_abc', 'de runId gaat mee in het lijf');
  assert.match(html, /api\('\/api\/member\/dossier', \{ runId/, 'en het dossier vraagt er ook om');
});
