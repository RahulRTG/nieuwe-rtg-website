/* DE UITGANGEN VAN DE MARKETINGBALIE (MARKETING.md par. 1.2 en 4).

   Een goedgekeurd voorstel gaat naar de bestaande eigenaar van zijn uitgang.
   Die eigenaren worden hier, in de routelaag, aan de motor aangereikt -- de
   motor in kern/marketing/ requiret ze niet, zodat het marketingdomein geen
   onverklaarde rand naar De Salon, RTMAIL of de website-maker krijgt.

   ELKE UITGANG DOET WAT HIJ ZEGT EN NIET MEER:

     salon    plaatst de post, via dezelfde functie als /api/supplier/salon/post
              (plaats() in ./salon/publiceren.js, klaar() in ./salon.js, beide
              aangereikt door ../supplier-deel2.js): zelfde voorwaarden, zelfde
              lengte, zelfde melding aan de volgers. Staat de Salon uit of is het profiel niet
              compleet, dan weigert hij met die reden.
     rtmail   zet een CONCEPT in het postvak van de zaak. Het verstuurt niets:
              wie het verstuurt is de manager in RTMAIL. ANDERS bij een voorstel
              van een draaiboek (kern/marketing/draaiboeken.js): de goedkeuring
              van de manager IS dan het verzenden, aan precies de aangemelde
              leden die de balie op dat moment telde (`aanroep.ontvangers`), met
              de vaste afmeldregel eronder. Niemand in de regel: niets verstuurd.
     website  zet een kop en een tekst onder aan het concept van de eerste site
              van de zaak. Het publiceert niets: naar buiten brengen blijft de
              knop van de leiding in de website-maker (routes/zaakweb.js).
              ANDERS bij een voorstel van de SEO Writer (soort `vindbaar`,
              kern/marketing/vindbaar.js): dan zet hij alleen de beschrijving
              en trefwoorden van die site, en de RTG-browser zoekt er meteen op.
              De inhoud van de site verandert niet.

   De uitkomst zegt welke van die drie er gebeurde, in woorden die kloppen. */
'use strict';

const { AFMELDREGEL } = require('../../kern/marketing/draaiboeken');
const { ontleedVindbaar } = require('../../kern/marketing/vindbaar');

module.exports = (kern, deuren, controleerFinance) => {
  /* De smalle ingang uit server/opzet/kanalentoegang.js: alleen een concept,
     nooit verzenden of publiceren. */
  const { zaakKanalen } = kern;
  const salonPost = (deuren && deuren.salon) || null;

  /* "Onderwerp: ..." op de eerste regel (zoals de Email Writer het zet) wordt
     het onderwerp; anders is de eerste regel het onderwerp. */
  function mailDelen(concept) {
    const regels = String(concept || '').split('\n');
    const eerste = regels[0] || '';
    const m = /^onderwerp:\s*(.*)$/i.exec(eerste);
    if (m) return { onderwerp: m[1].trim(), tekst: regels.slice(1).join('\n').trim() };
    return { onderwerp: eerste.trim().slice(0, 160), tekst: String(concept || '').trim() };
  }

  /* "# Kop" op de eerste regel (zoals de Page Updater het zet) wordt een kopblok. */
  function paginaBlokken(concept) {
    const regels = String(concept || '').split('\n');
    const m = /^#\s+(.*)$/.exec(regels[0] || '');
    const tekst = (m ? regels.slice(1) : regels).join('\n').trim();
    const blokken = [];
    if (m) blokken.push({ type: 'kop', tekst: m[1].trim() });
    if (tekst) blokken.push({ type: 'tekst', tekst });
    return blokken;
  }

  const salon = (code, v, aanroep) => {
    const nee = salon.controleer(code, v, aanroep);
    if (nee) return nee;
    const r = salonPost.plaats(aanroep.supplier, aanroep.actor, { text: v.concept });
    return r.error ? { error: r.error } : { ok: true, afhandeling: 'geplaatst', uitkomst: 'geplaatst op De Salon', verwijzing: { soort: 'salon', id: r.postId } };
  };
  salon.controleer = (code, v, aanroep) => {
    const zaak = aanroep && aanroep.supplier;
    if (!zaak || zaak.code !== code) return { error: 'de zaak van dit voorstel is niet bekend' };
    if (!salonPost) return { error: 'De Salon is niet aangereikt aan de balie' };
    const nee = salonPost.klaar(zaak);
    if (nee) return nee;
    return salonPost.toetsTekst(v.concept);
  };

  const mail = (code, v, aanroep) => {
    if (v.regel) {
      const codenamen = (aanroep && Array.isArray(aanroep.ontvangers)) ? aanroep.ontvangers : [];
      if (!codenamen.length) return { error: 'niemand valt op dit moment in deze regel; er is niets verstuurd' };
      const delen = mailDelen(v.concept);
      const r = zaakKanalen.zaakpost(code, { onderwerp: delen.onderwerp, tekst: delen.tekst + '\n\n-- \n' + AFMELDREGEL, codenamen, ref: v.id });
      if (r.error) return { error: r.error };
      if (!r.bezorgd) return { error: 'geen enkel bericht kon worden bezorgd' };
      return { ok: true, afhandeling: 'bezorgd', uitkomst: 'verstuurd via RTMAIL aan ' + r.bezorgd + (r.bezorgd === 1 ? ' aangemelde klant' : ' aangemelde klanten'),
        verwijzing: { soort: 'zaakpost', bezorgd: r.bezorgd } };
    }
    const r = zaakKanalen.mailConcept(code, mailDelen(v.concept));
    return r.error ? { error: r.error }
      : { ok: true, afhandeling: 'concept', uitkomst: 'klaargezet als concept in het RTMAIL-postvak van de zaak; kies daar de ontvangers en verstuur' };
  };

  const website = (code, v, aanroep) => {
    if (v.soort === 'vindbaar') {
      const r = zaakKanalen.vindbaarZet(code, ontleedVindbaar(v.concept), (aanroep && aanroep.actor && aanroep.actor.name) || null);
      return r.error ? { error: r.error }
        : { ok: true, uitkomst: 'beschrijving en trefwoorden staan op de site; de RTG-browser zoekt er nu op' };
    }
    const r = zaakKanalen.siteConcept(code, paginaBlokken(v.concept), (aanroep && aanroep.actor && aanroep.actor.name) || null);
    return r.error ? { error: r.error }
      : { ok: true, afhandeling: 'concept', uitkomst: 'toegevoegd aan het concept van de site; publiceren doet de leiding in de website-maker' };
  };

  /* Finance (MARKETING.md par. 6.5). Dezelfde pure controle loopt voor het
     besluit en direct voor uitvoering. Afboeken blijft van de facturatie. */
  const facturen = (code, v, aanroep) => {
    const nee = facturen.controleer(code, v);
    if (nee) return nee;
    const f = v.factuur;
    if (v.soort === 'factuur') return zaakKanalen.factuurBoeken(code, v.concept, aanroep && aanroep.actueel);
    if (v.soort === 'afboeking') {
      const r = zaakKanalen.factuurAfboeken(code, f.id);
      return r.error ? { error: r.error } : { ok: true, uitkomst: 'factuur ' + f.nummer + ' staat op betaald; terugdraaien kan bij Facturen' };
    }
    const r = zaakKanalen.mailConcept(code, { onderwerp: 'Herinnering: factuur ' + f.nummer, tekst: v.concept });
    return r.error ? { error: r.error }
      : { ok: true, afhandeling: 'concept', uitkomst: 'herinnering klaargezet als concept in het RTMAIL-postvak van de zaak; kies daar de klant en verstuur' };
  };

  facturen.controleer = (code, v) => typeof controleerFinance === 'function'
    ? controleerFinance(code, v)
    : { status: 409, error: 'De broncontrole voor dit financevoorstel is niet beschikbaar.' };

  /* Support (MARKETING.md par. 6.4): het goedgekeurde antwoord in precies die
     gastchat, namens de zaak, door de manager. Een chatbericht is hooguit 500
     tekens; langer wordt geweigerd en niet stil afgeknipt. */
  const gastchat = (code, v, aanroep) => {
    const r = zaakKanalen.gastAntwoord(code, v.gastlijn, v.concept, (aanroep && aanroep.actor && aanroep.actor.name) || null);
    return r && r.ok ? { ok: true, afhandeling: 'bezorgd', uitkomst: 'verstuurd in de chat met de gast' }
      : r || { status: 503, onzeker: true, error: 'De verzending is niet bevestigd.' };
  };
  gastchat.controleer = (code, v) => typeof zaakKanalen.gastControle === 'function'
    ? zaakKanalen.gastControle(code, v.gastlijn, v.concept)
    : { status: 409, error: 'De actuele gesprekcontrole is niet beschikbaar.' };

  /* Deze main-kanalen krijgen pas een uitvoerbare uitgang wanneer hun eigenaar
     de volledige actuele bron en een bevestigde verzending kan leveren. */
  const postvak = () => ({ status: 409, error: 'De actuele broncontrole voor het postvak ontbreekt; er is niets verstuurd.' });
  postvak.controleer = postvak;
  const tickets = () => ({ status: 409, error: 'De actuele broncontrole voor dit ticket ontbreekt; er is niets verstuurd.' });
  tickets.controleer = tickets;

  /* Pipeline (par. 6.2) en Delivery (par. 6.6) schrijven een klant over zijn eigen
     offerte of klus. Eerst opnieuw kijken of die nog loopt; dan een concept in
     RTMAIL met de klant als ontvanger. Versturen doet een mens daar. */
  const aanKlant = (nog, wat, v, code) => {
    if (!nog) return { error: 'deze ' + wat + ' loopt niet meer; er is niets klaargezet' };
    const r = zaakKanalen.mailConcept(code, { naar: nog.klant, tekst: v.concept, onderwerp: 'Uw ' + wat + (nog.omschrijving ? ': ' + nog.omschrijving : '') });
    return r.error ? { error: r.error } : { ok: true, afhandeling: 'concept', uitkomst: 'klaargezet als concept aan ' + nog.klant + ' in het RTMAIL-postvak van de zaak; versturen doet u daar' };
  };
  const offertes = (code, v) => aanKlant(zaakKanalen.offertes(code).find((x) => x.id === (v.offerte || {}).id && x.status === 'aangeboden'), 'offerte', v, code);
  const klussen = (code, v) => aanKlant(zaakKanalen.klussen(code).find((x) => x.id === (v.klus || {}).id), 'klus', v, code);

  return { salon, rtmail: mail, website, facturen, gastchat, postvak, tickets, offertes, klussen, mailDelen, paginaBlokken };
};
