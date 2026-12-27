/* ============================================================================
   DE SLEUTELS VAN HET ANKER -- twee publieke hier, twee private ergens anders.

   Een auditanker draagt twee handtekeningen, van Ed25519 en van ML-DSA-87, en
   beide moeten kloppen (lib/hybride-handtekening.js). Een anker moet jaren later
   nog iets bewijzen, dus langer dan Ed25519 alleen vertrouwd mag worden. Er is in
   deze repository nooit een ankersleutel vastgelegd; daarom is er geen oude vorm
   die nog meetelt en geen overgang. Ontbreekt een van de twee publieke sleutels,
   dan is het boek niet na te kijken.

     PUBLIEK   deploy/audit-anker.pub en deploy/audit-anker.mldsa87.pub, of de
               paden in RTG_AUDIT_ANKER_PUBLIC_KEY_FILE(_PQ);
     PRIVAAT   RTG_AUDIT_ANKER_SIGN_KEY en RTG_AUDIT_ANKER_SIGN_KEY_PQ, alleen
               waar wordt verankerd. Tekenen vraagt Node 24.7 of nieuwer.

   Een verifieerder leest de private sleutels niet. Zo kijkt een Node die niet kan
   tekenen het boek nog wel na.
   ========================================================================== */
'use strict';
const path = require('path');
const hybride = require('../../lib/hybride-handtekening');
const trust = require('../../config/release-trust');

const DOMEIN = 'RTG:AUDIT-ANKER:v2';
const BESTANDEN = Object.freeze(['deploy/audit-anker.pub', 'deploy/audit-anker.mldsa87.pub']);
const WORTEL = path.join(__dirname, '..', '..', '..');

/* { publiek, reden }. `publiek` is het hele stel of null, en dan zegt `reden` welk
   bestand het is. De ankers van de releaserollen worden op dezelfde manier gelezen. */
function laadPubliek(env = process.env, root = WORTEL) {
  const pad = (eigen, vast) => eigen ? path.resolve(eigen) : path.join(root, vast);
  const eerste = pad(env.RTG_AUDIT_ANKER_PUBLIC_KEY_FILE, BESTANDEN[0]);
  const tweede = pad(env.RTG_AUDIT_ANKER_PUBLIC_KEY_FILE_PQ, BESTANDEN[1]);
  try {
    const anker = trust.leesAnker('', { publicFile: eerste, hybride: { domain: DOMEIN, publicFile: tweede } }, 'AUDIT');
    if (!anker.hybride) throw new Error('Publiek ML-DSA-87-vertrouwensanker ontbreekt: ' + path.basename(tweede) + '.');
    return { publiek: anker.set, reden: '' };
  } catch (e) { return { publiek: null, reden: e.message }; }
}

/* Voor wie verankert: ook `prive`, of null als er geen private sleutel is. Een van
   de twee is een fout, net als een private sleutel die niet bij zijn publieke hoort. */
function laadSleutels(env = process.env, root = WORTEL) {
  const { publiek, reden } = laadPubliek(env, root);
  const geheimen = [{ naam: 'RTG_AUDIT_ANKER_SIGN_KEY', waarde: env.RTG_AUDIT_ANKER_SIGN_KEY },
    { naam: 'RTG_AUDIT_ANKER_SIGN_KEY_PQ', waarde: env.RTG_AUDIT_ANKER_SIGN_KEY_PQ }];
  if (!geheimen.some(g => g.waarde)) return { publiek, reden, prive: null };
  if (!publiek) throw Object.assign(new Error('Een publieke ankersleutel ontbreekt of is ongeldig (' + reden + '): een handtekening zonder bekende sleutel bewijst niets.'), { code: 'HYBRIDE_SLEUTEL' });
  return { publiek, reden, prive: hybride.privaten(publiek, geheimen) };
}

module.exports = { DOMEIN, BESTANDEN, laadPubliek, laadSleutels };
