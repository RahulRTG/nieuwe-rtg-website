/* RTG Thuis, deel "vergeten" (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   ALLES HANGT HIER AAN DE CODENAAM; een ledensleutel staat er niet. Dezelfde codenaam kan
   later van een ander zijn, dus op die plek komt iets te staan wat niemand kan heten.

   ALS GAST. Een verblijf dat nog moest beginnen vervalt zoals wanneer hij zelf annuleert
   (./annuleren.js) en de periode is weer vrij. De boeking blijft van de verhuurder, met de
   data, de prijs en de stand. Eruit gaan zijn naam, zijn bericht, zijn kostenplaats en wat
   hij in het gesprek schreef. Is hij al ingecheckt, dan checkt de verhuurder hem uit.

   ZIJN BEOORDELING STAAT OP GEEN LIJST MEER, EN HET CIJFER BLIJFT TELLEN: dezelfde keuze als
   bij de zaken (../ervaring/beoordelingen.js). Wat een verhuurder over HEM schreef telde
   alleen voor hem en gaat weg.

   ALS VERHUURDER. Zijn huis gaat weg: de titel, de plek en de huisregels zijn van hem, en
   anders bleef het te boeken terwijl niemand het meer kan beheren. Een aanvraag die nog
   openstond is dan afgewezen, een bevestigd verblijf geannuleerd met alles terug; de gast
   ziet dat bij zijn reizen. Wat voorbij is, blijft daar staan. */
'use strict';
const heelnaam = require('../../lib/heelnaam');
const { nogOpen, laatVervallen } = require('./annuleren');
const { WEG } = heelnaam;

module.exports = ({ db }) => {
  const rijen = (tak) => (Array.isArray(db.data[tak]) ? db.data[tak] : []);

  function alsGast(b, huis) {
    if (nogOpen(b)) laatVervallen(b, huis);
    Object.assign(b, { gast: WEG, bericht: '', kostenplaats: null, deurcode: null });
    delete b.idem;
  }
  function bijHem(b) {
    if (b.status === 'aangevraagd') b.status = 'afgewezen';
    else if (b.status === 'bevestigd') { b.status = 'geannuleerd'; b.terugPct = 100; }
  }

  return function thuisVergeet(codenaam) {
    if (!codenaam) return;
    const naam = heelnaam(codenaam), huizen = db.data.thuisHuizen || {};
    const vanHem = (id) => !!huizen[id] && huizen[id].host === codenaam;
    const zonder = (o, veld) => { if (naam.noemt(o[veld])) o[veld] = naam.zonder(o[veld], WEG); };

    for (const b of rijen('thuisBoekingen')) {
      if (!b) continue;
      const berichten = Array.isArray(b.berichten) ? b.berichten : [];
      const gast = b.gast === codenaam, host = b.host === codenaam || vanHem(b.huisId);
      if (!gast && !host && !berichten.some((m) => m && m.van === codenaam)) continue;
      if (gast) alsGast(b, huizen[b.huisId]); else if (host) bijHem(b);
      if (b.host === codenaam) b.host = WEG;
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

    if (db.data.thuisWens) delete db.data.thuisWens[codenaam];
    for (const [id, h] of Object.entries(huizen)) {
      if (h && h.host === codenaam) delete huizen[id];
      else if (h && Array.isArray(h.coHosts) && h.coHosts.includes(codenaam)) h.coHosts = h.coHosts.filter((c) => c !== codenaam);
    }
  };
};
