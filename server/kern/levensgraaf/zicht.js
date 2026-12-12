/* Het zichtcontract van de levensgraaf. Begrenst
   knopen en kanten per kijkkring; kent geen opslag of domeinbronnen. */
'use strict';

/* Wie mag het zien. Oplopend: wat de bureau-kant mag zien mag de Rechterhand
   ook, wat de Rechterhand mag zien mag het lid altijd. */
const KRING = { lid: 0, rechterhand: 1, kantoor: 2 };

/* De graaf zoals EEN BEPAALDE KRING hem mag zien. Dit is de poort waar de
   privacy-belofte van CLAUDE.md hard wordt: het concierge-bureau werkt op
   codenamen en krijgt nooit de gezondheids- of nalatenschapsknopen te zien,
   ook niet als een verzoek daarnaar verwijst.

   Let op de richting van de vergelijking. `deel` zegt hoe VER iets mag reizen;
   `kring` zegt hoe ver de kijker staat. Zichtbaar is: kring <= deel. */
function voorKring(g, kring) {
  /* EEN ONBEKENDE KRINGNAAM VALT NAAR DE VERSTE KIJKER, en niet naar de
     dichtstbijzijnde. Hier stond `KRING.lid`, en dat is op een poort de
     verkeerde richting: een typefout of een hernoemde kring gaf dan het beeld
     van het LID zelf -- inclusief alles wat BESLOTEN is en dus juist nooit weg
     mag (gezondheid, nalatenschap, en sinds HDI.md par. 7 regel 7 ook uw
     toestemmingen, waar de naam van de ontvanger in staat).

     Vandaag is er geen aanroeper die iets onbekends doorgeeft -- de enige die
     een kring meegeeft is routes/member/bureau.js, met 'lid'. Dit is dus geen
     reparatie van een lek maar het omzetten van de terugval, vóór er een
     tweede aanroeper bijkomt. Een typefout levert nu een LEGE graaf op, en dat
     valt op; het omgekeerde valt niet op. */
  const mag = KRING[kring] === undefined ? KRING.kantoor : KRING[kring];
  const knopen = g.knopen.filter(k => mag <= KRING[k.deel]);
  const zichtbaar = new Set(knopen.map(k => k.id));
  return {
    knopen,
    kanten: g.kanten.filter(e => zichtbaar.has(e.van) && zichtbaar.has(e.naar)),
    stuk: g.stuk, afgekapt: g.afgekapt,
    verborgen: g.knopen.length - knopen.length
  };
}

module.exports = { KRING, voorKring };
