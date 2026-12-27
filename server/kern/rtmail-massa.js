/* MASSAPOST: een bericht per ontvanger, en de verzender ziet die ontvangers
   niet terug (MARKETING.md par. 3.2 en 3.3, besluiten van de eigenaar).

   Een draaiboekmail (soort 'zaakpost', opzet/kanalentoegang.js) en de PR
   Plus-nieuwsbrief (soort 'nieuwsbrief', routes/supplier/prplus.js) worden per
   aangemeld lid als los RTMAIL-bericht bewaard, met de zaak als afzender. De
   regel "ontvanger EN afzender mogen bij een bericht" maakte daar een
   ontvangerslijst van: de zaak las in haar verzonden map, in de mappen, in de
   gesprekken, via zoeken, via IMAP en in de export per bericht WIE het kreeg en
   OF het gelezen was. Het besluit sluit dat uit: de zaak ziet een aantal, nooit
   namen, en opens worden niet gemeten.

   DE REGEL, op een plek: een massabericht hoort alleen bij het postvak van de
   ONTVANGER. Voor de verzender bestaat het losse bericht niet: niet in een map,
   niet in een zoekresultaat, niet op id. Wat hij wel krijgt is een regel per
   MAILING in zijn verzonden post: het onderwerp, de tekst, het moment en een
   aantal (./kleinaantal.js). Geen adres, geen leesstand.

   HET AANTAL KAN DICHT ZIJN. Raakt de regel van een draaiboek te weinig klanten, dan
   wijst elk aantal er een aan (./marketing/draaiboekregels.js `aantalDicht`). Of dat zo
   was, weet alleen het moment van versturen; daarom draagt elk bericht van zo'n
   mailing het merk `aantalDicht`, en is een bericht ermee genoeg om de hele regel
   dicht te houden. De ontvanger krijgt het merk niet te zien (./rtmail.js `pub`).

   EEN UITZONDERING, en die geeft niets weg: schrijft een ontvanger zelf terug,
   dan staat het bericht waarop hij antwoordt in dat gesprek. Wie terugschrijft
   heeft zich bekendgemaakt, en een antwoord zonder vraag is niet te lezen.

   Een mailing draagt haar eigen nummer en omvang op elke brief (`zending`,
   ./rtmail-bezorg.js). Zo blijven twee mailings met dezelfde tekst twee regels --
   samen geteld verraadden zij een aantal onder de vijf -- en verschuift het aantal
   niet als een ontvanger zijn post laat wissen. Een mailing van voor 22 december
   2026 heeft dat nummer niet. Die herkennen we bij het LEZEN: dezelfde afzender,
   soort, tekst en onderwerp, direct na elkaar. Loopt dat mis, dan vallen er meer
   regels uit en nog steeds geen enkele ontvanger: de fout valt naar de veilige
   kant. */
'use strict';
const crypto = require('node:crypto');
const adresLaag = require('./rtmail-adres');
const klein = require('./kleinaantal');

const SOORTEN = ['zaakpost', 'nieuwsbrief'];
const RUST_MS = 60 * 1000;

const is = (m) => !!m && SOORTEN.includes(m.soort);

/* Hoort dit bericht bij het postvak van dit adres? De ontvanger altijd; de
   afzender alleen voor post die geen massapost is. */
function inPostvak(m, adres) {
  if (!m) return false;
  if (adresLaag.zelfdeBus(m.naar, adres)) return true;
  return adresLaag.zelfdeBus(m.van, adres) && !is(m);
}

/* Eigen massapost waarop de ontvanger in DIT gesprek zelf terugschreef. */
function beantwoordDoorOntvanger(m, adres, gesprek) {
  return is(m) && adresLaag.zelfdeBus(m.van, adres) &&
    (gesprek || []).some((x) => adresLaag.zelfdeBus(x.van, m.naar) && adresLaag.zelfdeBus(x.naar, adres));
}

const sleutel = (m) => (m.zending ? 'zending\u0000' + m.zending.id : [m.soort, m.onderwerp, m.tekst].map(String).join('\u0000'));
const omvang = (m, geteld) => (m.zending ? m.zending.aantal : geteld);
const tijd = (m) => { const t = Date.parse(m.at); return Number.isFinite(t) ? t : null; };

/* De regel die de verzender van een mailing ziet. `pub` levert de gewone velden;
   alles wat naar een ontvanger of zijn handelen wijst gaat eruit. Het nummer is
   niet dat van een bericht: er valt niets mee te openen. */
function regel(m, pub) {
  const id = 'massa-' + crypto.createHash('sha256').update('rtmail-massa\u0000' + String(m.id)).digest('hex').slice(0, 16);
  const rij = Object.assign({}, pub(m), { id, draad: id, naar: null, massa: klein.mailing(omvang(m, 1), m.aantalDicht) });
  for (const k of ['gelezen', 'antwoordOp', 'viaAlias']) if (k in rij) rij[k] = null;
  if ('workflow' in rij) rij.workflow = [];
  return rij;
}

/* De verzonden post van EEN adres, nieuwste eerst (de volgorde van de opslag),
   met elke mailing als een regel. Zonder nummer rijgt de tijd aan elkaar -- elk
   bericht tegen het vorige -- zodat een lange verzendlus een mailing blijft.
   Dezelfde mailing telt door als de lijst al vol is: anders zou het aantal
   afhangen van waar de lijst toevallig ophoudt. */
function verzonden(berichten, adres, pub, max = Infinity) {
  const uit = [];
  let open = null;
  for (const m of berichten) {
    if (!adresLaag.zelfdeBus(m.van, adres)) continue;
    const massa = is(m), t = tijd(m);
    if (massa && open && open.k === sleutel(m) && (m.zending || t == null || open.t == null || Math.abs(open.t - t) <= RUST_MS)) {
      if (t != null) open.t = t;
      if (m.aantalDicht) open.dicht = true;
      open.rij.massa = klein.mailing(omvang(m, ++open.n), open.dicht);
      continue;
    }
    if (uit.length >= max) break;
    const rij = massa ? regel(m, pub) : pub(m);
    open = massa ? { k: sleutel(m), t, n: 1, rij, dicht: !!m.aantalDicht } : null;
    uit.push(rij);
  }
  return uit;
}

/* Alleen de mailings, voor een lijst waarin de losse berichten al staan. */
const mailings = (berichten, adres, pub) => verzonden(berichten, adres, pub).filter((r) => r.massa);

module.exports = { SOORTEN, RUST_MS, is, inPostvak, beantwoordDoorOntvanger, verzonden, mailings };
