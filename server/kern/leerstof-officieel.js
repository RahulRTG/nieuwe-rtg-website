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
      gelegd (./leerstof-nakijk.js, via `nakijkStand`). Tot dan mag niemand hieruit lezen dat een school aan de wet voldoet.
   4. EEN UITGAVE WORDT NOOIT AANGEPAST. Een nieuwe publicatie is een nieuwe
      uitgave ernaast; een cijfer van vorig jaar blijft wijzen naar de eisen
      waartegen het is gegeven. De nieuwste staat achteraan. */
const { DOELEN } = require('./leerstof-bibliotheek');

const UITGAVEN = ['officieel-nl-po-rekenen', 'officieel-nl-po-rekenen-2026', 'officieel-nl-po-taal'].map(n => require('./leerstof-data/' + n + '.json'));

/* De status staat niet in de publicatie zelf en is apart nagekeken. Hij hangt aan
   EEN uitgave: een volgende erft hem niet en begint weer op onbekend. */
const SLO = 'https://www.slo.nl/sectoren/po/kerndoelen/';
const NIEUW = { status: 'geldend', sinds: '2026-08', verplichtVanaf: '2031-08', vervaltUiterlijk: null, bron: SLO, nagekeken: '2026-12-28',
  waarom: 'Volgens SLO staan deze kerndoelen sinds augustus 2026 in de wet. Een school kiest zelf wanneer zij overgaat; vanaf augustus 2031 moet elke school ermee werken. De wettekst zelf is nog niet naast deze tekst gelegd.' };
const JURIDISCH = {
  /* De open data van SLO is van 2026, maar bevat voor rekenen de reeks uit 2006
     (nagelopen tegen het kerndoelenboekje 2006). De datum van een publicatie is
     dus niet de datum van de eis. */
  'nl-po-rekenen@slo-2026.7': { status: 'overgang', sinds: '2006', verplichtVanaf: null, vervaltUiterlijk: '2031-08', bron: SLO, nagekeken: '2026-12-28',
    waarom: 'Let op: dit zijn de kerndoelen uit 2006. Sinds augustus 2026 staan er nieuwe voor rekenen in de wet (kerndoel 10 tot en met 18). Een school kiest zelf wanneer zij overgaat, uiterlijk in augustus 2031; tot dan kan zij deze reeks nog gebruiken.' },
  'nl-po-taal@slo-2026-07': NIEUW, 'nl-po-rekenen@slo-2026-07': NIEUW
};
const juridischVan = (u) => JURIDISCH[u.id] || { status: null, sinds: null, verplichtVanaf: null, vervaltUiterlijk: null, bron: null,
  waarom: 'Van deze uitgave is nog niet nagekeken of zij geldt, en sinds wanneer.' };

const { KOPPELING } = require('./leerstof-data/officieel-koppeling');

/* Kapot hoort luid te zijn, net als bij de leerlijn zelf (leerstof-fabric.js). */
for (const [id, doelen] of Object.entries(KOPPELING.doelen)) {
  if (!UITGAVEN.some(u => u.eisen.some(e => e.id === id))) throw new Error('officieel: koppeling met onbekende eis ' + id);
  for (const d of doelen) if (!Object.hasOwn(DOELEN, d)) throw new Error('officieel: eis ' + id + ' wijst naar onbekend leerdoel ' + d);
}

const uitgavenVoor = (trap, vak) => UITGAVEN.filter(u => u.trap === trap && u.vak === vak);
const uitgaveVoor = (trap, vak) => uitgavenVoor(trap, vak).at(-1) || null;
/* Een eis die iets van de SCHOOL vraagt en niet van een leerling. Dat staat in de
   tekst zelf; een les of toets kan hem niet afdekken. */
const voorSchool = (eis) => /^De school /.test(eis.tekst);
const rtgDoelen = (eis) => KOPPELING.doelen[eis.id] || null; // null: nog niemand keek ernaar

/* Waartegen is dit getoetst? Bevroren op het moment zelf: welke uitgave, welke
   eisen, en hoe zeker de koppeling toen was. Null als er geen officiele eis bij
   deze leerdoelen bekend is.

   Tot een school overgaat naar de kerndoelen van 2026 mag zij de oude reeks
   gebruiken, en RTG weet niet welke scholen dat zijn. Daarom staat de nieuwste
   voorop en de oudere er met naam bij in `ook`; kiezen zou gokken zijn. Gaat een
   toets over twee vakken, dan staat het tweede vak daar ook. */
function eisGrondslag(doelIds, nakijkStand) {
  const raak = UITGAVEN.slice().reverse().map(u => ({ uitgave: u.id,
    treffers: u.eisen.filter(e => (rtgDoelen(e) || []).some(d => doelIds.includes(d))) })).filter(x => x.treffers.length);
  if (!raak.length) return null;
  const nagekeken = !!nakijkStand && raak.every(x => x.treffers.every(e => nakijkStand('eis:' + e.id).stand === 'akkoord'));
  const uit = raak.map(x => ({ uitgave: x.uitgave, eisen: x.treffers.map(e => e.code) }));
  return Object.assign({}, uit[0], { koppeling: nagekeken ? 'nagekeken' : KOPPELING.stand }, uit.length > 1 ? { ook: uit.slice(1) } : {});
}

/* Wat verandert er tussen twee uitgaven? Op identiteit en niet op nummer: een
   hernummerde eis is dezelfde eis. */
function verschil(oud, nieuw) {
  const was = new Map(oud.eisen.map(e => [e.id, e])), nu = new Map(nieuw.eisen.map(e => [e.id, e]));
  return { van: oud.id, naar: nieuw.id,
    nieuw: nieuw.eisen.filter(e => !was.has(e.id)), vervallen: oud.eisen.filter(e => !nu.has(e.id)),
    gewijzigd: nieuw.eisen.filter(e => was.has(e.id) && was.get(e.id).tekst !== e.tekst) };
}

module.exports = { UITGAVEN, KOPPELING, juridischVan, uitgavenVoor, uitgaveVoor, rtgDoelen, voorSchool, eisGrondslag, verschil };
