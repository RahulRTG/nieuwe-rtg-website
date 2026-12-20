/* Het vaste ritme onder de Ghost Driver (./ghost.js): het weerbeeld, het
   dagritme, de weging van de eigen ritten en het uur van een rit. Hier staat
   alleen rekenwerk; wat uit de data van het huis komt lezen ./ghost.js (de
   knooppunten en de ritten) en ./ghost-uitloop.js (de tickets). */
'use strict';
const tijdzone = require('./tijdzone');

/* ---- het weerbeeld (demo): deterministisch per dag en uur ---- */
function weerVoor(datum, uur) {
  let h = 0; const s = datum + ':' + uur;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const regenkans = h % 100;                       // 0-99
  const wind = 2 + (h >> 7) % 6;                   // 2-7 Bft
  return { regenkans, wind, bron: 'weerbeeld (demo)' };
}

// het vaste dagritme van wegverkeer: ochtend- en avondspits, strandtijden
function dagritme(uur) {
  if (uur >= 8 && uur <= 10) return 30;
  if (uur >= 16 && uur <= 19) return 38;           // strand- en avondverkeer
  if (uur >= 11 && uur <= 15) return 18;
  if (uur >= 20 && uur <= 23) return 22;
  return 6;
}

// de eigen rittenhistorie weegt drie punten per rit op dat uur, tot vijftien
const ritDruk = (uren, uur) => Math.min(15, ((uren && uren[uur]) || 0) * 3);

/* HET UUR VAN EEN VAST MOMENT STAAT VAST. Een rit van vorige week reed om
   hetzelfde uur, hoe vaak je het ook vraagt. `tijdzone.uurIn` rekent dat via
   ICU uit, gemeten 11 microseconden per rit zodra het moment niet meer in de
   kleine kaart van tijdzone-format staat, en die kaart van 256 momenten is in
   een storm steeds ververst. Onthouden op de milliseconde zelf: een ander
   tijdstip is een andere sleutel, dus er valt niets te verversen en geen
   wijziging in de data kan een oud antwoord laten staan.

   Rommel onthouden we NIET. Daar valt tijdzone terug op nu, en nu verandert:
   zo'n rit telt elk uur ergens anders, precies zoals voorheen.

   De kaart is begrensd: 44 bytes per moment gemeten, dus hooguit 0,7 MB. Is
   zij vol, dan blijft staan wat er staat en betaalt alleen het meerdere weer
   de ICU-prijs. Ritten zijn geschiedenis die aangroeit en niet rouleert; een
   kaart die bij vol de oudste weggooit, zou bij elke gang over alle ritten
   juist ALLES kwijt zijn (dat was de klif van 256 hierboven). Per motor een
   eigen kaart, zodat twee toetsen elkaars uren niet zien. */
const UUR_MAX = 16384;
function maakUurVan() {
  const kaart = new Map();
  return function uurVan(t) {
    const ms = new Date(t).getTime();
    if (!Number.isFinite(ms)) return tijdzone.uurIn(t);
    let uur = kaart.get(ms);
    if (uur === undefined) {
      uur = tijdzone.uurIn(ms);
      if (kaart.size < UUR_MAX) kaart.set(ms, uur);
    }
    return uur;
  };
}

module.exports = { weerVoor, dagritme, ritDruk, maakUurVan, UUR_MAX };
