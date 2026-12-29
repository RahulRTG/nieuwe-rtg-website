/* DE UITGANGEN VAN DE MARKETINGBALIE (MARKETING.md par. 1.2 en 4).

   Een goedgekeurd voorstel gaat naar de bestaande eigenaar van zijn uitgang.
   Die eigenaren worden hier, in de routelaag, aan de motor aangereikt -- de
   motor in kern/marketing/ requiret ze niet, zodat het marketingdomein geen
   onverklaarde rand naar De Salon, RTMAIL of de website-maker krijgt.

   ELKE UITGANG DOET WAT HIJ ZEGT EN NIET MEER:

     salon    plaatst of plant de post; staat in ./marketing-salon.js, met het
              antwoord onder een Salon-reactie.
     rtmail   zet een CONCEPT in het postvak van de zaak. Het verstuurt niets:
              wie het verstuurt is de manager in RTMAIL. ANDERS bij een voorstel
              van een draaiboek: dan IS de goedkeuring het verzenden, zie
              ./marketing-draaiboekpost.js.
     website  zet een kop en een tekst onder aan het concept van de eerste site
              van de zaak. Het publiceert niets: naar buiten brengen blijft de
              knop van de leiding in de website-maker (routes/zaakweb.js).
              ANDERS bij een voorstel van de SEO Writer (soort `vindbaar`,
              kern/marketing/vindbaar.js): dan zet hij alleen de beschrijving
              en trefwoorden van die site, en de RTG-browser zoekt er meteen op.
              De inhoud van de site verandert niet.

   De uitkomst zegt welke van die drie er gebeurde, in woorden die kloppen. */
'use strict';

const klok = require('../../lib/klok');
const nogWaar = require('../../kern/marketing/nogwaar');
const { nogPassend } = require('../../kern/marketing/finance-koppelen');
const { vraagVan } = require('../../kern/marketing/support');
const { ontleedVindbaar } = require('../../kern/marketing/vindbaar');
const { mailDelen, paginaBlokken } = require('../../kern/marketing/uitgangregels');

/* Een antwoord in een maildraad, van de zaak of van haar team (./marketing-teampost.js). `lijnen` zijn de draden die nu
   wachten. Schreef de afzender intussen door, dan gaat het er niet onder, net als in een gastchat. */
function inDraad(lijnen, v, uitkomst, stuur) {
  const key = (v.gastlijn || {}).key, lijn = lijnen.find((l) => l.key === key || l.eerder.includes(key)), nu = lijn && vraagVan(lijn);
  const anders = nu && nogWaar.maildraad(nu, v);
  if (anders) return { error: anders, nieuweVraag: nu };
  const r = stuur(lijn ? lijn.key : key);
  return r.error ? { error: r.error } : { ok: true, uitkomst };
}

module.exports = (kern) => {
  /* De smalle ingang uit server/opzet/kanalentoegang.js: alleen een concept,
     nooit verzenden of publiceren. */
  const { zaakKanalen } = kern;

  /* Klaarzetten in het postvak van de zaak. Welk concept het werd gaat mee, zodat de kaart
     op de balie erheen wijst (public/apps/leverancier-rtmail-concepten.js). */
  const klaarzetten = (code, stuk, uitkomst) => {
    const r = zaakKanalen.mailConcept(code, stuk);
    return r.error ? { error: r.error } : { ok: true, klaargezet: true, uitkomst, verwijzing: { soort: 'concept', id: r.concept.id } };
  };

  const draaiboekPost = require('./marketing-draaiboekpost')({ zaakKanalen, mailDelen, db: kern.db, save: kern.save });
  const mail = (code, v, aanroep) => {
    if (v.regel) return draaiboekPost(code, v, aanroep);
    return klaarzetten(code, mailDelen(v.concept), 'klaargezet als concept in het RTMAIL-postvak van de zaak; kies daar de ontvanger en verstuur');
  };

  const website = (code, v, aanroep) => {
    if (v.soort === 'vindbaar') {
      const r = zaakKanalen.vindbaarZet(code, ontleedVindbaar(v.concept), (aanroep && aanroep.actor && aanroep.actor.name) || null);
      return r.error ? { error: r.error }
        : { ok: true, uitkomst: 'beschrijving en trefwoorden staan op de site; de RTG-browser zoekt er nu op' };
    }
    const r = zaakKanalen.siteConcept(code, paginaBlokken(v.concept), (aanroep && aanroep.actor && aanroep.actor.name) || null);
    return r.error ? { error: r.error }
      : { ok: true, klaargezet: true, uitkomst: 'toegevoegd aan het concept van de site; publiceren doet de leiding in de website-maker' };
  };

  /* Finance (MARKETING.md par. 6.5). Eerst opnieuw kijken of de factuur nog open
     staat: wie intussen betaalde, krijgt geen herinnering en geen tweede afboeking. En
     of het bericht nog klopt (kern/marketing/nogwaar.js). */
  const facturen = (code, v, aanroep) => {
    const f = v.factuur || {};
    /* Een nieuwe factuur (besluit par. 6.6a): de goedgekeurde regels worden geboekt. Dit wacht op de kluis. */
    if (v.soort === 'factuur') return zaakKanalen.factuurBoeken(code, v.concept, v.id, aanroep && aanroep.actueel);
    const stand = zaakKanalen.financeStand(code), nog = stand.open.find((x) => x.id === f.id);
    if (!nog) return { error: 'factuur ' + (f.nummer || '') + ' staat niet meer open; er is niets gedaan' };
    if (v.soort === 'afboeking') {
      if (!nogPassend(nog, stand.inkomend.find((b) => b.id === f.boeking))) return { error: 'de betaling uit dit voorstel hoort niet meer bij factuur ' + (f.nummer || '') + '; er is niets gedaan' };
      const r = zaakKanalen.factuurAfboeken(code, f.id);
      return r.error ? { error: r.error } : { ok: true, uitkomst: 'factuur ' + f.nummer + ' staat op betaald; terugdraaien kan bij Facturen' };
    }
    const anders = nogWaar.herinnering(nog, v, klok.datum());
    if (anders) return anders;
    return klaarzetten(code, { onderwerp: 'Herinnering: factuur ' + f.nummer, tekst: v.concept, naar: nog.adres || undefined },
      'herinnering klaargezet als concept in het RTMAIL-postvak van de zaak; ' + (nog.adres ? 'versturen doet u daar' : 'kies daar de klant en verstuur'));
  };

  /* Aan WIE staat bij de vraag en nooit in de uitkomst: die zin blijft staan als
     de klant zijn gegevens laat verwijderen (kern/marketing/balie-vergeten.js).

     Support (MARKETING.md par. 6.4): het goedgekeurde antwoord in precies die
     gastchat, namens de zaak, door de manager. Schreef de gast intussen iets nieuws,
     dan gaat het daar niet onder: het voorstel krijgt die vraag (`nieuweVraag`) en wacht
     weer. Een chatbericht is hooguit 500 tekens; langer wordt geweigerd en niet stil afgeknipt. */
  const gastchat = (code, v, aanroep) => {
    const lijn = zaakKanalen.gastchats(code).find((l) => l.key === (v.gastlijn || {}).key), nu = lijn && vraagVan(lijn);
    const anders = nu && nogWaar.gastchat(nu, v);
    if (anders) return { error: anders, nieuweVraag: nu };
    if (v.concept.length > 500) return { error: 'een chatbericht is hooguit 500 tekens; maak het antwoord korter' };
    const r = zaakKanalen.gastAntwoord(code, (v.gastlijn || {}).key, v.concept, (aanroep && aanroep.actor && aanroep.actor.name) || null);
    return r.error ? { error: r.error } : { ok: true, uitkomst: 'verstuurd in de gastchat' };
  };

  /* Hetzelfde voor het postvak van de zaak en een Werk OS-ticket. Opnieuw
     gekeken of de draad of het ticket nog op de zaak wacht; zo niet, dan niets. */
  const wie = (aanroep) => (aanroep && aanroep.actor && aanroep.actor.name) || null;
  const postvak = (code, v, aanroep) => inDraad(zaakKanalen.postdraden(code), v, 'als antwoord verstuurd in de draad',
    (key) => zaakKanalen.postAntwoord(code, key, v.concept, wie(aanroep)));
  const tickets = (code, v, aanroep) => {
    const r = zaakKanalen.ticketReactie(code, (v.gastlijn || {}).key, v.concept, wie(aanroep));
    return r.error ? { error: r.error } : { ok: true, uitkomst: 'als eerste reactie op het ticket gezet in Werk OS' };
  };

  /* Pipeline (par. 6.2) en Delivery (par. 6.6) schrijven een klant over zijn eigen
     offerte of klus. Eerst opnieuw kijken of die nog loopt; dan een concept in
     RTMAIL met de klant als ontvanger. Versturen doet een mens daar. */
  const aanKlant = (nog, wat, v, code) => {
    if (!nog) return { error: 'deze ' + wat + ' loopt niet meer; er is niets klaargezet' };
    return klaarzetten(code, { naar: nog.klant, tekst: v.concept, onderwerp: 'Uw ' + wat + (nog.omschrijving ? ': ' + nog.omschrijving : '') },
      'klaargezet als concept aan de klant in het RTMAIL-postvak van de zaak; versturen doet u daar');
  };
  const offertes = (code, v) => aanKlant(zaakKanalen.offertes(code).find((x) => x.id === (v.offerte || {}).id && x.status === 'aangeboden'), 'offerte', v, code);
  const klussen = (code, v) => {
    const nog = zaakKanalen.klussen(code).find((x) => x.id === (v.klus || {}).id), anders = nogWaar.klus(nog, v);
    return anders || aanKlant(nog, 'klus', v, code);
  };

  return { rtmail: mail, website, facturen, gastchat, postvak, tickets, offertes, klussen };
};
module.exports.inDraad = inDraad;
