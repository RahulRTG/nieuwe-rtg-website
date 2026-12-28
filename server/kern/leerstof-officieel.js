/* RTG School, de Learning Fabric: de OFFICIELE eisen, naast onze leerdoelen.

   Een kerndoel is geen RTG-leerdoel. Het ene stelt de overheid vast, het andere
   bedenken wij; wie ze op een hoop gooit, laat onze eigen indeling eruitzien als
   een wettelijke eis. Daarom staan ze apart en ligt er een KOPPELING tussen.

   1. DE TEKST KOMT UIT DE BRON, letterlijk (scripts/officieel-bron.js). Er wordt
      niets samengevat of aangevuld.
   2. WAT WIJ NIET HEBBEN NAGEKEKEN, WETEN WIJ NIET. De publicatie noemt geen
      wettelijke status. Die staat er apart bij, met de pagina waar hij vandaan
      komt; is er niets nagekeken, dan staat hij op null en nooit op "geldend".
   3. EEN KOPPELING IS EEN VOORSTEL tot een vakspecialist hem naast de bron heeft
      gelegd. Tot dan mag niemand hieruit lezen dat een school aan de wet voldoet.
   4. EEN UITGAVE WORDT NOOIT AANGEPAST. Een nieuwe publicatie is een nieuwe
      uitgave ernaast; een cijfer van vorig jaar blijft wijzen naar de eisen
      waartegen het is gegeven. De nieuwste staat achteraan. */
const { DOELEN } = require('./leerstof-bibliotheek');

const UITGAVEN = [require('./leerstof-data/officieel-nl-po-rekenen.json'), require('./leerstof-data/officieel-nl-po-taal.json')];

/* De status staat niet in de publicatie zelf en is apart nagekeken. Hij hangt aan
   EEN uitgave: een volgende erft hem niet en begint weer op onbekend. */
const SLO = 'https://www.slo.nl/sectoren/po/kerndoelen/';
const JURIDISCH = {
  /* De open data van SLO is van 2026, maar bevat voor rekenen de reeks uit 2006
     (nagelopen tegen het kerndoelenboekje 2006). De datum van een publicatie is
     dus niet de datum van de eis. */
  'nl-po-rekenen@slo-2026.7': { status: 'overgang', sinds: '2006', verplichtVanaf: null, vervaltUiterlijk: '2031-08', bron: SLO, nagekeken: '2026-12-28',
    waarom: 'Let op: dit zijn de kerndoelen uit 2006. Sinds augustus 2026 staan er nieuwe voor rekenen in de wet (kerndoel 10 tot en met 18); die zitten nog niet in RTG. Een school kiest zelf wanneer zij overgaat, uiterlijk in augustus 2031.' },
  'nl-po-taal@slo-2026-07': { status: 'geldend', sinds: '2026-08', verplichtVanaf: '2031-08', vervaltUiterlijk: null, bron: SLO, nagekeken: '2026-12-28',
    waarom: 'Volgens SLO staan deze kerndoelen sinds augustus 2026 in de wet. Een school kiest zelf wanneer zij overgaat; vanaf augustus 2031 moet elke school ermee werken. De wettekst zelf is nog niet naast deze tekst gelegd.' }
};
const juridischVan = (u) => JURIDISCH[u.id] || { status: null, sinds: null, verplichtVanaf: null, vervaltUiterlijk: null, bron: null,
  waarom: 'Van deze uitgave is nog niet nagekeken of zij geldt, en sinds wanneer.' };

const r = (rij) => rij.split(' ').map(x => 'rekenen.' + x);
const t = (nr, rij) => ['slo-po-2026-07:' + nr, rij ? rij.split(' ').map(x => 'taal.' + x) : []];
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
      t('8A', 'g5.leesvoorkeur'), t('8B', 'g8.boek-en-jij'), t('9A', 'g5.verhaal'), t('9B', 'g1.rijmen g6.genres')
    ])
  }
};

/* Kapot hoort luid te zijn, net als bij de leerlijn zelf (leerstof-fabric.js). */
for (const [id, doelen] of Object.entries(KOPPELING.doelen)) {
  if (!UITGAVEN.some(u => u.eisen.some(e => e.id === id))) throw new Error('officieel: koppeling met onbekende eis ' + id);
  for (const d of doelen) if (!Object.hasOwn(DOELEN, d)) throw new Error('officieel: eis ' + id + ' wijst naar onbekend leerdoel ' + d);
}

const uitgaveVoor = (trap, vak) => UITGAVEN.filter(u => u.trap === trap && u.vak === vak).at(-1) || null;
/* Een eis die iets van de SCHOOL vraagt en niet van een leerling. Dat staat in de
   tekst zelf; een les of toets kan hem niet afdekken. */
const voorSchool = (eis) => /^De school /.test(eis.tekst);
const rtgDoelen = (eis) => KOPPELING.doelen[eis.id] || null; // null: nog niemand keek ernaar

/* Waartegen is dit getoetst? Bevroren op het moment zelf: welke uitgave, welke
   eisen, en hoe zeker de koppeling toen was. Null als er geen officiele eis bij
   deze leerdoelen bekend is. */
function eisGrondslag(doelIds) {
  for (const u of UITGAVEN.slice().reverse()) {
    const eisen = u.eisen.filter(e => (rtgDoelen(e) || []).some(d => doelIds.includes(d))).map(e => e.code);
    if (eisen.length) return { uitgave: u.id, eisen, koppeling: KOPPELING.stand };
  }
  return null;
}

/* Wat verandert er tussen twee uitgaven? Op identiteit en niet op nummer: een
   hernummerde eis is dezelfde eis. */
function verschil(oud, nieuw) {
  const was = new Map(oud.eisen.map(e => [e.id, e])), nu = new Map(nieuw.eisen.map(e => [e.id, e]));
  return { van: oud.id, naar: nieuw.id,
    nieuw: nieuw.eisen.filter(e => !was.has(e.id)), vervallen: oud.eisen.filter(e => !nu.has(e.id)),
    gewijzigd: nieuw.eisen.filter(e => was.has(e.id) && was.get(e.id).tekst !== e.tekst) };
}

module.exports = { UITGAVEN, KOPPELING, juridischVan, uitgaveVoor, rtgDoelen, voorSchool, eisGrondslag, verschil };
