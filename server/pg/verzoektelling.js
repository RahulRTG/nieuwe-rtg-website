/* PostgreSQL-opslag, deel "verzoektelling": TWEE GELIJKE WIJZIGINGEN ZIJN SOMS TWEE WIJZIGINGEN.

   Verkopen twee servers tegelijk elk een stuk, dan schrijven ze allebei hetzelfde nieuwe getal, en gelijk aan
   elkaar zien ze eruit als een. ./verzoekmerge.js vraagt hier, als beide kanten op hetzelfde uitkwamen, of dat een
   botsing is. Hier staat dus welk getal telt, en hoe je in een lijst ziet welk getal er veranderde. */
'use strict';

const { itemSleutel } = require('../db/merge');
const { exactNodig } = require('../db/voorcheck');

const json = (v) => JSON.stringify(v);
const veld = (naam) => (rij) => rij && typeof rij === 'object' && typeof rij[naam] === 'string' && rij[naam] ? rij[naam] : null;
const NUMMERS = [itemSleutel, veld('ref'), veld('code')];
const uniek = (lijst, nummer) => {
  const gezien = new Set(lijst.map(nummer));
  return gezien.size === lijst.length && !gezien.has(null);
};
/* Zonder eigen nummer heet een rij naar zijn inhoud; de tweede die precies gelijk is, is "de tweede". */
function naarInhoud(lijst) {
  const keer = new Map();
  return lijst.map((rij) => { const j = json(rij), n = keer.get(j) || 0; keer.set(j, n + 1); return j + '#' + n; });
}

/* Welke rij van nu bij welke rij van toen hoort. Op eigen nummer, en anders op inhoud: wat gelijk bleef valt weg, de rest
   hoort op volgorde bij elkaar. Op plaats vergelijken zag na het weghalen van een rij overal andere getallen staan. */
function paren(a, b) {
  const nummer = NUMMERS.find((n) => uniek(a, n) && uniek(b, n));
  if (nummer) { const oud = new Map(a.map((rij) => [nummer(rij), rij])); return b.map((rij) => [oud.get(nummer(rij)), rij]); }
  const na = naarInhoud(a), nb = naarInhoud(b), inA = new Set(na), inB = new Set(nb), rest = a.filter((_, i) => !inB.has(na[i]));
  return b.filter((_, i) => !inA.has(nb[i])).map((rij, i) => [rest[i], rij]);
}
/* Veranderde er tussen `a` en `b` een getal waar `telt` ja op zegt? Een nieuw record brengt een beginstand mee en is
   geen wijziging, behalve waar dat er met zoveel woorden bij staat (`ookNieuw`, voor alles of per pad). */
const anders = (telt, ookNieuw) => function loop(a, b, pad) {
  const nieuw = typeof ookNieuw === 'function' ? ookNieuw : () => !!ookNieuw;
  if (typeof b === 'number') return (typeof a === 'number' || nieuw(pad)) && a !== b && telt(pad);
  if (!b || typeof b !== 'object') return false;
  if (!a || typeof a !== 'object') return !!ookNieuw && Object.keys(b).some((k) => loop(undefined, b[k], pad + '.' + k));
  if (Array.isArray(a) && Array.isArray(b)) return paren(a, b).some(([x, y]) => loop(x, y, pad));
  return Object.keys(b).some((k) => loop(a[k], b[k], pad + '.' + k));
};
const getalAnders = anders(() => true);

/* EEN STAND IS EEN BESLUIT OVER DE HELE RIJ. Tekent de een terwijl de ander de tekst aanpast, dan is er getekend voor
   iets wat de tekenaar niet zag. Sluit de een af terwijl de ander er iets bij zet, dan hoort dat er niet meer bij.
   Wijzigen twee verzoeken dezelfde rij, en een van de twee haar stand, dan botst het dus, ook in verschillende velden;
   de tweede kans (../db/herkans.js) kijkt opnieuw, met de stand van nu. Alleen een stand in woorden: met punten is het
   een uitslag. Wie iemand vergeet zet geen standen, en gaat hier niet langs (./verzoekmerge-wissing.js); en had het
   verzoek hier zelf al een stap vastgelegd (`eigenStap`), dan kan de nieuwe stand de zijne zijn. */
const stand = (was, ons, hun) => ['status', 'stand'].some((k) => [ons, hun].some((kant) => typeof kant[k] === 'string' && kant[k] !== was[k]));
const regel = (telde) => ({ lijst: () => null, telde, stand });

/* EEN TIJDSLOT TELT KEUKENMINUTEN OP (`sloten[dag][tijd]`, ../kern/horeca/bezorglaag.js), en het eerste verzoek van een
   moment begint op niets. Ook die eerste telt: twee gasten die tegelijk hetzelfde lege moment namen, schreven allebei
   hetzelfde getal, en het moment stond daarna voor een van de twee vol. */
const VANAF_NIETS = /(?:^|\.)sloten\.[^.]+\.[^.]+$/;
const vanafNiets = (pad) => VANAF_NIETS.test(pad);

/* Voor een verzoek dat zelf twee keer aan dezelfde collectie schreef (../db/verzoekwijziging.js). */
const TELT = regel(anders(() => true, vanafNiets));

/* EEN SALDO IS EEN OPTELLING. Boeken twee verzoeken tegelijk hetzelfde bedrag, dan komen ze op hetzelfde getal uit, en
   dat is twee keer en niet een keer. Ook op een rekening die er nog niet was: die stond op nul. De sterren van een zaak
   (`reviewStats`: som en aantal) tellen net zo op. */
const saldoAnders = (a, b) => (typeof b === 'number' ? b !== (a || 0)
  : !!b && typeof b === 'object' && Object.keys(b).some((k) => saldoAnders((a || {})[k], b[k])));
const SALDO = regel(saldoAnders);
const SALDI = new Set(['paySaldi', 'bankSaldi', 'directOntvangsten', 'reviewStats']);

/* IN EEN GELDCOLLECTIE TELT ELK GETAL, ook een dat er nog niet stond. Was de hele collectie er nog niet, dan zetten
   beide servers dezelfde beginstand klaar, en dat is geen botsing. Dezelfde regel als ./verzoekmerge.js zonder meer
   toepast, maar dan per rij: twee mensen die dezelfde rij weghalen veranderen geen bedrag. */
const geldAnders = anders(() => true, true);
const GELD = regel((a, b, pad) => !(a === undefined && !/[.[]/.test(pad)) && geldAnders(a, b, pad));

/* WAT OPRAAKT OF WAARDE HEEFT, OOK, in welke collectie het ook staat: twee klanten die tegelijk elk een stuk kopen,
   halen er samen twee van de plank. Op naam, want bij een ander getal (een teller van kijkers, een stand die twee
   mensen op hetzelfde zetten) is hetzelfde antwoord geen verlies, en een "laad opnieuw" wel. Bij een nieuw record is
   het een beginstand en geen wijziging. */
const OP_NAAM = /(?:^|\.)(?:voorraad|saldo|tegoed(?:Centen)?|restCenten|punten|pot|besteed|uitgekeerd|opgehaald(?:Centen)?|bezet|beschikbaar)$/;
const OPRAAK = regel(anders((pad) => OP_NAAM.test(pad) || vanafNiets(pad), vanafNiets));
function telling({ sleutel, dubbel, eigenStap }) {
  const r = SALDI.has(sleutel) ? SALDO : exactNodig(sleutel) ? GELD : dubbel ? TELT : OPRAAK;
  return eigenStap ? { lijst: r.lijst, telde: r.telde } : r;
}

/* EEN RIJ WAAR EEN STAP OVER BESLISTE, IS VAN EEN VERZOEK (../db/metverzoek.js). Die stap las de rij, vond hem nog vrij en
   nam hem in gebruik, zonder slot. Kwam een ander er intussen aan, dan klopt dat besluit niet meer, ook niet als ze er
   allebei hetzelfde van maakten: een code die twee balies tegelijk scannen, is een keer gebruikt. Geeft de naam van
   zo'n rij, of null. Ruimen ze allebei dezelfde oude rij op, of zetten ze dezelfde lege bak klaar, dan is er niets aan
   de hand. `plekken`: welke plek een rij inneemt. Zetten ze er allebei een rij bij op dezelfde plek, dan zagen ze elkaar
   niet, en geldt hetzelfde. */
const rijen = (v) => (Array.isArray(v) ? new Map(v.map((rij, i) => [itemSleutel(rij) || i, rij])) : new Map(Object.entries(v && typeof v === 'object' ? v : {})));
const leegOfWeg = (v) => v === undefined || json(v) === '{}' || json(v) === '[]';
function dubbelBeslist(basis, ons, hun, plekken = []) {
  const b = rijen(basis), o = rijen(ons), h = rijen(hun);
  for (const k of new Set([...b.keys(), ...o.keys()])) {
    const was = json(b.get(k)), wij = json(o.get(k)), zij = json(h.get(k));
    if (wij !== was && zij !== was && !(wij === zij && leegOfWeg(o.get(k)))) return String(k);
  }
  for (const plek of plekken) {
    const bezet = (kant) => new Set([...kant].filter(([k, rij]) => json(rij) !== json(b.get(k))).map(([, rij]) => plek(rij)).filter(Boolean));
    const wij = bezet(o);
    if ([...bezet(h)].some((p) => wij.has(p))) return 'plek';
  }
  return null;
}

module.exports = { NUMMERS, uniek, naarInhoud, getalAnders, telling, dubbelBeslist };
