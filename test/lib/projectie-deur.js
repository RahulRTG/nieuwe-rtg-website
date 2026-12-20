'use strict';
/* DE TOETSDEUR VAN DE AUDITPROJECTIE (server/db/audit-projectie.js).

   Een pagina-object draagt buiten de projectie alleen zijn bevroren nummers.
   De bytes, de staarttekst en de identiteitskaart staan in WeakMaps binnen de
   instantie, zodat geen module VIA HET PAGINA-OBJECT een uitgedeelde rij kan
   vastpakken, een nummer kan omleggen of de bytes even kan vervalsen en
   terugzetten (de tegenlezing van 17 december 2026). Langs een andere weg kan
   code in het proces dat deels nog wel, vooral door een bestaande ingebouwde
   functie te vervangen (zoals van Map of WeakRef): de onthouden controles
   merken zo'n rij of oordeel dan niet meer op, waar de oude herberekening per
   aanroep dat de keer erna wel deed. Wat dicht is en wat open, staat onder
   WAAR DE GRENS LIGT in de kop van de projectie.

   Een toets die die interne staat moet ZIEN (een kaart die geen verdwenen
   rijen vasthoudt) of in het geheugen moet BESCHADIGEN (om te bewijzen dat
   de afdruk dat bij de volgende vraag ziet), komt er via `proef` bij. Die
   deur bestaat alleen als de module onder NODE_ENV=test is geladen; in
   productie (NODE_ENV=production of niet gezet) is er geen.

   Een gesloten pagina draagt naast haar bytes de som van haar tekst, en
   vers() gooit als het uitpakken een andere tekst geeft. Wie alleen de bytes
   vervangt, ziet dus een fout (dat legt een toets apart vast); een toets die
   wil nabootsen dat de INHOUD van een pagina in het geheugen samenhangend
   omvalt, vervangt bytes en som samen met vervang().

   laad()        laadt de module vers onder NODE_ENV=test en zet daarna de stand
                 en de require-cache terug: de rest van het toetsbestand houdt
                 de module zoals productie haar ziet, zonder deur.
   onderTest(t)  zet NODE_ENV=test voor de duur van een toets die de echte
                 opslag laadt; roep hem aan VOOR ./audit-rijen-fixture.js, die
                 server/ vers inlaadt.
   vervang(c, t) geeft de inhoud c van een gesloten pagina (uit proef.inhoud)
                 de gecomprimeerde tekst t en de som daarvan. */
const pad = require.resolve('../../server/db/audit-projectie');
const terug = oud => { if (oud === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oud; };
function laad() {
  const oud = process.env.NODE_ENV;
  delete require.cache[pad]; process.env.NODE_ENV = 'test';
  try {
    const projectie = require(pad);
    if (!projectie.proef) throw new Error('de projectie heeft onder NODE_ENV=test geen toetsdeur');
    return projectie;
  } finally { terug(oud); delete require.cache[pad]; }
}
function onderTest(t) {
  const oud = process.env.NODE_ENV; process.env.NODE_ENV = 'test';
  t.after(() => terug(oud));
}
function vervang(inhoud, tekst) {
  inhoud.bytes = require('node:zlib').deflateRawSync(tekst);
  inhoud.som = require('node:crypto').hash('sha256', tekst, 'base64');
}
module.exports = { laad, onderTest, vervang };
