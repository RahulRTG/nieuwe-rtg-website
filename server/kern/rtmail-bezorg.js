/* RTMAIL (deelmodule): HET BEZORGEN. Een bericht aan een adres, of een mailing aan velen.

   EEN MAILING IS EEN HANDELING en geen lus van losse berichten. Tot 22 december 2026
   liep de nieuwsbrief van een zaak de hele postopslag bij elke ontvanger opnieuw door, en
   bewaarde hij na elke brief. Bij duizend aangemelden kreeg anderhalve minuut lang niemand
   in het huis antwoord; de poortwachter hield de server voor dood, stopte hem, en gaf de
   mailing aan de volgende. `mailing` loopt de opslag een keer door en bewaart een keer.

   Hij is er helemaal of hij is er niet: past hij niet (./rtmail-ruimte.js), dan is er geen
   enkele brief weg. Elke brief draagt het nummer en de omvang van zijn mailing (`zending`),
   zodat de verzonden post (./rtmail-massa.js) en de kliktelling (./marketing/kliks.js)
   twee mailings met dezelfde tekst uit elkaar houden en het aantal niet later verschuift.
   Wie het kreeg staat daar niet bij, en de ontvanger ziet het merk niet (./rtmail.js `pub`).

   NA DE BEZORGING draaien de regels van een postvak en het afwezigheidsbericht, voor ELKE
   bezorging en niet alleen voor post die toevallig via de app binnenkomt: een
   automatisering, de werkmail-poort en een antwoord komen alle drie hier langs. De haak
   wordt door opzet/postlaag.js gezet zodra kern/rtmail-regels.js bestaat; blijft hij leeg,
   dan gedraagt RTMAIL zich precies als voorheen. Een fout in een regel mag de BEZORGING
   nooit ongedaan maken: het bericht is dan al bezorgd, en dat is de belangrijkste helft. */
'use strict';
const MASSA = require('./rtmail-massa');
const { busVan, GEWIST } = require('./rtmail-adres');

module.exports = ({ crypto, store, save, ruimte, zegel, scanLinks, normAdres, zelfdeBus, schoonBron, vertrouwd, kap, SYSTEEM, klokDatum }) => {
  let naBezorging = null, adresOplosser = null;
  const zetNaBezorging = (fn) => { naBezorging = typeof fn === 'function' ? fn : null; };
  const zetAdresOplosser = (fn) => { adresOplosser = typeof fn === 'function' ? fn : null; };

  // Een bericht zoals het in de opslag komt, nog zonder draad en zonder zegel. `nummer`: zie `bezorg`.
  function maak({ van, naar, onderwerp, tekst, soort, bron, aantalDicht } = {}, links, nummer) {
    const opgegeven = normAdres(naar);
    if (!opgegeven) return { error: 'Geen geldig ontvang-adres.' };
    if (busVan(opgegeven) === GEWIST) return { error: 'Dit lid heeft zijn gegevens laten wissen; een bericht komt niet meer aan.' };
    // alias -> postvak (rtmail-inst.js aliasDoel)
    let naarA = opgegeven, viaAlias = null, doel = null;
    try { doel = adresOplosser ? normAdres(adresOplosser(opgegeven) || '') : ''; } catch (e) { console.warn('[rtmail] alias', e.message); }
    if (doel && !zelfdeBus(doel, opgegeven)) { naarA = doel; viaAlias = opgegeven; }
    const vanA = normAdres(van) || SYSTEEM;
    const b = schoonBron(bron, vanA);
    const tekstK = kap(tekst, 8000);
    const msg = {
      id: nummer || crypto.randomBytes(6).toString('hex'),
      van: vanA,
      naar: naarA,
      onderwerp: kap(onderwerp, 160) || '(geen onderwerp)',
      tekst: tekstK,
      soort: kap(soort, 24) || 'bericht',
      bron: b,
      vertrouwd: vertrouwd(b),
      links: links ? { ...links, externeLinks: [...links.externeLinks] } : scanLinks(tekstK), // { externeLinks:[], aantal, gevaarlijk }
      bijlagen: [], // RTMAIL draagt nooit een te openen bijlage -- bewust altijd leeg
      at: klokDatum().toISOString(),
      gelezen: false
    };
    if (viaAlias) msg.viaAlias = viaAlias;
    if (aantalDicht) msg.aantalDicht = true; // de verzender ziet geen aantal (./rtmail-massa.js)
    return msg;
  }

  function haak(msg) {
    if (!naBezorging) return;
    try { naBezorging(msg); } catch (e) { console.warn('[rtmail] regel mislukt na bezorging:', e && e.message); }
  }

  /* De geverifieerde serverroute zet `bron`; de client bepaalt dit vertrouwen niet.
     `nummer` is dat van het concept dat hier de deur uit gaat (./rtmail-schrijf.js). Versturen
     twee servers hetzelfde concept tegelijk, dan leggen ze zo allebei hetzelfde nummer neer en
     weigert de opslag de tweede; met elk een eigen nummer kreeg de ontvanger het twee keer.
     Het staat naast `input` en niet erin: een nummer uit een verzoek komt hier nooit binnen. */
  function bezorg(input = {}, bewaar = save, ontvangst, nummer) {
    const msg = maak(input, null, nummer);
    if (msg.error) return msg;
    const s = store();
    /* De DRAAD (het gesprek). Een antwoord erft de draad van het bericht waarop
       het antwoordt; een nieuw bericht begint zijn eigen draad met zijn eigen
       id. Bewust GEEN groepering op onderwerp: "Re: vraag" van twee losse
       klanten zou dan in een gesprek belanden, en in een gedeeld postvak zie je
       zo andermans post. Liever een draad te veel dan een verkeerde. */
    if (input.antwoordOp) {
      const ouder = s.berichten.find(x => x.id === input.antwoordOp);
      if (ouder) { msg.draad = ouder.draad || ouder.id; msg.antwoordOp = ouder.id; }
    }
    if (!msg.draad) msg.draad = msg.id;
    const plek = ruimte.maak(s.berichten, 1);
    if (plek.error) return plek;
    zegel(msg);
    s.berichten.unshift(msg);
    if (ontvangst) ontvangst(msg);
    // maakte er iets plaats, dan hoort de vernietigingsregel in dezelfde opslagronde
    (plek.weg ? save : bewaar)();
    haak(msg);
    return msg;
  }

  /* Een mailing aan `adressen`. Alleen voor massapost: de verzender ziet daarna een
     regel met een aantal, en die regel herkent de post aan zijn soort. */
  function mailing(bericht, adressen) {
    if (!MASSA.is(bericht)) return { error: 'Dit is geen mailing.' };
    const links = scanLinks(kap(bericht.tekst, 8000)), nieuw = [];
    for (const naar of adressen || []) {
      const m = maak({ ...bericht, naar }, links);
      if (!m.error) nieuw.push(m);
    }
    if (!nieuw.length) return { error: 'Er is niemand om deze mailing aan te sturen; er is niets verstuurd.' };
    const s = store(), plek = ruimte.maak(s.berichten, nieuw.length, true);
    if (plek.error) return plek;
    const zending = { id: crypto.randomBytes(8).toString('hex'), aantal: nieuw.length };
    for (const m of nieuw) { m.draad = m.id; m.zending = { ...zending }; zegel(m); }
    s.berichten.unshift(...nieuw);
    save();
    nieuw.forEach(haak);
    return { ok: true, zending: zending.id, bezorgd: nieuw.length };
  }

  return { bezorg, mailing, zetNaBezorging, zetAdresOplosser };
};
