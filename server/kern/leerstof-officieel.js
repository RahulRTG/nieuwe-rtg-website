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

const UITGAVEN = [require('./leerstof-data/officieel-nl-po-rekenen.json')];

/* De status staat niet in de publicatie zelf en is apart nagekeken. Hij hangt aan
   EEN uitgave: een volgende erft hem niet en begint weer op onbekend. */
const JURIDISCH = {
  'nl-po-rekenen@slo-2026.7': { status: 'geldend', sinds: '2026-08', verplichtVanaf: '2031-08', bron: 'https://www.slo.nl/sectoren/po/kerndoelen/', nagekeken: '2026-12-28',
    waarom: 'Volgens SLO gelden deze kerndoelen sinds augustus 2026. Een school mag nog kiezen wanneer zij overgaat; vanaf augustus 2031 moet elke school ermee werken. De wettekst zelf is nog niet naast deze tekst gelegd.' }
};
const juridischVan = (u) => JURIDISCH[u.id] || { status: null, sinds: null, verplichtVanaf: null, bron: null,
  waarom: 'Van deze uitgave is nog niet nagekeken of zij geldt, en sinds wanneer.' };

const r = (rij) => rij.split(' ').map(x => 'rekenen.' + x);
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
    'd4b16fc2-8c8a-46ae-956c-d5cdfc6ff03d': r('g3.meten-lengte g4.klok-heel-half g4.kalender g4.geld g4.meten-inhoud g5.klok-minuten g5.tijdsduur g6.omtrek-opp g8.meten-metriek') // 33 eenheden en maten
  }
};

/* Kapot hoort luid te zijn, net als bij de leerlijn zelf (leerstof-fabric.js). */
for (const [id, doelen] of Object.entries(KOPPELING.doelen)) {
  if (!UITGAVEN.some(u => u.eisen.some(e => e.id === id))) throw new Error('officieel: koppeling met onbekende eis ' + id);
  for (const d of doelen) if (!Object.hasOwn(DOELEN, d)) throw new Error('officieel: eis ' + id + ' wijst naar onbekend leerdoel ' + d);
}

const uitgaveVoor = (trap, vak) => UITGAVEN.filter(u => u.trap === trap && u.vak === vak).at(-1) || null;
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

module.exports = { UITGAVEN, KOPPELING, juridischVan, uitgaveVoor, rtgDoelen, eisGrondslag, verschil };
