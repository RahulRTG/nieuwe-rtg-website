/* VERGETEN BIJ EEN VAKZAAK (AVG art. 17): OFFERTES, BEOORDELINGEN, VASTE AFSPRAKEN EN DE
   WACHTLIJST VAN EEN LID.

   Een offerte is van twee kanten. De klus beschreef het lid ("de badkamer aanpassen voor
   mijn rolstoel"); de prijs en de stand zijn de administratie van de zaak. Dus gaan zijn
   naam en alle vrije tekst eruit: zijn omschrijving, zijn gewenste dag, zijn budget, de teksten van de
   regels en de toelichting van de zaak, want die herhalen de klus. De bedragen, de btw, de
   aantallen, de stand en de koppeling met de boeking blijven. Van een regel uit het eigen
   aanbod zegt `dienstId` nog steeds welke dienst het was.

   DE NAAM GAAT OP null EN NIET OP "(verwijderd)". De klussenlijst en de agents van de
   marketingbalie slaan een rij zonder klant over; aan een klant die "(verwijderd)" heet
   zouden zij een opvolging schrijven.

   WAT NOG OPENSTOND WORDT INGETROKKEN, zoals het lid dat zelf kan (./pro.js
   offerteIntrek). Een aanvraag zonder aanvrager wacht niet op een prijs. Zo'n offerte
   draagt `gewist`: de klant koos niet voor een ander, dus kern/onderneming/pijplijn.js en
   ./scoringskans.js tellen haar niet als een verloren verkoop. Wat het lid zelf al had
   ingetrokken, blijft wel een ingetrokken offerte.

   DE BOEKING HEET NAAR DE OFFERTE: "Offerte: " en de eerste zestig tekens van de klus. Die
   woorden gaan ook daar uit. De boeking zelf is van de transactielaag en houdt haar
   klantsleutel; dat punt staat open in kern/vergeten/positie.js.

   EEN BEOORDELING draagt alleen een codenaam. Het gemiddelde wordt uit de rijen geteld,
   dus de rij blijft, met haar sterren en zonder naam en woorden; op het scherm van de zaak
   staat zij niet meer (dezelfde keuze als in kern/ervaring/beoordelingen.js).

   EEN VASTE AFSPRAAK EN EEN PLEK OP DE WACHTLIJST GAAN IN HUN GEHEEL WEG. Zij zijn geen
   administratie maar iets wat de zaak nog gaat doen: het openen van het vakbord plant de
   volgende afspraak in en een vrijgekomen plek stuurt een uitnodiging. Bleef de rij staan,
   dan kreeg wie zijn gegevens liet verwijderen elke week een nieuwe boeking op zijn naam.
   Ook het onthouden moment van een onderhoudsherinnering gaat weg. De afspraken die al
   ingepland waren zijn boekingen, en die volgen de regel van de transactielaag.

   Alle geven terug hoeveel er geraakt is, leggen niets aan en slaan zelf niets op: dat
   doet kern/vergeten.js in een keer. */
'use strict';
const { OP_VERZOEK } = require('../../lib/heelnaam');
const doorgang = require('../vergeten/doorgang');

const OFFERTENAAM = /^Offerte: /;
const OPEN = ['aangevraagd', 'aangeboden'];

const offertes = ({ eigen, boekingenVanZaak }) => function offertesVergeet(key, codenaam, lopend = []) {
  let geraakt = 0;
  for (const o of eigen.kijk('vakOffertes')) {
    if (!o || (!(key && o.customerKey === key) && !(codenaam && !o.customerKey && o.customerCodename === codenaam))) continue;
    Object.assign(o, { customerKey: null, customerTier: null, customerCodename: null, omschrijving: OP_VERZOEK, wens: null, budget: null, toelichting: null });
    if (Array.isArray(o.regels)) o.regels = o.regels.map((r) => ({ ...r, omschrijving: OP_VERZOEK }));
    if (OPEN.includes(o.status)) Object.assign(o, { status: 'ingetrokken', gewist: true });
    const b = o.boekingRef && (boekingenVanZaak(o.supplierCode) || []).find((x) => x && x.ref === o.boekingRef);
    if (b && b.service && OFFERTENAAM.test(b.service.name)) b.service = { ...b.service, name: 'Offerte' };
    // akkoord en nog niet uitgevoerd: de zaak hoort dat zij de klus opnieuw moet navragen (kern/vergeten/bestellingen.js)
    if (o.status === 'akkoord') lopend.push({ supplierCode: o.supplierCode, status: (b && b.status) || o.status, datum: null, wanneer: b && b.wanneer, wat: 'offerte ' + o.id });
    geraakt++;
  }
  return geraakt;
};

const beoordelingen = ({ db }) => function reviewsVergeet(codenaam) {
  const rijen = doorgang(db)('vakReviews');
  let geraakt = 0;
  for (const r of codenaam && Array.isArray(rijen) ? rijen : []) {
    if (!r || r.codenaam !== codenaam) continue;
    Object.assign(r, { codenaam: null, tekst: null, ref: null, dienst: OFFERTENAAM.test(r.dienst) ? 'Offerte' : r.dienst, gewist: true });
    geraakt++;
  }
  return geraakt;
};

/* `eigen` is van het bestand dat de lijst bezit (./pro2.js, ./pro3.js en ./ritmes.js); dit bestand
   schrijft niet buiten die deur om. Een rij draagt de sleutel; op codenaam alleen waar die
   ontbreekt, want een codenaam kan later van een ander zijn. */
const ruim = (eigen, naam, weg) => {
  const lijst = eigen.kijk(naam), rest = lijst.filter((r) => !(r && weg(r)));
  if (rest.length !== lijst.length) eigen.zetBak(naam, rest);
  return lijst.length - rest.length;
};
const afspraken = (ritmes, wacht) => function afsprakenVergeet(key, codenaam) {
  const van = (veld) => (r) => (r.customerKey ? !!key && r.customerKey === key : !!codenaam && r[veld] === codenaam);
  return { ritmes: ruim(ritmes, 'vakRitmes', van('customerCodename')), wachtlijst: ruim(wacht, 'vakWachtlijst', van('codenaam')) };
};
/* De sleutel is "zaakcode|codenaam|dienst" (./pro2.js): er staat niets anders in. */
const herinneringen = (eigen) => function herinnerdVergeet(codenaam) {
  const van = Object.keys(eigen.kijk('vakHerinnerd')).filter((k) => !!codenaam && k.split('|')[1] === codenaam);
  if (van.length) { const kaart = eigen.bak('vakHerinnerd'); for (const k of van) delete kaart[k]; }
  return van.length;
};

module.exports = { offertes, beoordelingen, afspraken, herinneringen };
