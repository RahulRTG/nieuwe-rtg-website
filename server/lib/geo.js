/* Geo-rekenhulp: zuivere functies zonder toegang tot de database of de app.
   Losgetrokken uit de kern zodat ze op zichzelf te lezen en te testen zijn. */

function toRad(d) { return d * Math.PI / 180; }

// Afstand in meters tussen twee {lat,lng}-punten (haversine). null bij ongeldige invoer.
function haversine(a, b) {
  if (!a || !b || !Number.isFinite(a.lat) || !Number.isFinite(b.lat)) return null;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(s)));
}

/* Reistijd in minuten voor een afstand, per vervoerswijze. 'sailing' staat er
   apart bij en niet omdat 30 zo ver van 26 ligt: zonder eigen tak kreeg een
   watertaxi STIL de rijsnelheid, en dan is een verkeerd doorgegeven wijze niet
   van een goede te onderscheiden. Onbekende wijzen vallen bewust terug op
   rijden -- dat is de veruit meest voorkomende. */
function etaMinutes(meters, mode) {
  if (meters == null) return null;
  const kmh = mode === 'walking' ? 4.8 : mode === 'flying' ? 700 : mode === 'sailing' ? 30 : 26;
  return Math.max(1, Math.round((meters / 1000) / kmh * 60));
}

/* Is dit dezelfde luchthaven of hetzelfde station? Twee verkopers schrijven een
   plek anders ("Parijs CDG", "Charles de Gaulle"). Een luchthaven is groot: liggen
   hun punten binnen anderhalve kilometer, dan is het een plek, hoe zij hem ook
   noemen. Twee verschillende stations of havens liggen soms vlak bij elkaar (Gare du
   Nord en Gare de l'Est: 530 meter); gaat het er aan beide kanten om een, dan is
   de maat 200 meter. */
const DICHTBIJ_M = 1500, STATION_M = 200;
function zelfdePlek(a, b, station = !!(a && b && a.station && b.station)) {
  const m = haversine(a, b);
  return m != null && m <= (station ? STATION_M : DICHTBIJ_M);
}

module.exports = { toRad, haversine, etaMinutes, zelfdePlek };
