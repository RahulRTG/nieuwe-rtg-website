/* Vergeten, deelbestand "zaakboeken": WAT EEN ZAAK VAN DIT LID IN HAAR BOEKEN HEEFT.

   Een lid dat ergens at, iets vroeg of een klus liet doen, staat daarna op veel plekken bij
   die zaak: zijn vraag in de Mall, zijn beoordeling, zijn offerte, de notitie die zij over
   hem maakte, zijn vaste afspraak, zijn maten, zijn stoel op een gastenlijst. Tot 22 december
   2026 bleven al die plekken staan, met zijn eigen woorden erbij, en plande de zaak zijn
   volgende afspraak gewoon in.

   Elk van die plekken is van een domein dat zelf weet wat er van hem is en wat van de zaak.
   Dit bestand vraagt het alleen, zoals ./positie.js en ./zaken.js. Wat er blijft staat bij het
   domein:

     mallAanvragen        kern/mall/aanvraag-vergeten.js   weg, of de klus zonder persoon
     reviews              kern/ervaring/beoordelingen.js   het cijfer blijft, op geen lijst
     vakOffertes          kern/vakwerk/vergeten.js         bedrag en stand blijven
     vakReviews           kern/vakwerk/vergeten.js         het cijfer blijft, op geen lijst
     vakRitmes, vakWachtlijst, vakHerinnerd   kern/vakwerk/vergeten.js   weg
     vakKlantNotities     kern/klantenboek.js              weg
     rtmailSchrijf        kern/rtmail-schrijf-vergeten.js  concepten en instellingen weg
     rtmail               kern/rtmail-vergeten.js          wat hij schreef weg, de rest zonder hem
     suppliers[].salon    kern/leverancier/volgers.js      zijn sleutel uit de lijst
     suppliers[].klanten  kern/retail/vergeten.js          het winkeldossier weg
     retailApart, paskamerVerzoeken, stylingVoorstellen   kern/retail/vergeten.js   vervallen of weg
     suppliers[].events, wachtlijsten   kern/ervaring/leden/wachtlijst.js   van de lijst af
     prijsmeldingen       kern/commercie/prijsmelding.js    weg, of een geboekt bedrag zonder persoon
     aandacht, tickets    kern/leverancier/werklijst-vergeten.js   hulpvraag weg, klus zonder persoon

   De rekening en het gastprofiel van een restaurant gaan bij ./positie.js, omdat het
   bezorgadres daar al ging. De bel van de zaak gaat in ./anoniem.js, samen met de
   sollicitaties: daar staat bij wie welke naam hoort. De twee soorten meldingen zonder naam
   gaan mee met de werklijst. De bestellingen, reserveringen en boekingen zelf: ./bestellingen.js.

   OPEN, en hier opgeschreven zodat het niet als gedaan leest. Op deze plekken bij een zaak kan
   hij nog staan. Geen domein wist ze, en de wandeling van de bezem komt er niet:

     commerceRetouren     wat hij terugstuurt en waarom (kern/commerce/retour.js)
     horeca               een clublijst, een hotelrekening (kern/horeca/vergeten.js)

   EEN DOMEIN ZONDER ZIJN VERGEETFUNCTIE IS EEN FOUT EN GEEN OVERSLAG, met dezelfde reden als
   in ./positie.js: anders blijft precies staan wat deze lijst belooft te wissen. De kern wordt
   pas bij het wissen gelezen, want bij het aanleggen van de routes is hij nog niet compleet. */
'use strict';
const beoordelingen = require('../ervaring/beoordelingen');
const volgers = require('../leverancier/volgers');
const werklijst = require('../leverancier/werklijst-vergeten');
const winkel = require('../retail/vergeten');

module.exports = (kern) => {
  const eis = (fn, naam) => {
    if (typeof fn !== 'function') throw new Error('vergeten/zaakboeken: ' + naam + ' ontbreekt in de kern; ' +
      'zonder die functie blijft staan wat een zaak van dit lid heeft');
    return fn;
  };

  /* In `lopend` komt wat een zaak nog moet navragen (./bestellingen.js), in `teWissen` de post die
     onder een juridische bewaring ligt: die gaat zodra dat mag (./rest.js). */
  function wisZaakboeken(key, codenaam, lopend, teWissen) {
    const { db, save, crypto, rtmail } = kern;
    // eerst alles opvragen: ontbreekt er een, dan is hier nog niets gewist
    const mall = eis(kern.mall?.mallAanvragen?.vergeet, 'mall.mallAanvragen.vergeet');
    const offertes = eis(kern.vakwerk?.offertesVergeet, 'vakwerk.offertesVergeet');
    const vakReviews = eis(kern.vakwerk?.reviewsVergeet, 'vakwerk.reviewsVergeet');
    const vakAfspraken = eis(kern.vakwerk?.afsprakenVergeet, 'vakwerk.afsprakenVergeet');
    const vakHerinnerd = eis(kern.vakwerk?.herinnerdVergeet, 'vakwerk.herinnerdVergeet');
    const uitjes = eis(kern.ervaringLid?.uitjesVergeet, 'ervaringLid.uitjesVergeet');
    const sleutelVoor = eis(kern.accounts?.sleutelVoor, 'accounts.sleutelVoor');
    /* Deze drie hangen niet aan de tas van deze route en worden hier gemaakt, op dezelfde
       opslag; bij het maken doen zij niets. */
    const notities = require('../klantenboek')({ db, save, scho: (t) => t, boekingenVanZaak: () => [], ordersVanZaak: () => [] });
    const prijzen = require('../commercie/prijsmelding').maakPrijsmeldingen({ db, save });
    const concepten = require('../rtmail-schrijf')({ db, save, crypto, rtmail });
    const post = require('../rtmail-vergeten')({ db, save, rtmail })(codenaam);
    if (post.wacht && teWissen) teWissen.add({ soort: 'post', wat: codenaam });
    return {
      mallAanvragen: mall(key),
      reviews: beoordelingen.vergeet(db, key, codenaam),
      vakOffertes: offertes(key, codenaam, lopend),
      vakReviews: vakReviews(codenaam),
      vakAfspraken: vakAfspraken(key, codenaam),
      vakHerinnerd: vakHerinnerd(codenaam),
      vakKlantNotities: notities.vergeet(codenaam),
      rtmailSchrijf: concepten.vergeet(codenaam),
      rtmail: post.weg + post.geschoond,
      volgers: volgers.vergeet(db, key),
      winkel: winkel.vergeet(db, key, codenaam),
      prijsmeldingen: require('../commercie/prijsmelding').maakPrijsmeldingen({ db, save }).prijsmeldingenVergeet(codenaam),
      uitjes: uitjes(key, codenaam),
      prijsmeldingen: prijzen.vergeet(key, codenaam),
      werklijst: werklijst.vergeet(db, { key, codenaam, sleutelVoor })
    };
  }

  return { wisZaakboeken };
};
