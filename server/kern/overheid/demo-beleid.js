/* Bestaande voorbeeldregels voor de overheidssimulatie.
   Deze catalogus is geen bron van actuele wetgeving.
   `__proto__: null`: een lijst kent alleen de woorden die erin staan. */
// inkomstenbelasting (demo, twee schijven; peiljaar volgt de klok)
const IB = { schijf: 75000, tarief1: 0.37, tarief2: 0.495, heffingskorting: 3070 };
// toeslagen: eenvoudige, aflopende bedragen op basis van (jaar)inkomen
const TOESLAGEN = {
  __proto__: null,
  zorgtoeslag: { label: 'Zorgtoeslag', max: 130, grens: 40000, af: 0.0032 },
  huurtoeslag: { label: 'Huurtoeslag', max: 380, grens: 34000, af: 0.011 },
  kindgebonden: { label: 'Kindgebonden budget', max: 290, grens: 45000, af: 0.0064 }
};
const UITKERINGEN = {
  __proto__: null, ww: 'WW-uitkering', bijstand: 'Bijstand (Participatiewet)',
  aow: 'AOW (ouderdomspensioen)', kinderbijslag: 'Kinderbijslag'
};
const RECHTSVORMEN = { __proto__: null, eenmanszaak: 'Eenmanszaak', vof: 'Vennootschap onder firma', bv: 'Besloten vennootschap (bv)', stichting: 'Stichting' };
const RIJBEWIJS_CATS = ['AM', 'A', 'B', 'BE', 'C', 'D'];
// provincie: subsidieregelingen (regionaal), met een maximumbijdrage
const SUBSIDIES = {
  __proto__: null,
  verduurzaming: { label: 'Verduurzaming woning', max: 4000 },
  natuur: { label: 'Natuur & landschap', max: 15000 },
  cultuur: { label: 'Cultuur & erfgoed', max: 8000 },
  innovatie: { label: 'MKB-innovatie', max: 25000 }
};
// waterschap: de jaarlijkse waterschapsbelasting en de meldingen aan het waterschap
const WATERHEFFINGEN = [
  { soort: 'Watersysteemheffing', basis: 120, spreiding: 180 },
  { soort: 'Zuiveringsheffing', basis: 160, spreiding: 90 }
];
const WATERMELD = { __proto__: null, verontreiniging: 'Verontreiniging/lozing', wateroverlast: 'Wateroverlast', kade: 'Kade/oever', beschoeiing: 'Beschoeiing/duiker' };
const WATER_STATUS = ['nieuw', 'in behandeling', 'opgelost', 'afgewezen'];

module.exports = { IB, TOESLAGEN, UITKERINGEN, RECHTSVORMEN, RIJBEWIJS_CATS, SUBSIDIES, WATERHEFFINGEN, WATERMELD, WATER_STATUS };
