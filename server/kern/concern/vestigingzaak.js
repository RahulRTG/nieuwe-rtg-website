/* CONCERN (deelmodule): WELKE ZAAK HOORT NU BIJ DEZE VESTIGING?

   `vestiging.units` is een aantekening van toen: op de dag van het koppelen was
   de eigenaar van de entiteit beheerder van die zaak. Bevoegdheid is van nu.
   Dezelfde regel, en letterlijk dezelfde vraag, als bij een onderneming
   (../onderneming/zaakband.js) en bij een werkruimte (server/bedrijf/zaakketen.js).

   Tot 22 december 2026 stelde niemand die vraag hier. Wie als beheerder was
   weggehaald, las via zijn vestiging nog de namen en functies van het hele team
   (de inhaalslag in ./aanname.js), kon die mensen bij zijn eigen bedrijf in dienst
   verklaren, en kreeg iedereen die de zaak daarna aannam er vanzelf bij. De
   nieuwe beheerder kon de zaak intussen aan geen eigen vestiging hangen.

   EEN VERVALLEN KOPPELING ZWIJGT. Zij telt nergens mee, geeft geen voorrang en
   houdt de plek niet bezet. De eigenaar leest wel waarom, en kan haar losmaken.
   Is hij weer beheerder, dan staat alles er weer zonder opnieuw te koppelen.

   WAT ER AL STOND, BLIJFT. Een dienstverband bij zijn entiteit is een feit over
   een mens en een werkgever, en eindigt niet doordat die werkgever ergens
   beheerder af is.

   Wie `units` zelf leest in plaats van hier te vragen, laat
   test/concern-vestigingzaak.test.js zakken. Deze module bewaart en wijzigt niets. */
'use strict';

module.exports = ({ findSupplier, beheertZaak, entiteitVind, bak }) => {
  /* Dezelfde band als bij de onderneming: ontbreekt de vraag aan het
     personeelsregister, of is het antwoord geen echte ja, dan is het nee. */
  const band = require('../onderneming/zaakband')({ findSupplier, beheertZaak });
  const codeVan = (code) => String(code || '').toUpperCase();
  const hangt = (v, c) => !!v && (v.units || []).includes(c);

  /* Staat de koppeling NU? */
  function staat(v, code) {
    const c = codeVan(code), e = hangt(v, c) ? entiteitVind(v.entiteit) : null;
    return !!e && !!band.zaakVan({ supplierCode: c, eigenaar: e.eigenaar });
  }

  /* De zaak bestaat, hangt hier, en de koppeling staat niet meer: wat de eigenaar
     daarover leest. Anders null. Een zaak die niet meer BESTAAT is iets anders, en
     dat meldt de lezer zelf (`weg`). */
  function vervallen(v, code) {
    const c = codeVan(code), s = hangt(v, c) ? findSupplier(c) : null;
    if (!s || staat(v, c)) return null;
    const naam = s.name || 'deze zaak';
    const kort = 'U staat met dit account niet (meer) als beheerder bij ' + naam + '.';
    return { kort,
      uitleg: kort + ' Zij telt daarom niet mee op deze vestiging: u ziet haar mensen hier niet, en wie zij aanneemt komt ' +
        'niet bij u in dienst. Dienstverbanden die er al waren, blijven staan.',
      hoe: band.terug(naam) + ' Bent u er weg, maak de koppeling dan los.' };
  }

  /* De zaken die op deze vestiging meetellen, als code. */
  const zaken = (v) => ((v && v.units) || []).filter(c => !vervallen(v, c));

  /* Waar draait deze zaak? `behalve` slaat een vestiging over. */
  const vanUnit = (code, behalve) => Object.values(bak()).find(v => v.id !== behalve && staat(v, code)) || null;

  /* findSupplier voor wie het beeld van EEN vestiging opbouwt: een zaak die niet
     meetelt, is daar een bron die er niet is. */
  const bron = (v) => (code) => (vervallen(v, code) ? null : findSupplier(code));

  return { vervallen, zaken, vanUnit, bron };
};
