/* ============================================================================
   IDEM-SLEUTELS -- DE LESRUIMTE VAN SCHOOL: vragenbank, invoer, meelezen,
   leerlijnen en bijlagen.

   Deel van ./idemsleutels.js. De contracten van dezelfde routes staan in
   ./mutatiecontracten-schoollesruimte.js.

   Een nieuwe vraag, les of leerlijn wil je niet dubbel. Een STAND zetten moet
   juist elke keer doorgaan: wie heen, terug en weer heen gaat, stuurt twee keer
   hetzelfde en bedoelt het beide keren.
   ========================================================================== */
'use strict';

const SLEUTELS = {
  'POST /api/foundation/school/vraag/bewaar': { zelfdeVerzoek: true, nietMet: 'vraagId' }, // nieuwe vragen; met vraagId werkt hij een vraag bij
  'POST /api/foundation/school/vraag/deel': { nietIdempotent: true,
    waarom: 'zet een vraag bij de klas of bij de school; delen, terughalen en weer delen moet elke keer doorgaan, en de tweede keer hetzelfde verplaatst niets' },
  'POST /api/foundation/school/module/meelees-vraag': { nietIdempotent: true, waarom: 'na een wijziging vraagt dezelfde leraar met dezelfde oproep opnieuw; staat de vraag nog open, dan verandert er niets' },
  'POST /api/foundation/school/module/meelees-oordeel': { nietIdempotent: true, waarom: 'gaat een les terug naar een eerdere tekst, dan is hetzelfde oordeel weer nieuw; de route zelf legt een geldend oordeel niet twee keer vast' },
  'POST /api/foundation/school/module/meelees-lijst': { leest: true },
  'POST /api/foundation/school/directie/meelezen': { nietIdempotent: true, waarom: 'een stand aan of uit; heen en terug moet elke keer doorgaan, en dezelfde stand geeft ongewijzigd' },
  'POST /api/foundation/school/leerlijn/zet': { zelfdeVerzoek: true, nietMet: 'leerlijnId' }, // naam, verplicht; met leerlijnId werkt hij bij
  'POST /api/foundation/school/leerlijn/les': { nietIdempotent: true, waarom: 'gaat een les terug naar een eerdere tekst, dan hoort dezelfde oproep opnieuw te werken; staat hij er al zo in, dan verandert er niets' },
  'POST /api/foundation/school/leerlijn/stand': { nietIdempotent: true, waarom: 'sluiten, openen en weer sluiten moet elke keer doorgaan; dezelfde stand geeft ongewijzigd' },
  'POST /api/foundation/school/leerlijn/start': { nietIdempotent: true, waarom: 'na het weghalen van een les zet dezelfde oproep hem terug; staat alles er al, dan verandert er niets' },
  'POST /api/foundation/school/leerlijn/lijst': { leest: true },
  'POST /api/foundation/school/leerlijn/open': { leest: true },
  'POST /api/foundation/school/leerlijn/klas': { leest: true },
  /* De startcheck. Een bewaard antwoord zou de eerste vraag van een vorige check
     teruggeven; het vraagnummer houdt een dubbele tik al tegen. */
  'POST /api/leerstof/peiling': { nietIdempotent: true, waarom: 'opnieuw beginnen mag altijd en vervangt de lopende check; er loopt er nooit meer dan een' },
  'POST /api/rtf/leerling/peiling': { nietIdempotent: true, waarom: 'opnieuw beginnen mag altijd en vervangt de lopende check; er loopt er nooit meer dan een' },
  'POST /api/leerstof/peiling-antwoord': { nietIdempotent: true, waarom: 'het vraagnummer weigert een tweede antwoord met 409; in een volgende check is dezelfde oproep een nieuw antwoord' },
  'POST /api/rtf/leerling/peiling-antwoord': { nietIdempotent: true, waarom: 'het vraagnummer weigert een tweede antwoord met 409; in een volgende check is dezelfde oproep een nieuw antwoord' },
  'POST /api/foundation/school/vraag/weg': { zelfdeVerzoek: true },        // op id, en een id komt nooit terug
  'POST /api/foundation/school/tekst/lijst': { leest: true },
  'POST /api/foundation/school/opdracht/reacties': { leest: true },
  'POST /api/foundation/school/opdracht/reacties-zet': { nietIdempotent: true, waarom: 'zet een stand: aan blijft aan, en de poort hoort elke keer te kijken' },
  'POST /api/foundation/school/opdracht/reactie-besluit': { nietIdempotent: true, waarom: 'zet een stand per reactie; hetzelfde besluit twee keer geeft dezelfde stand' },
  'POST /api/foundation/school/opdracht/reactie': { nietIdempotent: true, waarom: 'dezelfde tekst van hetzelfde kind komt er geen tweede keer bij' },
  'POST /api/foundation/school/opdracht/reactie-terug': { nietIdempotent: true, waarom: 'wat al weg is, blijft weg; de poort hoort elke keer te kijken' },
  'POST /api/foundation/school/ai-concept': { nietIdempotent: true, waarom: 'geeft een voorstel en bewaart niets; opnieuw vragen hoort een nieuw voorstel te geven' },
  'POST /api/foundation/school/vraag/lees': { nietIdempotent: true,
    waarom: 'geeft een voorstel en bewaart niets in de klas; alleen de virusscanner noteert elke keuring, en die hoort elke keer te kijken' },
  'POST /api/foundation/school/invoer/lees': { nietIdempotent: true,
    waarom: 'geeft een voorstel en bewaart niets in de klas; alleen de virusscanner noteert elke keuring, en die hoort elke keer te kijken' },
  'POST /api/foundation/school/module/kopieer': { zelfdeVerzoek: true },    // klas, bronklas en module, alle drie verplicht
  /* Bijlagen bij een opdracht (28 december 2026). De route herkent een
     herhaling zelf; een bewaard antwoord zou een foto noemen die intussen weg is. */
  'POST /api/foundation/school/opdracht/bijlage/kies': { nietIdempotent: true,
    waarom: 'de route herkent dezelfde foto aan de inhoud en geeft dan dezelfde bijlage terug, zolang die er nog is' },
  'POST /api/foundation/school/opdracht/bijlage/weg': { nietIdempotent: true, waarom: 'zet een stand: weg blijft weg, en de poort hoort elke keer te kijken' },
  'POST /api/foundation/school/opdracht/feedback-opname': { nietIdempotent: true, waarom: 'dezelfde opname wordt herkend aan zijn inhoud, en het bestand staat buiten de database' },
  'POST /api/foundation/school/module/casus': { nietIdempotent: true, waarom: 'de server houdt geen stand bij: dezelfde weg geeft hetzelfde antwoord, en uitgespeeld blijft uitgespeeld' },
  'POST /api/foundation/school/opdracht/bijlage/wis': { nietIdempotent: true, waarom: 'zet een stand: weg blijft weg, en de poort hoort elke keer te kijken' },
  'POST /api/foundation/school/directie/bijlagetermijn': { nietIdempotent: true, waarom: 'zet een stand, en telt elke keer opnieuw hoeveel bijlagen er dan verdwijnen' },
  'POST /api/foundation/school/opdracht/bijlage/toon': { leest: true },
  'POST /api/foundation/school/opdracht/bijlage/lees': { leest: true },
  /* Het oefenbedrijf (29 december 2026). De week en de lening herkennen een
     tweede tik zelf; een bewaard antwoord zou een oude kas laten zien. */
  'POST /api/foundation/school/oefenbedrijf/lijst': { leest: true },
  'POST /api/foundation/school/oefenbedrijf/bedrijf': { leest: true },
  'POST /api/foundation/school/oefenbedrijf/mijn': { leest: true },
  'POST /api/foundation/school/oefenbedrijf/maak': { zelfdeVerzoek: true },
  'POST /api/foundation/school/oefenbedrijf/stel': { nietIdempotent: true, waarom: 'zet een stand: openen, sluiten en weer openen hoort elke keer door te gaan' },
  'POST /api/foundation/school/oefenbedrijf/leen': { nietIdempotent: true, waarom: 'alleen een bedrijf dat stilstaat kan lenen; na de eerste keer staat het niet meer stil en volgt 409' },
  'POST /api/foundation/school/oefenbedrijf/weg': { nietIdempotent: true, waarom: 'wat weg is, blijft weg; de poort hoort elke keer te kijken' },
  'POST /api/foundation/school/oefenbedrijf/begin': { nietIdempotent: true, waarom: 'een leerling heeft een bedrijf per oefening; de tweede keer krijgt hij hetzelfde bedrijf terug' },
  'POST /api/foundation/school/oefenbedrijf/week': { nietIdempotent: true, waarom: 'het weeknummer houdt een dubbele tik tegen; dezelfde keuzes geven de gespeelde week terug' },
  'POST /api/foundation/school/oefenbedrijf/reken': { nietIdempotent: true, waarom: 'opnieuw rekenen na een fout moet kunnen; een week die klopt, blijft kloppen' },
  'POST /api/foundation/school/oefenbedrijf/terugblik': { nietIdempotent: true, waarom: 'schrijft de tekst die er staat; dezelfde tekst twee keer is dezelfde stand' },
  'POST /api/foundation/school/watals': { leest: true }
};

module.exports = { SLEUTELS };
