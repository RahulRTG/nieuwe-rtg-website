/* ============================================================================
   DE SUPPORT-AFDELING VAN EEN ZAAK (MARKETING.md par. 6.4).

   Drie agents, op dezelfde balie als marketing en finance: Ticket
   Answering, Urgent Flagging en Help Docs (onderaan).

   TICKET ANSWERING. Per gesprek waarin de ander het laatste woord heeft, een
   antwoordconcept op de balie. Zonder model: een OPZET met een groet in de
   aanspreekvorm van het merkdossier, een bedankje en een eerlijke zin dat de
   zaak erop terugkomt -- geen belofte van een tijdstip, een prijs of een
   boeking. Wat de gast schreef staat er los naast (`gastlijn.vraag`), zodat
   de manager het antwoord kan afmaken en de huisregels alleen het antwoord
   toetsen en niet de woorden van de gast. Pas goedkeuren stuurt het, namens de zaak, in die chat; het is
   dan een menselijk antwoord, door de manager gegeven. Heeft iemand intussen
   zelf geantwoord, dan stuurt de uitgang niets (routes/supplier/marketing-uitgangen.js).

   URGENT FLAGGING. Een vaste, uitlegbare lijst van stammen (allergie, klacht,
   annuleren, ...) zet `spoed` op het voorstel, met de woorden zoals de gast ze
   schreef: ook "notenallergie", "allergieën" en "klachten". Het is een vlag voor de
   manager en geen oordeel: een lijst mist formuleringen en andere talen, en dat
   staat erbij.

   DRIE KANALEN, een regel. Sinds 20 december 2026 niet alleen de gastchat
   maar ook het postvak van de zaak (een draad waarin de afzender het laatste
   woord heeft) en de open tickets van haar Werk OS-werkruimte waarop nog geen
   mens reageerde. Elk voorstel gaat terug langs het kanaal waar de vraag
   binnenkwam (`uitgang`); een ticket met prioriteit kritiek of hoog krijgt
   ook een spoedvlag, met die prioriteit als reden. En een RTMAIL-teampostvak
   dat de manager aan de zaak koppelde, zolang de eigenaar van dat team hier
   beheerder is (./teampost.js): kanaal `teampost`.

   SCHRIJFT EEN GAST DOOR terwijl zijn antwoord al op de balie wacht, in de chat of in
   dezelfde maildraad, dan krijgt dat voorstel zijn nieuwe vraag en haar spoed
   (./balie-vraag.js); er komt geen tweede bij.

   Alles komt door `bronnen` (de smalle ingang opzet/kanalentoegang.js):
   alleen wat van deze zaak is, met de codenaam of het adres van de afzender. */
'use strict';
const { nu: klokNu } = require('../../lib/klok');

const telling = require('./telling');
const { andereVraag } = require('./balie-vraag');
const { GRENZEN } = require('./vorm');

const KOP = '# Veelgestelde vragen\n';

/* Elke regel is een heel woord. Alleen bij allergie en klacht mag er iets voor staan
   (een notenallergie, een geluidsklacht); bij ziek niet, want muziek is niet ziek. */
const SPOED = new RegExp('(?<!\\p{L})(?:' + [
  '\\p{L}*allerg\\p{L}*', '\\p{L}*klacht(?:en)?', 'ontevreden', 'annuler(?:en|ing|ingen)', '(?:ge)?annuleer[dt]?e?',
  'geld terug', 'terugbeta(?:al|ald|alde|len|ling|lingen)', 'spoed(?:geval|gevallen)?', 'dringende?', 'noodgeval(?:len)?',
  '(?:ge|ver)wond(?:e|en|ing|ingen)?', 'zieke?', 'kwijt(?:geraakt)?', 'gestolen', 'diefstal'
].join('|') + ')(?!\\p{L})', 'gu');
const spoedIn = (tekst) => [...new Set(String(tekst || '').normalize('NFC').toLowerCase().match(SPOED) || [])].slice(0, 5).map((w) => w.slice(0, 40));

/* Wat er van een gesprek op het voorstel komt: van wie, de vraag, welk bericht het laatste was, en haar spoed. */
function vraagVan(l) {
  const vraag = l.vraag;
  return { gast: l.codenaam, afdeling: l.afdeling, vraag, laatste: l.laatste, spoed: spoedIn(vraag).concat(['kritiek', 'hoog'].includes(l.prioriteit) ? ['prioriteit ' + l.prioriteit] : []) };
}

function antwoordOpzet(vorm) {
  const u = vorm !== 'je';
  return (u ? 'Dank voor uw bericht.' : 'Dank voor je bericht.') +
    ' We kijken ernaar en komen er zo snel mogelijk bij ' + (u ? 'u' : 'je') + ' op terug.';
}

const KANALEN = Object.freeze(['gastchat', 'postvak', 'tickets', 'teampost']);

module.exports = ({ dossier, balie, bronnen }) => {
  function antwoordVoorstellen(code) {
    const b = bronnen || {}, alles = (balie.lijst(code).voorstellen || []).filter((v) => v.gastlijn);
    const lijnen = [];
    /* De vraag zelf leest de ingang pas als zij nodig is, dus geen kopie van `l`. */
    for (const kanaal of KANALEN) for (const l of ((b[kanaal] ? b[kanaal](code) : null) || [])) lijnen.push({ l, kanaal });
    const nuVan = (x) => x.nu || (x.nu = vraagVan(x.l));
    /* Een oude kaart over een mail heet nog naar haar bericht (`eerder`, opzet/kanalentoegang-post.js). Liggen er van
       toen twee over een draad, dan telt de nieuwste. */
    const namen = (l) => [l.key, ...(l.eerder || [])];
    const opNaam = new Map(lijnen.flatMap((x) => namen(x.l).map((k) => [k, x]))), lijnVan = (v) => opNaam.get(v.gastlijn.key);
    const wacht = new Map(alles.filter((v) => v.status === 'wacht' && lijnVan(v)).reverse().map((v) => [lijnVan(v).l.key, v]));
    /* Een antwoord dat is afgewezen gaat achteraan, tenzij de gast daarna iets anders vroeg. */
    const zelfdeVraag = (v) => {
      const x = lijnVan(v);
      return x && (x.kanaal === 'tickets' || !andereVraag(v, nuVan(x))) ? x.l.key : null;
    };
    const d = dossier.huidig(code);
    const vorm = d && d.voice ? d.voice.aanspreekvorm : 'u';
    let spoed = 0;
    const t = telling(), perKanaal = { gastchat: 0, postvak: 0, tickets: 0, teampost: 0 };
    for (const x of telling.nieuwEerst(lijnen, alles, zelfdeVraag, (y) => y.l.key)) {
      const { l, kanaal } = x, al = wacht.get(l.key);
      if (al && !zelfdeVraag(al) && balie.nieuweVraag(code, al.id, nuVan(x))) { t.bij(nuVan(x).spoed.length > 0); continue; }
      if (t.leg(al ? 'er al een antwoord op de balie wacht' : namen(l).some((k) => balie.isGewist(code, kanaal, k)) ? telling.EERDER : null,
        () => balie.voorstel(code, { soort: 'antwoord', uitgang: kanaal, agent: 'ticket-answering', concept: antwoordOpzet(vorm) }, 'ticket-answering',
          { gastlijn: l.key, werkruimte: l.werkruimte, ...nuVan(x) }))) { perKanaal[kanaal]++; if (nuVan(x).spoed.length) spoed++; }
    }
    return { ok: true, ...t.uit(), spoed, perKanaal,
      voorbehoud: 'Spoed wordt herkend aan een vaste Nederlandse woordenlijst; een bericht dat dringend is zonder die woorden of in een andere taal, ziet de lijst niet.' };
  }
  /* HELP DOCS. Uit wat de zaak de laatste negentig dagen echt beantwoordde
     (goedgekeurd en verstuurd), een pagina "Veelgestelde vragen" als voorstel
     voor de website -- een gewoon marketingvoorstel, dus op het merkdossier en
     alleen als de website daar aanstaat. Hooguit acht vragen, de nieuwste eerst,
     een vraag maar een keer; de volgorde en de negentig dagen gaan over de
     goedkeuring, want toen antwoordde de zaak. Een ticket uit een werkruimte die
     niet meer meeleest heeft hier geen vraag meer (./balie-bron.js).
     De vragen zijn woorden van gasten: de manager haalt er namen en persoonlijke
     details uit voor hij goedkeurt (`letOp`). De pagina onthoudt uit welke
     voorstellen ze komen: gaat er een weg of dicht, dan gaat de pagina mee. */
  function helpDocs(code, nuMs) {
    const nu = Number.isFinite(nuMs) ? nuMs : klokNu();
    const lijst = balie.lijst(code).voorstellen || [];
    /* Een pagina die verborgen is, kan niemand meer goedkeuren en houdt dus niets tegen. */
    if (lijst.some((v) => v.bron && v.bron.agent === 'help-docs' && v.status === 'wacht' && !v.bronDicht)) return { ok: true, gemaakt: 0, reden: 'er wacht al een pagina met veelgestelde vragen' };
    const gezien = new Set(), paren = [], uitVoorstellen = [];
    let ruimte = GRENZEN.concept - KOP.length, pastNiet = 0;
    const beantwoord = lijst.filter((v) => v.soort === 'antwoord' && v.status === 'goedgekeurd' && v.uitgevoerd && v.gastlijn &&
      nu - Date.parse(v.besluit.op) <= 90 * 86400000).sort((x, y) => Date.parse(y.besluit.op) - Date.parse(x.besluit.op));
    for (const v of beantwoord) {
      const vraag = String(v.gastlijn.vraag || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!vraag || gezien.has(vraag.toLowerCase()) || paren.length >= 8) continue;
      gezien.add(vraag.toLowerCase());
      const paar = 'Vraag: ' + vraag + '\nAntwoord: ' + String(v.concept).replace(/\s+/g, ' ').trim();
      if (paar.length + 2 > ruimte) { pastNiet++; continue; }
      ruimte -= paar.length + 2;
      paren.push(paar);
      uitVoorstellen.push(v.id);
    }
    if (paren.length < 2) return { ok: true, gemaakt: 0, reden: 'er zijn nog geen twee beantwoorde vragen uit de laatste negentig dagen' };
    const r = balie.voorstel(code, { soort: 'pagina', uitgang: 'website', agent: 'help-docs',
      concept: KOP + paren.join('\n\n') }, 'help-docs', { werkwijze: 'opzet', uitVoorstellen });
    return r.ok ? { ok: true, gemaakt: 1, vragen: paren.length, voorstel: r.voorstel,
      letOp: 'Dit zijn woorden van gasten. Haal er namen en persoonlijke details uit voordat u goedkeurt.' +
        (pastNiet ? ' ' + pastNiet + (pastNiet === 1 ? ' vraag paste' : ' vragen pasten') + ' er niet meer bij.' : '') } : r;
  }
  return { antwoordVoorstellen, helpDocs, antwoordOpzet, spoedIn, KANALEN };
};
/* Ook zonder fabriek: de gastchat (routes/member/terplaatse.js) escaleert hiermee een spoedbericht,
   en de uitgang (routes/supplier/marketing-uitgangen.js) legt de vraag van nu naast het voorstel. */
Object.assign(module.exports, { spoedIn, vraagVan });
