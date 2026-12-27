/* Productiekeuring van het AUDITBOEK (server/kern/auditboek, AUDITBOEK.md).

   Het boek leeft in PostgreSQL; zijn bewijskracht komt van een anker BUITEN die
   database. Draait productie op PostgreSQL, dan is een boek zonder extern anker
   een boek dat zijn eigen beheerder niet kan tegenspreken -- dat is geen stand
   waarin de app mag starten. De regels:
     1  minstens twee write-once ankerbestemmingen (mappen of https-sinks), zodat
        een uitgevallen of vervalste sink niet het hele bewijs is;
     2  de twee PUBLIEKE ankersleutels (Ed25519 en ML-DSA-87) staan in de
        repository, zodat iedereen het boek kan nakijken zonder te kunnen tekenen.
        Ze worden hier echt gelezen: een PEM-kop met iets anders erin is geen
        sleutel, en dat hoort bij de start te blijken en niet bij het eerste anker;
     3  de PRIVE-sleutels horen NIET in het app-proces (alleen de ankerdienst
        tekent): staat er toch een in de omgeving van de app, dan blokkeert dat. */
'use strict';
const { laadPubliek } = require('../kern/auditboek/sleutels');

function keurAuditboek(env, fouten, root) {
  if (!env.DATABASE_URL && !env.RTG_AUDIT_DATABASE_URL) return;
  const lijst = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
  const aantal = lijst(env.RTG_AUDIT_ANKER_DIRS).length + lijst(env.RTG_AUDIT_ANKER_URLS).length;
  if (aantal < 2) fouten.push('Auditboek: minstens twee externe ankerbestemmingen vereist (RTG_AUDIT_ANKER_DIRS en/of RTG_AUDIT_ANKER_URLS); er zijn er ' + aantal + '. Een boek zonder extern anker bewijst niets tegen zijn eigen beheerder.');
  const { publiek, reden } = laadPubliek(env, root);
  if (!publiek) fouten.push('Auditboek: een publieke ankersleutel ontbreekt of is ongeldig. ' + reden + ' Zie deploy/TRUST.md.');
  if (env.RTG_AUDIT_ANKER_SIGN_KEY || env.RTG_AUDIT_ANKER_SIGN_KEY_PQ) fouten.push('Auditboek: RTG_AUDIT_ANKER_SIGN_KEY of RTG_AUDIT_ANKER_SIGN_KEY_PQ staat in de omgeving van de app. Alleen de ankerdienst mag tekenen; een app die kan tekenen kan zijn eigen boek herschrijven en opnieuw verankeren.');
}
module.exports = { keurAuditboek };
