/* ============================================================================
   DE SUPPORT-AFDELING VAN EEN ZAAK (MARKETING.md par. 6.4).

   Twee agents, op dezelfde balie als marketing en finance.

   TICKET ANSWERING. Per gesprek waarin de ander het laatste woord heeft, een
   antwoordconcept op de balie. Zonder model: een OPZET met een groet in de
   aanspreekvorm van het merkdossier, een bedankje en een eerlijke zin dat de
   zaak erop terugkomt -- geen belofte van een tijdstip, een prijs of een
   boeking. Wat de gast schreef staat er los naast (`gastlijn.vraag`), zodat
   de manager het antwoord kan afmaken en de huisregels alleen het antwoord
   toetsen en niet de woorden van de gast. Pas goedkeuren stuurt het, namens de zaak, in die chat; het is
   dan een menselijk antwoord, door de manager gegeven. Heeft iemand intussen
   zelf geantwoord, dan stuurt de uitgang niets (routes/supplier/marketing-uitgangen.js).

   URGENT FLAGGING. Een vaste, uitlegbare woordenlijst (allergie, klacht,
   annuleren, ...) zet `spoed` op het voorstel, met de woorden die het raakten.
   Het is een vlag voor de manager en geen oordeel: een woordenlijst mist
   formuleringen, en dat staat erbij.

   DRIE KANALEN, een regel. Sinds 20 december 2026 niet alleen de gastchat
   maar ook het postvak van de zaak (een draad waarin de afzender het laatste
   woord heeft) en de open tickets van haar Werk OS-werkruimte waarop nog geen
   mens reageerde. Elk voorstel gaat terug langs het kanaal waar de vraag
   binnenkwam (`uitgang`); een ticket met prioriteit kritiek of hoog krijgt
   ook een spoedvlag, met die prioriteit als reden.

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

const KANALEN = Object.freeze(['gastchat', 'postvak', 'tickets']);

module.exports = ({ dossier, balie, bronnen }) => {
  function antwoordVoorstellen(code) {
    const b = bronnen || {};
    const lijnen = [];
    for (const k of KANALEN) for (const l of ((b[k] ? b[k](code) : null) || [])) lijnen.push({ ...l, kanaal: k });
    const wacht = new Set((balie.lijst(code).voorstellen || [])
      .filter((v) => v.gastlijn && v.status === 'wacht').map((v) => v.gastlijn.key));
    const d = dossier.huidig(code);
    const vorm = d && d.voice ? d.voice.aanspreekvorm : 'u';
    let gemaakt = 0, overgeslagen = 0, spoed = 0;
    const perKanaal = { gastchat: 0, postvak: 0, tickets: 0 };
    for (const l of lijnen) {
      if (wacht.has(l.key) || gemaakt >= PER_KEER) { overgeslagen++; continue; }
      const woorden = spoedIn(l.vraag).concat(['kritiek', 'hoog'].includes(l.prioriteit) ? ['prioriteit ' + l.prioriteit] : []);
      const r = balie.voorstel(code, { soort: 'antwoord', uitgang: l.kanaal, agent: 'ticket-answering',
        concept: antwoordOpzet(vorm) }, 'ticket-answering',
        { gastlijn: l.key, gast: l.codenaam, afdeling: l.afdeling, vraag: l.vraag, spoed: woorden });
      if (r.ok) { gemaakt++; perKanaal[l.kanaal]++; if (woorden.length) spoed++; } else overgeslagen++;
    }
    return { ok: true, gemaakt, overgeslagen, spoed, perKanaal,
      voorbehoud: 'Spoed wordt herkend aan een vaste woordenlijst; een bericht dat dringend is zonder die woorden, ziet de lijst niet.' };
  }
  return { antwoordVoorstellen, antwoordOpzet, spoedIn, SPOEDWOORDEN, KANALEN };
};
