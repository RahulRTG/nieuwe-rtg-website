/* RTG Thuis, deel "vergeten" (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   ALLES HANGT HIER AAN DE CODENAAM; een ledensleutel staat er niet. Dezelfde codenaam kan
   later van een ander zijn, dus op die plek komt iets te staan wat niemand kan heten.

   ALS GAST. Een verblijf dat nog moest beginnen vervalt zoals wanneer hij zelf annuleert
   (./annuleren.js) en de periode is weer vrij. De boeking blijft van de verhuurder, met de
   data, de prijs en de stand. Eruit gaan zijn naam, zijn bericht, zijn kostenplaats en wat
   hij in het gesprek schreef. Is hij er al, dan checkt de verhuurder hem uit.

   OF HIJ ER AL IS ZEGT DE DATUM, NIET DE KNOP. Inchecken vergeten mensen. Vanaf de dag van
   aankomst telt een bevestigd verblijf als begonnen: de gast houdt zijn deurcode, ook als de
   verhuurder weggaat. Laat de GAST zich verwijderen, dan staat elk verblijf dat begon op
   ingecheckt, ook een dat al voorbij is: alleen dan kan de verhuurder het nog afronden, en
   zonder afronden komt zijn uitbetaling er niet.

   ZIJN BEOORDELING STAAT OP GEEN LIJST MEER, EN HET CIJFER BLIJFT TELLEN: dezelfde keuze als
   bij de zaken (../ervaring/beoordelingen.js). Wat een verhuurder over HEM schreef telde
   alleen voor hem en gaat weg.

   ALS VERHUURDER. Zijn huis gaat weg: de titel, de plek en de huisregels zijn van hem, en
   anders bleef het te boeken terwijl niemand het meer kan beheren. Een aanvraag die nog
   openstond is dan afgewezen, een verblijf dat nog moet beginnen geannuleerd met alles
   terug; de gast ziet dat bij zijn reizen.

   GELD DAT NOG VASTSTAAT (./geld.js) wordt hier niet geboekt: dit bestand wacht nergens op.
   De boeking onthoudt alleen dat de gast of de verhuurder weg is. De uurronde
   (./geldvrij.js) geeft wie er nog is zijn deel; het deel van wie weg is blijft staan,
   want een rekening van hem bestaat niet meer. Dat regelt een mens. */
'use strict';
const heelnaam = require('../../lib/heelnaam');
const { OPEN, laatVervallen } = require('./annuleren');
const { datumIn } = require('../tijdzone');
const doorgang = require('../vergeten/doorgang');
const { WEG } = heelnaam;

// een aanvraag waar niemand ja op zei is nog geen verblijf, op welke dag ook
const moetNogBeginnen = (b) => b.status === 'aangevraagd' || b.status === OPEN || (b.status === 'bevestigd' && b.van > datumIn());

module.exports = ({ db }) => {
  const tak = doorgang(db);
  const rijen = (naam) => (Array.isArray(tak(naam)) ? tak(naam) : []);

  function alsGast(b, huis) {
    if (moetNogBeginnen(b)) laatVervallen(b, huis);
    else if (b.status === 'bevestigd') b.status = 'ingecheckt'; // zo kan de verhuurder hem uitchecken
    Object.assign(b, { gast: WEG, bericht: '', kostenplaats: null }, b.viaRtg ? { gastWeg: true } : {});
    if (b.status !== 'ingecheckt' || b.tot < datumIn()) b.deurcode = null; // wie er nog slaapt komt de deur in
    delete b.idem; delete b.poging;
  }
  function bijHem(b) {
    if (b.status === 'aangevraagd') b.status = 'afgewezen';
    else if (moetNogBeginnen(b)) { b.status = 'geannuleerd'; b.terugPct = 100; }
  }

  return function thuisVergeet(codenaam) {
    if (!codenaam) return;
    const naam = heelnaam(codenaam), huizen = tak('thuisHuizen') || {}, wensen = tak('thuisWens');
    const vanHem = (id) => !!huizen[id] && huizen[id].host === codenaam;
    const zonder = (o, veld) => { if (naam.noemt(o[veld])) o[veld] = naam.zonder(o[veld], WEG); };

    for (const b of rijen('thuisBoekingen')) {
      if (!b) continue;
      const berichten = Array.isArray(b.berichten) ? b.berichten : [];
      const gast = b.gast === codenaam, host = b.host === codenaam || vanHem(b.huisId);
      if (!gast && !host && !berichten.some((m) => m && m.van === codenaam)) continue;
      if (gast) alsGast(b, huizen[b.huisId]); else if (host) bijHem(b);
      if (b.host === codenaam) { b.host = WEG; if (b.viaRtg) b.hostWeg = true; }
      b.berichten = berichten.filter((m) => !m || m.van !== codenaam);
      // noemt de ander hem in zijn eigen woorden, dan gaat alleen die naam eruit
      for (const m of b.berichten) if (m) zonder(m, 'tekst');
      zonder(b, 'titel'); zonder(b, 'bericht');
    }

    const reviews = rijen('thuisReviews');
    for (let n = reviews.length - 1; n >= 0; n--) {
      const r = reviews[n];
      if (!r) continue;
      if (r.gast === codenaam && r.richting === 'host') reviews.splice(n, 1);
      else if (r.gast === codenaam) Object.assign(r, { gast: null, door: null, tekst: '', ref: null, gewist: true });
      else if (r.door === codenaam) Object.assign(r, { door: null, tekst: '' }); // zijn woorden over een gast; het cijfer is van die gast
      else zonder(r, 'tekst');
    }

    if (wensen) delete wensen[codenaam];
    for (const [id, h] of Object.entries(huizen)) {
      if (h && h.host === codenaam) delete huizen[id];
      else if (h && Array.isArray(h.coHosts) && h.coHosts.includes(codenaam)) h.coHosts = h.coHosts.filter((c) => c !== codenaam);
    }
  };
};
