/* ============================================================================
   DE SUPPORT-AFDELING VAN EEN ZAAK (MARKETING.md par. 6.4).

   Drie agents, op dezelfde balie als marketing en finance: Ticket
   Answering, Urgent Flagging en Help Docs (onderaan).

   TICKET ANSWERING. Per gastchat waarin de gast het laatste woord heeft, een
   antwoordconcept op de balie. Zonder model: een OPZET met een groet in de
   aanspreekvorm van het merkdossier, een bedankje en een eerlijke zin dat de
   zaak erop terugkomt -- geen belofte van een tijdstip, een prijs of een
   boeking. Wat de gast schreef staat er los naast (`gastlijn.vraag`), zodat
   de manager het antwoord kan afmaken en de huisregels alleen het antwoord
   toetsen en niet de woorden van de gast. Pas goedkeuren stuurt het, namens de zaak, in die chat; het is
   dan een menselijk antwoord, door de manager gegeven. Heeft iemand intussen
   zelf geantwoord of is het gelezen gesprek veranderd, dan stuurt de uitgang
   niets. De interne bronbinding bevat gesprekidentiteit en een afdruk van de
   volledige gelezen inhoud. Lezing van de balie toetst actuele deelname; zonder
   toegang blijven vraag, codenaam, sleutel en mogelijk citerend concept verborgen.

   URGENT FLAGGING. Een vaste, uitlegbare woordenlijst (allergie, klacht,
   annuleren, ...) zet `spoed` op het voorstel, met de woorden die het raakten.
   Het is een vlag voor de manager en geen oordeel: een woordenlijst mist
   formuleringen, en dat staat erbij.

   UITBREIDING UIT MAIN, NOG GEBLOKKEERD ZONDER BRONCONTROLE. Naast de gastchat
   maar ook het postvak van de zaak (een draad waarin de afzender het laatste
   woord heeft) en de open tickets van haar Werk OS-werkruimte waarop nog geen
   mens reageerde. Elk voorstel gaat terug langs het kanaal waar de vraag
   binnenkwam (`uitgang`); een ticket met prioriteit kritiek of hoog krijgt
   ook een spoedvlag, met die prioriteit als reden. En een RTMAIL-teampostvak
   dat de manager aan de zaak koppelde (./teampost.js): kanaal `teampost`.

   Alles komt door `bronnen` (de smalle ingang opzet/kanalentoegang.js):
   alleen wat van deze zaak is, met de codenaam of het adres van de afzender. */
'use strict';

const PER_KEER = 20;
const SPOEDWOORDEN = Object.freeze(['allergie', 'allergisch', 'klacht', 'ontevreden', 'annuleren', 'annulering',
  'geld terug', 'terugbetaling', 'spoed', 'dringend', 'noodgeval', 'gewond', 'ziek', 'kwijt', 'gestolen']);

const spoedIn = (tekst) => SPOEDWOORDEN.filter((w) => new RegExp('(^|[^\\p{L}])' + w + '([^\\p{L}]|$)', 'u').test(String(tekst || '').toLowerCase()));

function antwoordOpzet(vorm) {
  const u = vorm !== 'je';
  return (u ? 'Dank voor uw bericht.' : 'Dank voor je bericht.') +
    ' We kijken ernaar en komen er zo snel mogelijk bij ' + (u ? 'u' : 'je') + ' op terug.';
}

const KANALEN = Object.freeze(['gastchat', 'postvak', 'tickets', 'teampost']);

module.exports = ({ dossier, balie, bronnen, bron, toegang }) => {
  function antwoordVoorstellen(code) {
    const b = { ...(bronnen || {}), ...(bron ? { gastchat: bron } : {}) };
    const geblokkeerdeKanalen = KANALEN.filter(k => k !== 'gastchat' && typeof b[k] === 'function');
    // Een gekoppeld team of een bronfunctie is nog geen actueel leesrecht.
    // Ongebonden kanalen worden ook niet gelezen om een telling te maken.
    const lijnen = ((b.gastchat ? b.gastchat(code) : null) || []).map(l => ({ ...l, kanaal: 'gastchat' }));
    const wacht = new Set((balie.lijst(code).voorstellen || [])
      .filter((v) => v.gastlijn && v.status === 'wacht').map((v) => v.gastlijn.key));
    const d = dossier.huidig(code);
    const vorm = d && d.voice ? d.voice.aanspreekvorm : 'u';
    let gemaakt = 0, overgeslagen = 0, spoed = 0, bronOntbreekt = 0;
    const perKanaal = { gastchat: 0, postvak: 0, tickets: 0, teampost: 0 };
    for (const l of lijnen) {
      // De nieuwe kanalen leveren nog geen volledige actuele broncontrole.
      // Hun inhoud wordt niet opgeslagen of als uitvoerbaar voorstel getoond.
      if (l.kanaal !== 'gastchat' || !l.bron) { overgeslagen++; bronOntbreekt++; continue; }
      if (wacht.has(l.key) || gemaakt >= PER_KEER) { overgeslagen++; continue; }
      const woorden = spoedIn(l.vraag);
      const r = balie.voorstel(code, { soort: 'antwoord', uitgang: 'gastchat', agent: 'ticket-answering',
        concept: antwoordOpzet(vorm) }, 'ticket-answering',
        { gastlijn: l.key, gast: l.codenaam, afdeling: l.afdeling, vraag: l.vraag, spoed: woorden, supportBron: l.bron });
      if (r.ok) { gemaakt++; perKanaal[l.kanaal]++; if (woorden.length) spoed++; } else overgeslagen++;
    }
    return { ok: true, gemaakt, overgeslagen, spoed, perKanaal, bronOntbreekt, geblokkeerdeKanalen,
      bronReden: geblokkeerdeKanalen.length || bronOntbreekt ? 'Voor postvak, tickets en teampost ontbreekt volledige actuele broncontrole; deze gesprekken zijn overgeslagen.' : null,
      voorbehoud: 'Spoed wordt herkend aan een vaste woordenlijst; een bericht dat dringend is zonder die woorden, ziet de lijst niet.' };
  }
  function projecteer(code, v) {
    let mag = false;
    try { mag = v.uitgang === 'gastchat' && !!(toegang && toegang(code, v.gastlijn && v.gastlijn.bron)); } catch (e) {}
    if (!mag) return { id: v.id, soort: 'antwoord', uitgang: v.uitgang, status: v.status, op: v.op,
      uitgevoerd: !!v.uitgevoerd, geblokkeerd: true, concept: '',
      uitgangReden: 'Dit gesprek is niet meer beschikbaar voor dit voorstel.' };
    const { bron: binding, ...lijn } = v.gastlijn;
    return { ...v, gastlijn: lijn };
  }
  /* HELP DOCS. Uit wat de zaak de laatste negentig dagen echt beantwoordde
     (goedgekeurd en verstuurd), een pagina "Veelgestelde vragen" als voorstel
     voor de website -- een gewoon marketingvoorstel, dus op het merkdossier en
     alleen als de website daar aanstaat. Hooguit acht vragen, de nieuwste eerst,
     een vraag maar een keer. De vragen zijn woorden van gasten: de manager haalt
     er namen en persoonlijke details uit voor hij goedkeurt (`letOp`). */
  function helpDocs(code, nuMs) {
    const nu = Number.isFinite(nuMs) ? nuMs : Date.now();
    const lijst = balie.lijst(code).voorstellen || [];
    if (lijst.some((v) => v.bron && v.bron.agent === 'help-docs' && v.status === 'wacht')) return { ok: true, gemaakt: 0, reden: 'er wacht al een pagina met veelgestelde vragen' };
    const gezien = new Set(), paren = [];
    for (const v of lijst.slice().reverse()) {
      if (v.soort !== 'antwoord' || v.status !== 'goedgekeurd' || !v.uitgevoerd || v.afhandeling !== 'bezorgd' || v.geblokkeerd || !v.gastlijn || nu - Date.parse(v.op) > 90 * 86400000) continue;
      const vraag = String(v.gastlijn.vraag || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!vraag || gezien.has(vraag.toLowerCase()) || paren.length >= 8) continue;
      gezien.add(vraag.toLowerCase());
      paren.push('Vraag: ' + vraag + '\nAntwoord: ' + String(v.concept).replace(/\s+/g, ' ').trim());
    }
    if (paren.length < 2) return { ok: true, gemaakt: 0, reden: 'er zijn nog geen twee beantwoorde vragen uit de laatste negentig dagen' };
    const r = balie.voorstel(code, { soort: 'pagina', uitgang: 'website', agent: 'help-docs',
      concept: '# Veelgestelde vragen\n' + paren.join('\n\n') }, 'help-docs');
    return r.ok ? { ok: true, gemaakt: 1, vragen: paren.length, voorstel: r.voorstel,
      letOp: 'Dit zijn woorden van gasten. Haal er namen en persoonlijke details uit voordat u goedkeurt.' } : r;
  }
  return { antwoordVoorstellen, helpDocs, antwoordOpzet, spoedIn, SPOEDWOORDEN, KANALEN, projecteer };
};
/* Ook zonder fabriek: de gastchat (routes/member/terplaatse.js) escaleert hiermee een spoedbericht. */
module.exports.spoedIn = spoedIn;
