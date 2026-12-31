/* DE VORM VAN EEN SALON-POST NAMENS EEN ZAAK, op een plek. Drie deuren maken er een: de
   manager zelf (./publiceren.js), de marketingbalie (via dezelfde functie) en de klok van
   de PR-kamer (../prplus-klok.js). De klok had een eigen kopie, en die liep achter: een
   geplande aanbieding kwam zonder `offer` op De Salon en was daar dus geen aanbieding
   voor de schermen die dat veld lezen (kern/salon/publiek.js). */
'use strict';
const klok = require('../../../lib/klok');

/* TE LANG IS EEN WEIGERING. Wie post, ziet anders niet dat het einde van zijn bericht
   ontbreekt. Geeft null, of de fout met een statuscode. */
const LENGTE = Object.freeze({ bericht: 600, titel: 80, aanbieding: 400, vraag: 140, optie: 60 });
const WAT = { bericht: 'Een Salon-post', titel: 'Een titel', aanbieding: 'De tekst van een aanbieding', vraag: 'Een vraag', optie: 'Een antwoord' };
function teLang(tekst, soort = 'bericht') {
  const lang = String(tekst == null ? '' : tekst).trim().length;
  return lang > LENGTE[soort] ? { error: WAT[soort] + ' is hooguit ' + LENGTE[soort] + ' tekens; dit zijn er ' + lang + '. Kort hem in.', status: 400 } : null;
}

/* Het moment als id, en een later als dat al bezet is: twee zaken kunnen in dezelfde
   milliseconde plaatsen, en op dit id hangen de reacties en de claims. */
function vrijId(posts) {
  let id = klok.nu();
  while (posts.some((p) => p && p.id === id)) id++;
  return id;
}

/* Elk veld heeft een waarde: `undefined` is in de gezamenlijke transactie van de klok
   geen geldige inhoud (db/collectie-contract.js). */
const basis = (zaak, posts, { tekst, taal }) => ({
  id: vrijId(posts), author: zaak.name, tier: 'partner', partner: true, partnerCode: zaak.code,
  place: zaak.city || null, visual: null, photo: null, text: tekst, lang: taal || 'nl',
  at: klok.datum().toISOString(), momentType: 'moment', publiek: 'iedereen', baseLikes: 0, likedBy: {}, comments: []
});

/* Een gewone post. `fotoVan` is de naam van de zaak van wie het beeld geleend is. */
function bericht(zaak, posts, { tekst, taal, foto, fotoVan, producten }) {
  const post = basis(zaak, posts, { tekst, taal });
  if (foto) post.photo = foto;
  if (foto && fotoVan) post.photoVan = fotoVan;
  if (producten && producten.length) post.producten = producten;   // alleen soort en id
  return post;
}

/* Een aanbieding. `deal` blijft staan voor oudere schermen en claimcodes; `offer` is de
   gedeelde sociale vorm die De Salon en LivingOS lezen. */
const aanbieding = (zaak, posts, { tekst, taal, titel, geldigTot, capaciteit, actie }) => ({
  ...basis(zaak, posts, { tekst, taal }), momentType: 'offer',
  deal: { titel, geldigTot: geldigTot || null, claims: [] },
  offer: { titel, geldigTot: geldigTot || null, capaciteit: capaciteit || null, actie: actie || 'Bekijk aanbod' }
});

const peiling = (zaak, posts, { taal, vraag, opties }) => ({
  ...basis(zaak, posts, { tekst: vraag, taal }), momentType: 'question',
  poll: { vraag, opties: opties.map((tekst) => ({ tekst, stemmen: [] })) }
});

module.exports = { bericht, aanbieding, peiling, teLang, LENGTE };
