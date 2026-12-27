/* ============================================================================
   HET MARKETINGTEAM VAN EEN ZAAK -- de vorm en de huisregels (MARKETING.md).

   Dit bestand bezit geen opslag. Het zegt wat een merkdossier en een voorstel
   op de balie MOGEN zijn, en het bevat de enige toets die over een concepttekst
   oordeelt. Dossier (./dossier.js) en balie (./balie.js) lezen hier allebei uit,
   zodat de grens op een plek staat (LAT.md regel 4).

   DE NAMEN ZIJN MET OPZET EIGEN. `SOORTEN` is in dit huis al het woord met de
   meeste betekenissen, en `kanaal` is van de verkoopweg (kern/commerce). Een
   voorstel gaat daarom langs een UITGANG, en zijn soort is een BALIE_SOORT.

   DE HUISREGELS STAAN VAST (MARKETING.md par. 2). Een zaak kan ze niet uitzetten
   en niet aanpassen; ze staan in elk dossier en de balie keurt er geen voorstel
   langs dat ertegenin gaat. De toets is bewust EENVOUDIG en UITLEGBAAR: een
   vaste lijst woordgroepen, met per treffer welke regel hij raakt. Hij vangt
   niet elke formulering -- dat kan een woordlijst niet, en een model zou het
   oordeel onnaspeurbaar maken. Wat hij vangt, zegt hij met naam; wat hij mist,
   ziet de ondernemer zelf, want niets gaat zonder zijn akkoord de deur uit. */
'use strict';

/* Waarlangs een goedgekeurd voorstel naar buiten gaat. `extern` is het besluit
   van de eigenaar over TikTok, Instagram en dergelijke (MARKETING.md par. 3.1):
   een concept dat de ondernemer zelf plaatst; er is geen koppeling. */
const MERK_UITGANGEN = Object.freeze(['salon', 'website', 'rtmail', 'extern']);
/* Uitgangen zonder kanaal: na goedkeuren staat het concept klaar en verstuurt
   de ondernemer het zelf (extern, en een Werk OS-kans of -project). */
const ZELF_UITGANGEN = Object.freeze(['extern', 'kansen', 'projecten']);
/* Wat hierlangs gaat, komt uit een Werk OS-werkruimte (./balie-bron.js). */
const WERKOS_UITGANGEN = Object.freeze(['tickets', 'kansen', 'projecten']);

/* `vindbaar` is een beschrijving en trefwoorden voor de RTG-browser (./vindbaar.js);
   het gaat langs de uitgang `website`. */
const BALIE_SOORTEN = Object.freeze(['post', 'mail', 'pagina', 'antwoord', 'aanbieding', 'vindbaar', 'herinnering', 'afboeking', 'factuur', 'opvolging', 'kickoff', 'update', 'opener', 'reactie']);

/* De Finance-afdeling (MARKETING.md par. 6.5) legt haar voorstellen op dezelfde
   balie: een betalingsherinnering of een afboeking. Die gaan langs de uitgang
   `facturen` en komen alleen uit de motor (./finance.js), nooit uit een verzoek. */
const FINANCE_UITGANG = 'facturen';
const FINANCE_SOORTEN = Object.freeze(['herinnering', 'afboeking', 'factuur']);

/* De Support-afdeling (MARKETING.md par. 6.4) legt antwoorden op de balie; die
   gaan langs het kanaal waar de vraag binnenkwam -- een gastchat, het postvak
   van de zaak of een Werk OS-ticket -- en ook alleen uit de motor (./support.js). */
const SUPPORT_UITGANGEN = Object.freeze(['gastchat', 'postvak', 'tickets', 'teampost']);

/* De Pipeline-afdeling (par. 6.2) volgt een uitgebrachte offerte op; dat gaat
   langs `offertes`, ook alleen uit de motor (./pipeline.js). */
const PIPELINE_UITGANG = 'offertes';
/* De afdelingen die een klant van de zaak schrijven over zijn eigen offerte of
   klus (Pipeline, MARKETING.md par. 6.2; Delivery, par. 6.6). Elk heeft een eigen
   uitgang en eigen soorten, en alleen de agent zelf kan zo'n voorstel maken. */
const KLANTAFDELINGEN = Object.freeze([
  { veld: 'offerte', uitgang: PIPELINE_UITGANG, soorten: ['opvolging'], fout: 'Een offerte opvolgen doet alleen de Pipeline-afdeling.' },
  { veld: 'klus', uitgang: 'klussen', soorten: ['kickoff', 'update'], fout: 'Een kickoff of update over een klus maakt alleen de Delivery-afdeling.' },
  { veld: 'aanvraag', uitgang: 'aanvragen', soorten: ['opener'], fout: 'Een reactie op een Mall-aanvraag schrijft alleen de Outreach-afdeling.' },
  /* Werk OS (bedrijf/zaakwerk.js): een kans of een project van een zaak zonder
     vakgenre. Daar is geen kanaal naar de klant; na goedkeuren staat het concept
     klaar en verstuurt de ondernemer het zelf, net als `extern`. */
  { veld: 'kans', uitgang: 'kansen', soorten: ['opvolging'], fout: 'Een Werk OS-kans opvolgen doet alleen de Pipeline-afdeling.' },
  { veld: 'project', uitgang: 'projecten', soorten: ['update'], fout: 'Een update over een Werk OS-project maakt alleen de Delivery-afdeling.' },
  /* Een antwoord op een Salon-reactie onder een post van de zaak (./studio.js). */
  { veld: 'reactie', uitgang: 'salonreacties', soorten: ['reactie'], fout: 'Een antwoord op een Salon-reactie schrijft alleen de Comment & DM-agent.' }
]);

/* Een herinnering vraagt om betaling en dreigt niet. Boete, incassokosten en
   rente zijn een besluit van de ondernemer met eigen wettelijke regels, geen
   zin die een agent in een concept zet (MARKETING.md par. 6.7). */
const HERINNERINGSREGEL = Object.freeze({
  id: 'geen-kosten',
  regel: 'Een herinnering zet geen boete, incassokosten of rente op en dreigt niet met incasso.',
  raakt: Object.freeze(['boete', 'incassokosten', 'wettelijke rente', 'rente', 'deurwaarder', 'incassobureau', 'gerechtelijke stappen', 'rechtsmaatregelen'])
});

/* Liet een klant zijn gegevens verwijderen, dan staat dit waar zijn naam stond
   (./balie-vergeten.js, en kern/vergeten/anoniem.js op een factuur). Zo'n zin gaat
   niet de deur uit: "Beste (verwijderd)" is geen bericht en geen koper. Een
   afboeking gaat nergens heen; daar staat de naam alleen ter uitleg. */
const WEG = '(verwijderd)';
const LEGE_PLEK = Object.freeze({
  id: 'lege-plek', regel: 'Hier stond een naam die er niet meer is. Pas de zin aan.', raakt: Object.freeze([WEG])
});

const AANSPREEKVORMEN = Object.freeze(['je', 'u']);

/* Elke regel: een vaste zin voor het scherm en de woordgroepen die hem raken.
   De woordgroepen zijn kleine letters en worden als los woord(groep) gezocht. */
const HUISREGELS = Object.freeze([
  Object.freeze({
    id: 'geen-urgentie',
    regel: 'Geen kunstmatige urgentie of schaarste.',
    raakt: Object.freeze(['laatste kans', 'alleen vandaag', 'nog maar', 'op=op', 'op is op', 'wees er snel bij', 'nu of nooit', 'bijna uitverkocht'])
  }),
  Object.freeze({
    id: 'geen-boekingsbelofte',
    regel: 'Nooit beweren dat een boeking verwerkt of bevestigd is.',
    raakt: Object.freeze(['boeking is bevestigd', 'boeking bevestigd', 'je bent geboekt', 'u bent geboekt', 'gegarandeerd geboekt', 'reservering is bevestigd'])
  }),
  Object.freeze({
    id: 'geen-pastoegang',
    regel: 'Nooit toegang tot een RTG-pas beloven.',
    raakt: Object.freeze(['gratis rtg pass', 'gratis lifestyle pass', 'gratis business pass', 'toegang tot de lifestyle pass', 'toegang tot de business pass', 'gegarandeerde toegang'])
  }),
  Object.freeze({
    id: 'geen-partnerclaim',
    regel: 'Geen echte hotel- of luchtvaartmerken als bevestigde partner.',
    raakt: Object.freeze(['officiele partner van', 'officiële partner van', 'bevestigde partner van', 'erkend partner van', 'in samenwerking met de luchtvaartmaatschappij', 'in samenwerking met de hotelketen'])
  })
]);

const GRENZEN = Object.freeze({
  concept: 4000, publiek: 1000, regel: 200, regels: 20, woord: 40, woorden: 30,
  voorbeeld: 300, voorbeelden: 10, versies: 100, open: 200
});

const klein = (t) => String(t == null ? '' : t).toLowerCase().normalize('NFC');
const bevat = (tekst, groep) => {
  const i = tekst.indexOf(groep);
  if (i < 0) return false;
  const voor = i === 0 ? ' ' : tekst[i - 1];
  const na = tekst[i + groep.length] || ' ';
  return !/[\p{L}\p{N}]/u.test(voor) && !/[\p{L}\p{N}]/u.test(na);
};

/* Wat een concept raakt: eerst de vaste huisregels, dan wat de zaak zelf nooit
   wil zeggen (haar `nietWoorden` en haar eigen regels). Elke treffer zegt wat
   hij vond en waarom, zodat de ondernemer het kan aanpassen. */
function toets(concept, dossier, soort) {
  const t = klein(concept);
  const treffers = [];
  for (const h of [...HUISREGELS, ...(soort === 'afboeking' ? [] : [LEGE_PLEK]), ...(soort === 'herinnering' ? [HERINNERINGSREGEL] : [])]) {
    const gevonden = h.raakt.filter((g) => bevat(t, g));
    if (gevonden.length) treffers.push({ bron: 'huisregel', id: h.id, regel: h.regel, gevonden });
  }
  if (dossier) {
    const nw = (dossier.voice && dossier.voice.nietWoorden) || [];
    const gevonden = nw.map(klein).filter((w) => w && bevat(t, w));
    if (gevonden.length) treffers.push({ bron: 'zaak', id: 'niet-woorden', regel: 'Woorden die deze zaak niet gebruikt.', gevonden });
  }
  return treffers;
}

module.exports = { MERK_UITGANGEN, ZELF_UITGANGEN, WERKOS_UITGANGEN, BALIE_SOORTEN, FINANCE_UITGANG, FINANCE_SOORTEN, SUPPORT_UITGANGEN, PIPELINE_UITGANG, KLANTAFDELINGEN, HERINNERINGSREGEL, WEG, AANSPREEKVORMEN, HUISREGELS, GRENZEN, toets };
