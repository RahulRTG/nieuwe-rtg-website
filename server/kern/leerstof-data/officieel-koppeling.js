/* RTG School: welke van onze leerdoelen horen bij welke officiele eis. Een
   voorstel van RTG; wat dat waard is staat in ../leerstof-officieel.js, die deze
   lijst ook nakijkt op onbekende namen. */
const r = (rij) => rij.split(' ').map(x => 'rekenen.' + x);
const nieuw = (vak) => (nr, rij) => ['slo-po-2026-07:' + nr, rij ? rij.split(' ').map(x => vak + '.' + x) : []];
const t = nieuw('taal'), n = nieuw('rekenen');
/* Eis -> onze leerdoelen, op de vaste identiteit uit de bron. Een lege lijst is
   ook een uitspraak: hier heeft RTG geen leerdoel voor. */
const KOPPELING = {
  stand: 'voorstel', door: 'RTG, zonder vakspecialist', op: '2026-12-28',
  doelen: {
    'ca8a7c55-b038-4eb7-ab26-e87fa58bced0': r('g6.wiskundetaal'), // 23 wiskundetaal
    '7efa59c6-b263-42c3-9199-bf818c6a1b4b': r('g8.verhoudingen-procent'), // 24 problemen oplossen
    'b24b831e-ba83-4118-91d3-00ec1bc13650': r('g8.schatten g8.grote-bewerkingen'), // 25 aanpak beoordelen
    '1ed1e736-c541-4b47-9061-34117d70c859': r('g1.tellen-tot-10 g1.terugtellen g1.meer-minder g2.tellen-tot-20 g2.getalrij g3.splitsen g3.getallen-tot-100 g5.getallen-tot-1000 g6.breuken-benoemen g6.breuken-vergelijken g6.kommagetallen g6.grote-getallen g7.procenten g7.verhoudingen g8.procenten-komma-breuk'), // 26 structuur
    'c2bfba34-1ca1-4560-9131-67cd068f9713': r('g2.erbij-eraf-5 g2.erbij-eraf-10 g3.optellen-tot-20 g3.aftrekken-tot-20 g4.optellen-tot-100 g4.tafels-1-5-10 g5.tafels-tot-10 g5.delen'), // 27 basisbewerkingen
    'ff515534-6ed1-45cb-9767-ee4a70119b19': r('g5.afronden g8.schatten'), // 28 schattend
    '1ef4dfbf-1810-4fc5-94ef-d455fdcf3661': r('g3.dubbel-helft g8.grote-bewerkingen'), // 29 handig
    '93556d3a-c7d0-4a49-a692-6fddf17f9aa5': r('g7.schriftelijk-rekenen'), // 30 schriftelijke standaardprocedures
    'a40c6b0a-cb46-4fc3-b42d-23a4457ab21e': r('g7.rekenmachine'), // 31 rekenmachine
    '9ed074c3-29f2-475b-bbe3-aaca1b78077b': r('g1.vormen g6.schaal'), // 32 meetkunde
    'd4b16fc2-8c8a-46ae-956c-d5cdfc6ff03d': r('g3.meten-lengte g4.klok-heel-half g4.kalender g4.geld g4.meten-inhoud g5.klok-minuten g5.tijdsduur g6.omtrek-opp g8.meten-metriek'), // 33 eenheden en maten
    ...Object.fromEntries([
      t('1A'), t('1B'), // wat de school doet; daar hoort geen leerdoel van een leerling bij
      t('2A', 'g1.letters-horen g2.hakken-plakken g2.eerste-woorden g4.woordenschat g5.tegenstellingen g6.begrijpend-lezen g7.signaalwoorden g7.begrijpend-verwijzen'), // teksten begrijpen
      t('2B', 'g7.feit-mening'), t('2C', 'g8.bronnen'),
      t('3A', 'g5.tekst-schrijven g8.formeel'), t('3B', 'g4.verhaal-maken'), t('3C', 'g7.samenvatten'), // schrijven en spreken
      t('4A', 'g6.gesprek'), t('4B', 'g7.overleg'), t('5A', 'g6.terugkijken'),
      t('6A', 'g3.meervoud g4.woordsoorten g5.klankgroepen g6.verkleinwoorden g6.zinsdelen g8.samenstellingen'), // taal als systeem
      t('6B', 'g1.alfabet-start g2.lidwoorden g3.mkm-woorden g3.tweeklanken g3.hoofdletter-punt g4.sch-ng-nk g4.aai-ooi-oei g5.open-gesloten g5.eind-d-t g6.cht-ch g7.ww-tt g7.leestekens g8.ww-vt g8.voltooid-dw g8.samenstellingen'), // spelling, formulering, interpunctie
      t('7A', 'g6.mijn-taal'), t('7B', 'g7.taalvariatie'),
      t('8A', 'g5.leesvoorkeur'), t('8B', 'g8.boek-en-jij'), t('9A', 'g5.verhaal'), t('9B', 'g1.rijmen g6.genres'),

      // rekenen en wiskunde, de reeks van 2026
      n('10A', 'g1.tellen-tot-10 g1.terugtellen g1.meer-minder g2.tellen-tot-20 g2.erbij-eraf-5 g2.erbij-eraf-10 g2.getalrij g3.splitsen g3.optellen-tot-20 g3.aftrekken-tot-20 g3.dubbel-helft g3.getallen-tot-100 g4.optellen-tot-100 g4.tafels-1-5-10 g5.tafels-tot-10 g5.delen g5.delen-met-rest g5.getallen-tot-1000 g5.afronden g6.kommagetallen g6.grote-getallen g7.negatieve-getallen g7.schriftelijk-rekenen g7.rekenmachine g8.grote-bewerkingen g8.schatten'), // getallen en bewerkingen
      n('10B', 'g6.breuken-benoemen g6.breuken-vergelijken g7.breuken-rekenen g8.procenten-komma-breuk'),
      n('10C', 'g6.schaal g7.procenten g7.verhoudingen g8.procenten-komma-breuk g8.verhoudingen-procent'),
      n('11A', 'g3.meten-lengte g4.klok-heel-half g4.kalender g4.geld g4.meten-inhoud g5.klok-minuten g5.tijdsduur g6.omtrek-opp g8.meten-metriek g8.snelheid-geheugen'), // grootheden
      n('12A', 'g7.gemiddelde g7.tabel-grafiek g8.onderzoek'), n('13A', 'g5.patronen'), // data, patronen
      n('14A', 'g1.vormen g5.bouwen g6.ruimte g6.schaal'), // meetkunde
      n('15A', 'g7.puzzel'), n('15B', 'g7.modellen'), n('15C', 'g6.algoritmes g7.stappenplan'), // denken en aanpakken
      n('16A', 'g6.wiskundetaal g6.laat-zien'), n('16B', 'g3.meten-lengte g4.meten-inhoud g6.meetinstrumenten g7.rekenmachine'),
      n('17A'), n('18A', 'g4.geld g8.verhoudingen-procent g8.grafiek-nieuws'), n('18B') // 17A en 18B doet de school
    ])
  }
};

module.exports = { KOPPELING };
