/* Domein "stad": RTG Stad voor de BEWONER (de app "Mijn Stad" in het leden-OS).
   Kijken mag met elke ingelogde sessie, ook de gratis laag: de stad is van
   iedereen. Melden vraagt een RTG-profiel (codenaam), zodat de melder zijn
   eigen melding kan volgen en de veldploeg een aanspreekpunt heeft -- op
   pseudoniem, zoals alles in het huis.

   EEN PROFIEL, GEEN PAS (SAMENLEVING.md par. 11.4, besluit van 29 september
   2026). Melden en meepraten weigerden elke gast, ook een gratis account,
   terwijl de weigering zei dat een profiel volstond. Ze lopen nu langs de
   paspoortdeur van de bodem: een gratis account waarvan RTG het paspoort zag
   mag, een bezoeker zonder account niet, en een betaalde pas merkt niets. */
module.exports = (kern) => {
  const { app, auth, liveCodename, stad, idGeverifieerd } = kern;
  const paspoortdeur = require('../kern/onvervreemdbaar').maakPaspoortdeur({ idGeverifieerd });
  const stuur = (res, r) => r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r);
  const cn = req => liveCodename(req.session);

  // het bewonersbeeld: standen, scenario, waarschuwingen en mijn meldingen
  app.post('/api/stad/bewoner', auth, (req, res) => stuur(res, stad.stadBewonerBeeld(cn(req), { overzicht: req.body.overzicht === true })));

  // iets melden dat stuk of vol is; het staat direct op de veldwerk-lijst
  app.post('/api/stad/melding', auth, (req, res) => {
    if (!paspoortdeur(req, res)) return;
    /* de herhaalsleutel hoort bij de waarneming en de kern beslist over een
       herhaling (EIGEN in middleware/idempotentie-eigen.js) */
    stuur(res, stad.stadBewonerMeld({ codenaam: cn(req), zone: req.body.zone, soort: req.body.soort, tekst: req.body.tekst, idem: req.body.idem }));
  });

  /* HET ALGORITMEREGISTER, EN HET IS MET OPZET OPENBAAR.

     Welke rekenregels er in de stad meedraaien, wat ze mogen beslissen, welke
     gegevens ze gebruiken en waar ze de mist in gaan -- dat is precies de
     informatie waar een inwoner recht op heeft, en een register dat alleen
     achter de kantoorinlog staat geeft hem niets. Vandaar geen `auth`: dit is
     een publieke pagina zoals het privacybeleid dat ook is.

     Er staat niets persoonlijks in en niets dat over een individu gaat: het
     register beschrijft regels, geen mensen. Dat het niet achter een poort
     staat, is dus geen versoepeling maar de bedoeling. */
  app.post('/api/stad/algoritmes', (req, res) => stuur(res, kern.weefsel.weefselAlgoritmes()));
  app.get('/api/stad/algoritmes', (req, res) => stuur(res, kern.weefsel.weefselAlgoritmes()));

  /* HET BESLUITENREGISTER, om dezelfde reden openbaar als het
     algoritmeregister. Wat een stad besluit, met welke stemverhouding, tegen
     welk advies in en voor hoeveel geld, is geen bedrijfsinformatie maar de
     kern van waarom een inwoner er iets over te zeggen heeft. Er staan geen
     personen in: fracties stemmen met zetels, en een collegestem draagt een
     functie en geen dossier. */
  app.post('/api/stad/besluiten', (req, res) => stuur(res, kern.weefsel.weefselBesluiten({
    orgaan: req.body && req.body.orgaan, status: req.body && req.body.status })));
  app.get('/api/stad/besluiten', (req, res) => stuur(res, kern.weefsel.weefselBesluiten({})));

  /* Meepraten. Kijken mag met elke sessie; REAGEREN vraagt een RTG-profiel,
     want een raadpleging waarin dezelfde persoon twintig keer kan antwoorden
     meet niets. Eén reactie per codenaam, te wijzigen zolang hij loopt. */
  app.post('/api/stad/raadplegingen', auth, (req, res) => stuur(res, kern.weefsel.weefselRaadplegingen({
    codenaam: cn(req), alleenOpen: req.body.alleenOpen === true })));
  app.post('/api/stad/raadpleging/reageer', auth, (req, res) => {
    if (!paspoortdeur(req, res)) return;
    stuur(res, kern.weefsel.weefselReageer({ raadplegingId: req.body.id, codenaam: cn(req),
      keuze: req.body.keuze, tekst: req.body.tekst, zone: req.body.zone }));
  });
};
