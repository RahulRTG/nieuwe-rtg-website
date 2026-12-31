/* De tijdsverwachting van een bezorging: gemeten keukenhistorie en ritafstand,
   met een onbekende uitkomst wanneer de bron onvoldoende bewijs geeft. */
'use strict';
const { haversine, etaMinutes } = require('../lib/geo');
/* Minstens zoveel afgeronde bestellingen voordat we een keukentijd durven te
   noemen. Onder dit aantal is de mediaan een toevalstreffer. */
const MINIMAAL = 3;
const TERUG = 40;   // hoeveel recente bestellingen we meewegen

/* De gemeten keukentijd van deze zaak, in minuten. Null als er te weinig
   historie is -- en dat is een uitkomst en geen storing. */
function keukenMinuten(orders, code) {
  const duren = [];
  for (const o of orders) {
    if (o.supplierCode !== code) continue;
    /* WANNEER IS DE KEUKEN KLAAR? Dat verschilt per soort bon, en dat is geen
       slordigheid maar het model: een bon van de MENUKAART loopt langs de
       keukenlijn (secties, stations) en komt "op de pas" te liggen -- o.pasAt.
       Een BEZORGING komt uit het bezorgassortiment, staat niet op de menukaart
       en gaat dus nooit langs die lijn; daar is het inpakmoment het signaal dat
       de keuken klaar is. Alleen op pasAt meten zou betekenen dat een zaak die
       uitsluitend bezorgt nooit een verwachting krijgt. */
    const klaar = o.pasAt || (o.inpak && o.inpak.at);
    if (!klaar) continue;
    const start = o.paidAt || o.at;
    if (!start) continue;
    const min = (new Date(klaar) - new Date(start)) / 60000;
    if (min > 0 && min < 240) duren.push(min);       // meer dan vier uur is geen keukentijd maar een vergeten bon
    if (duren.length >= TERUG) break;
  }
  if (duren.length < MINIMAAL) return null;
  duren.sort((a, b) => a - b);
  const m = duren.length % 2
    ? duren[(duren.length - 1) / 2]
    : (duren[duren.length / 2 - 1] + duren[duren.length / 2]) / 2;
  return Math.max(1, Math.round(m));
}

/* Hoe lang nog, en waar dat getal vandaan komt. De bron staat erbij zodat het
   scherm eerlijk kan zijn over wat het weet:
     'rit'      -- de bezorger rijdt en we meten zijn afstand (het scherpst)
     'gemeten'  -- keukentijd uit de historie van deze zaak plus de rijtijd
     null       -- we weten het niet, en dan zeggen we dat */
function hoelangNog({ order, orders, zaakLoc, positie }) {
  const o = order;
  if (!o || ['bezorgd', 'opgehaald', 'niet thuis', 'retour'].includes(o.status)) return { etaMin: null, bron: null };

  if (o.status === 'onderweg') {
    if (positie && o.geo && Number.isFinite(o.geo.lat)) {
      return { etaMin: etaMinutes(haversine(positie, o.geo), 'driving'), bron: 'rit' };
    }
    return { etaMin: o.etaMin || null, bron: o.etaMin ? 'rit' : null };
  }

  const keuken = keukenMinuten(orders, o.supplierCode);
  if (keuken == null) return { etaMin: null, bron: null };

  // wat er van de keukentijd nog over is, plus de rit naar het adres
  const bezig = (Date.now() - new Date(o.paidAt || o.at)) / 60000;
  const resterend = Math.max(0, keuken - (Number.isFinite(bezig) ? bezig : 0));
  const rit = (zaakLoc && o.geo && Number.isFinite(o.geo.lat) && Number.isFinite(zaakLoc.lat))
    ? etaMinutes(haversine(zaakLoc, o.geo), 'driving') : 0;
  return { etaMin: Math.max(1, Math.round(resterend + rit)), bron: 'gemeten' };
}
module.exports = { keukenMinuten, hoelangNog };
