/* Stabiele tekst voor de bestaande tenant-checksums en fiscale zegels.
   Beide serialiseerden identiek: recursief gesorteerde objectsleutels,
   arrayvolgorde behouden en expliciet undefined als null. Geen hashing,
   autorisatie of gegevensselectie hier: die blijven bij de afzender.

   Dit is het bestaande RTG-formaat, geen algemene JSON/JCS-standaard.
   Niet toepassen op bewijstokens (een vaste veldenrij) of Revenue Catalog v1
   (andere undefined-semantiek): hun bestaande handtekeningen moeten geldig blijven. */
'use strict';

function canoniek(v) {
  if (Array.isArray(v)) return '[' + v.map(canoniek).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canoniek(v[k])).join(',') + '}';
  }
  return JSON.stringify(v === undefined ? null : v);
}

module.exports = canoniek;
