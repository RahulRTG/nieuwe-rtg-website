/* Standaardvelden, uitvraagmomenten en contract van een onboarding-scope.
   Bouwt nieuwe waarden; migreert of schrijft geen bestaande intake. */
'use strict';
module.exports = ({ ALLE_WIE, PAS_WIE, DEFAULT_CONTRACT, nu }) => {
  /* Elk veld draagt zijn MOMENT: wanneer we het vragen.
       'nu'    bij de intake, want zonder dit kan het huis je niet binnenlaten.
               Meer dan naam, e-mailadres en geboortedatum is dat niet -- precies
               de vier dingen van een gratis account (het wachtwoord is de
               vierde, zie kern/aanmeldgesprek-aanmeld.js).
       'later' pas op het moment dat een handeling erom vraagt, met een eerlijk
               waarom erbij (kern/gegevenspoort.js). Tot die tijd vragen we het
               niet -- ook niet "voor de zekerheid" in de poort na het inloggen.
     Het paspoort is de uitzondering die het gedrag houdt dat het had: het staat
     op 'later', maar zodra de pas of RTG Pay erom vraagt (paspoortVerplicht in
     onboarding/lid.js) is dat moment nu.

     EN NATIONALITEIT WORDT NERGENS GEVRAAGD, met opzet. Hij staat hier op
     'later', maar er is geen enkele handeling die erom vraagt -- nagetrokken in
     de hele vlucht- en grensstapel: server/kern/luchthaven/* en
     server/kern/marechaussee.js noemen het woord niet eens. Een veld uitvragen
     dat niets leest is precies wat dit huis verbiedt, dus er staat ook geen
     poort voor in kern/gegevenspoort.js. Wat hem WEL vult is de
     identiteitscontrole bij goedkeuren (server/routes/office/verificaties.js ->
     member_state.nationaliteit); daar leest kern/rtgid.js, kern/paspoort.js en
     middleware/functieschakelaars.js hem uit. Komt er ooit een handeling die
     hem echt nodig heeft (een maatschappij die de passagier aanmeldt), dan
     hoort hij in kern/gegevenspoort.js met een eerlijk waarom -- en nergens
     anders. */
  function standaardVelden() {
    return [
      { id: 'naam', label: 'Volledige naam', type: 'text', voorWie: [...ALLE_WIE], moment: 'nu' },
      { id: 'email', label: 'E-mailadres', type: 'email', voorWie: [...ALLE_WIE], moment: 'nu' },
      { id: 'telefoon', label: 'Telefoonnummer', type: 'tel', voorWie: [...ALLE_WIE], moment: 'later' },
      { id: 'adres', label: 'Straat en huisnummer', type: 'text', voorWie: [...ALLE_WIE], moment: 'later' },
      { id: 'postcode', label: 'Postcode', type: 'text', voorWie: [...ALLE_WIE], moment: 'later' },
      { id: 'woonplaats', label: 'Woonplaats', type: 'text', voorWie: [...ALLE_WIE], moment: 'later' },
      { id: 'land', label: 'Land', type: 'land', voorWie: [...ALLE_WIE], moment: 'later' },
      { id: 'geboortedatum', label: 'Geboortedatum', type: 'date', voorWie: [...PAS_WIE], moment: 'nu' },
      { id: 'nationaliteit', label: 'Nationaliteit', type: 'text', voorWie: [...PAS_WIE], moment: 'later' },
      { id: 'paspoort', label: 'Voorkant van je paspoort', type: 'kyc', voorWie: [...PAS_WIE], moment: 'later' }
    ];
  }
  /* Het moment van een standaardveld, een keer afgeleid uit de lijst hierboven
     zodat er maar een plek is die het weet: de migratie en het normaliseren van
     een voorstel lezen hem hier, niet uit een eigen kopie. */
  const STD_MOMENT = new Map(standaardVelden().map(v => [v.id, v.moment]));
  function standaardMoment(id) { return STD_MOMENT.get(id) || null; }
  function standaardScope() {
    return { velden: standaardVelden(), contract: { versie: 1, titel: 'RTG-lidmaatschaps- en reisovereenkomst', tekst: DEFAULT_CONTRACT, bijgewerkt: nu() } };
  }
  return { standaardVelden, standaardMoment, standaardScope };
};
