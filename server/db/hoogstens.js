/* HOOGSTENS ZOVEEL (telt alleen op PostgreSQL; op de andere opslagen gaan kijken en bijzetten in een tel).

   "Tel wat er bezet is, en zet er een bij." Twee gasten tegelijk tellen allebei voordat de ander er staat, en de opslag
   voegt hun twee rijen daarna netjes samen: twee gezelschappen aan dezelfde tafel. Wie telt, zegt er daarom bij wat er
   hoogstens mag staan:

     hoogstens('reserveringen', r => (zelfde zaak en tijd ? r.personen : 0), stoelen);

   De opslag telt dat na op wat er WERKELIJK komt te staan, onder het slot van de vastlegging (../pg/verzoektransactie.js).
   Is het samen te veel, dan botst dit verzoek, en kijkt het in zijn tweede kans (./herkans.js) opnieuw. Dan is het vol,
   en zegt het domein dat in zijn eigen woorden. Past het samen, dan merkt niemand er iets van.

   `telt(rij, sleutel)` is dezelfde vraag als waarmee het domein zelf telt: een getal, of waar voor een. Bij een kaart
   krijgt hij de sleutel erbij, zodat een lijst BINNEN een rij ook te tellen is. `max` 1 is "hier staat er al een".

   WIE AL BETAALD HEEFT, HOUDT ZIJN PLEK. Legde het verzoek halverwege al iets vast, dan geldt dit niet meer
   (./verzoekwijziging.js): geld weg en toch "vol" is erger dan een plek te veel. Wie geld vraagt, legt dus eerst de plek
   vast en dan pas het geld (`nuVast`, ./blijvend.js). Daar telt de opslag ook na. */
'use strict';

const context = require('./verzoekcontext');

function hoogstens(sleutel, telt, max) {
  const ctx = context.huidige();
  if (!ctx || !ctx.open) return;
  const al = ctx.hoogstens || (ctx.hoogstens = new Map());
  al.set(sleutel, [...(al.get(sleutel) || []), { telt, max }]);
}

function som(waarde, telt) {
  let n = 0;
  for (const k of Object.keys(waarde || {})) n += Number(telt(waarde[k], k)) || 0;
  return n;
}

/* `samen`: wat er komt te staan. `ons`: wat dit verzoek ervan maakte; ging het domein zelf al over de grens, dan was dat
   een besluit, en geen botsing. */
hoogstens.teVeel = (grenzen, samen, ons) => grenzen.some(({ telt, max }) => som(samen, telt) > max && som(ons, telt) <= max);

/* EEN VOLGNUMMER KOMT EEN KEER VOOR. "Tel de rijen, en geef de volgende het volgende nummer": twee verzoeken tegelijk
   tellen hetzelfde, en de opslag voegt hun rijen daarna netjes samen: twee facturen met een nummer. `rijen(deel, sleutel)`
   geeft van elk deel van de collectie de rijen waartussen het nummer uniek hoort te zijn (of niets). Wie als tweede
   vastlegt botst, begint opnieuw, en krijgt het volgende nummer. */
hoogstens.eenKeer = (sleutel, rijen, veld, nummer) =>
  hoogstens(sleutel, (deel, k) => (rijen(deel, k) || []).filter(r => r && r[veld] === nummer).length, 1);

module.exports = hoogstens;
