/* WAT EEN STUK IN EEN ANDERE UITGANG WORDT (./hergebruik.js, MARKETING.md par. 4 stap 6).

   De Repurposer haalt onderwerp en kern uit het goedgekeurde concept en zet die in de
   opzet van de nieuwe uitgang (./agents.js). Hier staat hoe, en wat er dan af gaat.

   WAT NIET PAST WORDT INGEKORT, EN DAT STAAT ERBIJ. De maat is die van de uitgang en
   niet een eigen getal: een stuk dat in een mail past, gaat er helemaal in. Is het te
   lang, dan stopt de tekst na een heel woord met een beletselteken.

   BUITEN RTG IS EEN KORT ADRES GEEN ADRES. Een aanmeldlink begint binnen RTG bij /apps/
   (public/shared/huislink.js); wie dat op een ander platform leest, kan er nergens heen.
   Een tekst voor Extern krijgt het hele adres, met het vaste adres waarmee deze
   installatie ook de links in haar e-mails bouwt (../../lib/linkbasis.js). In productie
   is dat verplicht. Kent zij het niet, of is het een adres op het eigen netwerk, dan
   gaat de regel met de link eruit. Er wordt geen domein verzonnen, en er komt niets uit
   een verzoek.

   Elke vorm heeft een `reden` als er iets af ging: het antwoord zegt dat in `letOp`. Een
   weggelaten link staat ook in `formaat`, want dat staat op de kaart. */
'use strict';
const huislink = require('../../../public/shared/huislink');
const { vasteBasis } = require('../../lib/linkbasis');
const { adresSoort } = require('../../config/adressoort');
const { LENGTE: PAST, REGEL } = require('./uitgangregels');
const { GRENZEN } = require('./vorm');

const AGENT_VAN = Object.freeze({ salon: 'post', website: 'pagina', rtmail: 'mail', extern: 'post' });
const EXTERN_FORMATEN = Object.freeze([
  Object.freeze({ id: 'kort', naam: 'kort bericht', max: 280 }),
  Object.freeze({ id: 'bijschrift', naam: 'lang bijschrift', max: 2200 })
]);
const INGEKORT = 'ingekort, want het stuk is langer dan daar past';
const LINK_WEG = 'de link naar RTG is weggelaten, want het openbare adres van RTG is hier niet bekend';

/* Witregels hooguit een tegelijk, en niets eromheen. */
const samen = (regels) => regels.join('\n').replace(/\n{3,}/g, '\n\n').trim();

/* Haalt onderwerp en kern uit een concept in een van de drie opzetten van
   ./agents.js (post, mail, pagina). Een groet- of slotregel van een mail
   valt weg; wat overblijft is de boodschap zelf, helemaal. `kop` zegt of het
   onderwerp een eigen regel was. */
const GROETEN = ['hoi,', 'beste gast,', 'tot snel,', 'met vriendelijke groet,'];
function ontleedConcept(concept) {
  const regels = String(concept || '').split('\n');
  let onderwerp = '';
  const rest = [];
  for (const r of regels) {
    const t = r.trim();
    if (!onderwerp && t) {
      onderwerp = t.replace(/^onderwerp:\s*/i, '').replace(/^#\s*/, '');
      continue;
    }
    if (GROETEN.includes(t.toLowerCase())) continue;
    if (t === '--') break;
    rest.push(r);
  }
  const kern = samen(rest);
  /* Een stuk van één regel ("Nieuw wintermenu: zeven gangen") is zelf de kern;
     het onderwerp is dan wat vóór de eerste dubbele punt of punt staat. Een eerste
     regel die geen uitgang als onderwerp of kop aanneemt, is ook tekst: een post van
     een alinea heeft geen kop. */
  if (onderwerp && (!kern || onderwerp.length > REGEL)) {
    const begin = onderwerp.split(/[:.!?]/).find((x) => x.trim()) || onderwerp;
    return { onderwerp: inkortenTot(begin, 60), kern: samen([onderwerp, ...rest]), kop: false };
  }
  return { onderwerp, kern, kop: !!onderwerp };
}

/* Inkorten op een woordgrens (een spatie of een nieuwe regel), met een beletselteken
   als er iets af ging. Tegen een adres aan maakt dat teken er gewone tekst van
   (huislink.js) of een adres dat niet bestaat; daar komt een spatie tussen. */
function inkortenTot(tekst, max) {
  const t = String(tekst || '').trim();
  if (t.length <= max) return t;
  const stuk = t.slice(0, max - 1);
  const grens = stuk.search(/\s\S*$/), heel = grens > max / 2;
  const kort = (heel ? stuk.slice(0, grens) : stuk).replace(/[\s,.;:]+$/, '');
  return kort + (heel && /[/.@]\S*$/.test(kort) ? ' …' : '…');
}

/* Het adres waarop iemand buiten RTG dit huis vindt, of ''. */
function openbaarAdres(env) {
  try {
    const u = new URL(vasteBasis(env));
    return adresSoort(u.hostname) === 'openbaar' ? u.origin : '';
  } catch (e) { return ''; }
}
/* De tekst zoals iemand buiten RTG hem leest. */
function voorBuiten(tekst, env) {
  if (!huislink.alle(tekst).length) return { tekst, linkWeg: false };
  const adres = openbaarAdres(env);
  return adres ? { tekst: huislink.voluit(tekst, adres), linkWeg: false }
    : { tekst: samen(tekst.split('\n').filter((r) => !huislink.alle(r).length)), linkWeg: true };
}

/* De voorstellen voor een uitgang; leeg als er zonder de link niets te zeggen blijft. */
module.exports = ({ agents, env }) => function vormenVoor(uitgang, aanspreekvorm, { onderwerp, kern, kop }) {
  const agent = AGENT_VAN[uitgang];
  /* Een post zonder eigen kop krijgt er geen: dan stond zijn eerste zin er twee keer. */
  const opzet = (k) => (agent === 'post' && !kop ? k : agents.opzet(agent, aanspreekvorm, { onderwerp, kern: k, oproep: '' }));
  if (uitgang !== 'extern') {
    const ruimte = (PAST[uitgang] || GRENZEN.concept) - opzet('').length;
    return [{ uitgang, formaat: null, tekst: opzet(inkortenTot(kern, ruimte)), reden: kern.length > ruimte ? INGEKORT : '' }];
  }
  const { tekst, linkWeg } = voorBuiten(opzet(kern), env || process.env);
  return !tekst ? [] : EXTERN_FORMATEN.map((f) => ({
    uitgang, formaat: f.naam + ', tot ' + f.max + ' tekens' + (linkWeg ? ', zonder de link naar RTG' : ''),
    tekst: inkortenTot(tekst, f.max),
    reden: [tekst.length > f.max && INGEKORT, linkWeg && LINK_WEG].filter(Boolean).join('; ')
  }));
};
Object.assign(module.exports, { ontleedConcept, inkortenTot, EXTERN_FORMATEN });
