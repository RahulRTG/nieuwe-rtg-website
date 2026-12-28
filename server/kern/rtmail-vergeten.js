/* VERGETEN IN DE POST VAN RTMAIL (AVG art. 17): WAT AL VERSTUURD IS.

   Besluit van de eigenaar, 28 december 2026: dezelfde regel als bij de gesprekken
   (./vergeten/gesprekken.js). Wat DIT lid schreef verdwijnt overal; de ander houdt zijn eigen
   tekst. Een bericht is een rij die in twee postvakken ligt, dus:

   - VAN HEM: weg, ook uit het postvak van wie het kreeg. Met de labels, de notities en de
     toewijzing die een team eraan hing.
   - AAN HEM, van een ander lid, een zaak of RTG: blijft in de verzonden post van de schrijver.
     Het adres gaat eruit, met zijn eigen mappen en leesstand. Een zaak of RTG die hem bij zijn
     codenaam noemt, verliest die naam; wat een ander LID schreef blijft zoals het is.
   - AAN HEM, en niemand anders ziet het: weg. Dat is massapost (de verzender ziet alleen een
     aantal, en dat staat op de zending) en post van het systeem.
   - TUSSEN ANDEREN: een organisatie die hem noemt, verliest die naam.

   JURIDISCHE BEWARING GAAT VOOR (./rtmail-bewaar.js; AVG art. 17 lid 3 sub e). Ligt er een op het
   postvak van de ander, of een beoordeelde hold op een bericht van de leidingsplek, dan blijft
   zo'n bericht staan zoals het is. `wacht` telt ze; de opdracht van de wissing blijft dan staan
   en de bewaarveger maakt het af zodra de bewaring eraf is. Een bewaring op ZIJN postvak telt
   mee: ook dat is bewijs. In die opdracht staat zijn codenaam, zolang de post dat ook doet.

   HET ZEGEL (./rtmail-veiligheid.js). Een bericht waar een naam of adres uit gaat, is niet meer
   wat er bezorgd werd. Was het zegel gaaf, dan krijgt het een nieuw; anders heette de post van de
   ander voortaan "gewijzigd" en bleef die dicht. Klopte het zegel al niet, dan blijft dat zo.

   OPEN: het journaal en de delegaties van ./rtmail-recht.js noemen een postvak; die zijn hier
   niet aangeraakt.

   Zoeken gaat op het POSTVAK, want zijn adres is zijn codenaam in een andere schrijfwijze.
   Geen save(): kern/vergeten.js legt een wissing in een keer vast. */
'use strict';
const { ontleed, busVan } = require('./rtmail-adres');
const MASSA = require('./rtmail-massa');
const heelnaam = require('../lib/heelnaam');

const ORGANISATIE = ['zaak', 'personeel', 'kantoor', 'overheid'];
const ADRES = /[\p{L}\p{N}._-]+@[\p{L}\p{N}.-]*[\p{L}\p{N}]/gu;

module.exports = ({ db, save, rtmail }) => function vergeetPost(codenaam) {
  const bus = busVan(codenaam), naam = heelnaam(codenaam);
  const opslag = require('./rtmail-opslag')({ db, save });
  const uit = { weg: 0, geschoond: 0, wacht: 0 };
  if (!bus || !opslag.heeft()) return uit;
  const bak = opslag.postvak(), { vakken } = opslag.bewaarkijk();
  const holds = ((db.data.rtmailBewaar || {}).leiding || {}).holds || [];
  const vast = (m) => [m.van, m.naar].some((a) => (vakken[busVan(a)] || {}).bewaring) ||
    holds.some((h) => h.stand === 'beoordeeld' && h.ids.includes(m.id));
  const systeem = busVan(rtmail.SYSTEEM);
  const vanOrganisatie = (m) => busVan(m.van) === systeem || ORGANISATIE.includes(ontleed(m.van).soort);
  const zonderHem = (t) => naam.zonder(t, heelnaam.WEG).replace(ADRES, (a) => (busVan(a) === bus ? heelnaam.WEG : a));
  const weg = new Set();

  function schoon(m) {
    const voor = JSON.stringify(m), gaaf = rtmail.controleerIntegriteit(m) === 'ongeschonden';
    if (busVan(m.naar) === bus) {
      m.naar = heelnaam.WEG; m.gelezen = true;
      delete m.workflow;
    }
    if (m.viaAlias && busVan(m.viaAlias) === bus) delete m.viaAlias;
    if (m.vak) delete m.vak[bus];
    if (vanOrganisatie(m)) for (const veld of ['onderwerp', 'tekst']) if (typeof m[veld] === 'string') m[veld] = zonderHem(m[veld]);
    if (JSON.stringify(m) === voor) return;
    if (gaaf) rtmail.herzegel(m);
    uit.geschoond++;
  }
  for (const plek of ['berichten', 'leiding']) {
    if (!Array.isArray(bak[plek])) continue;
    const over = bak[plek].filter((m) => {
      const van = busVan(m.van) === bus, naar = busVan(m.naar) === bus;
      const raakt = van || naar || (vanOrganisatie(m) && [m.onderwerp, m.tekst].some((t) => typeof t === 'string' && zonderHem(t) !== t));
      if (!raakt) { if (m.vak) delete m.vak[bus]; return true; }
      if (vast(m)) { uit.wacht++; return true; }
      if (van || (naar && (MASSA.is(m) || busVan(m.van) === systeem))) { weg.add(m.id); return false; }
      schoon(m);
      return true;
    });
    if (over.length < bak[plek].length) bak[plek] = over;
  }
  uit.weg = weg.size;
  // zijn eigen bewaartermijn, en zijn postvak in de regels die zeggen wat er vernietigd is
  if (!uit.wacht && db.data.rtmailBewaar) {
    const b = opslag.bewaarbak();
    delete b.vakken[bus];
    for (const v of b.vernietigingen) for (const veld of ['postvak', 'door']) if (v[veld] === bus) v[veld] = heelnaam.WEG;
  }
  // wat een team bij een bericht van hem bijhield (./rtmail-team.js, ./rtmail-dossier.js)
  if (weg.size) for (const t of opslag.teams()) for (const veld of ['dossiers', 'toegewezen', 'afgehandeld'])
    for (const id of Object.keys(t[veld] || {})) if (weg.has(id)) delete t[veld][id];
  return uit;
};
