/* ============================================================================
   DE SUPPORT-AFDELING VAN EEN ZAAK (MARKETING.md par. 6.4).

   Twee agents, op dezelfde balie als marketing en finance.

   TICKET ANSWERING. Per gastchat waarin de gast het laatste woord heeft, een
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

   De chats komen door `bron` (de smalle ingang opzet/kanalentoegang.js):
   alleen de lijnen van deze zaak, met de codenaam van de gast. */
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

module.exports = ({ dossier, balie, bron }) => {
  function antwoordVoorstellen(code) {
    const lijnen = (bron ? bron(code) : null) || [];
    const wacht = new Set((balie.lijst(code).voorstellen || [])
      .filter((v) => v.gastlijn && v.status === 'wacht').map((v) => v.gastlijn.key));
    const d = dossier.huidig(code);
    const vorm = d && d.voice ? d.voice.aanspreekvorm : 'u';
    let gemaakt = 0, overgeslagen = 0, spoed = 0;
    for (const l of lijnen) {
      if (wacht.has(l.key) || gemaakt >= PER_KEER) { overgeslagen++; continue; }
      const woorden = spoedIn(l.vraag);
      const r = balie.voorstel(code, { soort: 'antwoord', uitgang: 'gastchat', agent: 'ticket-answering',
        concept: antwoordOpzet(vorm) }, 'ticket-answering',
        { gastlijn: l.key, gast: l.codenaam, afdeling: l.afdeling, vraag: l.vraag, spoed: woorden });
      if (r.ok) { gemaakt++; if (woorden.length) spoed++; } else overgeslagen++;
    }
    return { ok: true, gemaakt, overgeslagen, spoed,
      voorbehoud: 'Spoed wordt herkend aan een vaste woordenlijst; een bericht dat dringend is zonder die woorden, ziet de lijst niet.' };
  }
  return { antwoordVoorstellen, antwoordOpzet, spoedIn, SPOEDWOORDEN };
};
