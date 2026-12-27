/* DE CONTRACTEN VAN DE ONDERNEMING: de klok op het dagbeeld.

   HIER WORDT GEEN CONTRACTREGISTER GEBOUWD, en dat is het hele punt. RTG Werk OS
   heeft er al een (server/bedrijf/contract.js): soorten, tekenen met twee namen,
   opzeggen, en een klok die de laatste opzegdag UITREKENT in plaats van hem te
   laten overtypen. Dat is beter dan wat hier in een middag zou ontstaan, en een
   tweede register zou vooral betekenen dat een ondernemer straks twee lijsten
   heeft en niet weet welke telt (lat-regel 4).

   Wat er wel ontbrak, is de brug. De contractbibliotheek hangt aan een
   WERKRUIMTE (een eigen wereld met een eigen code en een eigen inlog), en een
   onderneming wist daar niets van. Een verzekering die stil afliep, stond dus
   in een systeem dat de ondernemer op zijn dagbeeld niet zag.

   DEZE MODULE LEEST, EN SCHRIJFT NIETS. Contracten aanmaken, tekenen en
   opzeggen blijft in het Werk OS, achter zijn eigen poort. Wat hier gebeurt is
   uitsluitend: welke contracten horen bij de werkruimte die deze onderneming
   heeft gekoppeld, wat zegt de klok erover, en wat moet er vandaag op het
   dagbeeld staan.

   GEEN WERKRUIMTE IS EEN EIGEN STAND, GEEN LEGE LIJST. Wie geen werkruimte
   heeft gekoppeld, heeft niet "nul contracten" -- hij heeft een register dat wij
   niet kunnen zien. Dat verschil hoort zichtbaar te zijn, anders leest een
   ontbrekende koppeling als "alles in orde". */
'use strict';

const KLOK = require('../../bedrijf/contractklok');
const BELEID = require('../../bedrijf/rollen-beleid');
const { ruimteOpen } = require('../../bedrijf/zaakketen');

/* WIE DE BRUG OVER MAG.

   Tot 22 december 2026 was een code genoeg: wie een bestaande werkruimtecode
   in het lichaam zette, kreeg de koppeling, en las daarna titel, wederpartij
   en einddatum van de contracten van een organisatie waar hij niets mee te
   maken had. Een proef met twee losse accounts liet dat zien. De eigendoms-
   controle van de routes (`mijn`) bewaakt de ONDERNEMING; de werkruimte aan de
   andere kant van de brug bewaakte niemand.

   De regel is nu dezelfde als in het Werk OS zelf (bedrijf/contract.js vraagt
   `werkPoort(..., 'recht')`): de eigenaar van de onderneming moet in die
   werkruimte een ACTIEF lid zijn dat aan zijn RTG-account is gekoppeld, met
   een rol die het recht `recht` draagt en waarvan het venster vandaag open
   staat. En de werkruimte moet open zijn: staat Werk OS dicht of is de tenant
   in bewaring, dan kan ook een medewerker er niet bij. De brug mag nooit ruimer
   zijn dan de poort waar hij omheen loopt. */
const RECHT = 'recht';

/* EEN ANTWOORD VOOR "BESTAAT NIET" EN "IS NIET VAN U". Twee verschillende
   antwoorden maken van deze deur een orakel: een code is zes tekens, dus wie
   mag raden en het verschil hoort, leest in een avond welke werkruimtes er
   bestaan. */
const GEEN_KOPPELING = { status: 404, error: 'Deze werkruimte bestaat niet, of uw RTG-account is er geen ' +
  'actief lid met het recht om contracten in te zien. Koppel in RTG Werk OS eerst uw account.' };

/* Binnen hoeveel dagen een naderende opzegdag op het dagbeeld komt. Ruim
   genoeg om nog iets te kunnen doen; een signaal op de dag zelf is geen
   signaal maar een mededeling. */
const WAARSCHUW_DAGEN = 30;

module.exports = ({ db }) => {

  const werkruimtes = () => (db.data.werkruimtes && typeof db.data.werkruimtes === 'object'
    ? db.data.werkruimtes : {});
  const ruimte = (code) => {
    const alle = werkruimtes();
    return Object.prototype.hasOwnProperty.call(alle, code) ? alle[code] : null;
  };
  const vandaagStr = (v) => v || new Date().toISOString().slice(0, 10);
  const magLezen = (w, o, dag) => !!BELEID.lidMetRecht(w, o && o.eigenaar, RECHT, dag) && ruimteOpen(db, w);

  /* De werkruimte koppelen. Hij moet bestaan -- een code uit het lichaam is
     geen bewijs dat er iets achter zit, en een koppeling naar het niets zou
     later als "geen contracten" lezen. En hij moet van de vrager zijn: zie
     `magLezen` hierboven. Loskoppelen mag altijd; dat geeft niets prijs. */
  function ondernemingWerkruimte(o, code, save, vandaag) {
    const c = String(code || '').trim().toUpperCase();
    if (!c) { delete o.werkruimte; save(); return { ok: true, werkruimte: null }; }
    if (!magLezen(ruimte(c), o, vandaagStr(vandaag))) return Object.assign({}, GEEN_KOPPELING);
    o.werkruimte = c;
    save();
    return { ok: true, werkruimte: c };
  }

  function contracten(o, vandaag) {
    if (!o) return null;
    if (!o.werkruimte) {
      return { ok: true, stand: 'geen-werkruimte', aantal: null, contracten: [],
        uitleg: 'De contractbibliotheek hoort bij een werkruimte van RTG Werk OS. Koppel er een waarin uw RTG-account lid is met de rol directie of jurist, dan zetten wij de klok van uw contracten op dit scherm.',
        /* Expliciet null en niet 0: wij weten het niet, en dat is iets anders
           dan "er zijn er geen". */
        let: 'Zonder koppeling weten wij niet of u contracten heeft; dit is geen bevestiging dat er niets loopt.' };
    }
    const w = ruimte(o.werkruimte);
    if (!w) {
      return { ok: true, stand: 'werkruimte-weg', aantal: null, contracten: [], werkruimte: o.werkruimte,
        uitleg: 'De gekoppelde werkruimte (' + o.werkruimte + ') bestaat niet meer.' };
    }
    const dagStr = vandaagStr(vandaag);
    /* BIJ ELKE LEZING OPNIEUW, en niet alleen bij het koppelen. Een koppeling
       is een aantekening van toen; het recht is van nu. Wie uit dienst is, zijn
       rol kwijt is of zijn account heeft losgemaakt, leest hier niets meer --
       en een koppeling van voor 22 december, toen een code volstond, is hiermee
       ook dicht. Niets uit de werkruimte gaat mee in dit antwoord. */
    if (!magLezen(w, o, dagStr)) {
      return { ok: true, stand: 'geen-toegang', aantal: null, contracten: [],
        werkruimte: o.werkruimte,
        uitleg: 'Werkruimte ' + o.werkruimte + ' is gesloten, of uw RTG-account is er geen actief lid met het recht om contracten ' +
          'in te zien. Koppel in RTG Werk OS uw account aan een lid met de rol directie of jurist.',
        let: 'Zonder dat recht weten wij niet of er contracten lopen; dit is geen bevestiging dat er niets loopt.' };
    }
    const rijen = Object.values(w.contracten || {}).map(c => Object.assign({
      id: c.id, titel: c.titel, wederpartij: c.wederpartij, soort: c.soort,
      status: c.status, eindigt: c.eindigt || null, stilzwijgend: !!c.stilzwijgend
    }, KLOK.klok(c, dagStr)));

    const actief = rijen.filter(r => r.status === 'actief');
    /* Drie soorten aandacht, en ze sluiten elkaar uit -- een contract staat in
       precies een emmer, zodat de tellingen naast elkaar te leggen zijn. */
    const opzegdagVoorbij = actief.filter(r =>
      r.dagenTotOpzegdag != null && r.dagenTotOpzegdag < 0 && r.dagenTotEinde >= 0);
    const binnenkortOpzeggen = actief.filter(r =>
      r.dagenTotOpzegdag != null && r.dagenTotOpzegdag >= 0 && r.dagenTotOpzegdag <= WAARSCHUW_DAGEN);
    const zonderEinddatum = rijen.filter(r => !r.eindigt);

    return {
      ok: true, stand: 'gekoppeld', werkruimte: o.werkruimte,
      aantal: rijen.length,
      contracten: rijen.sort((a, b) =>
        (a.dagenTotOpzegdag == null ? 99999 : a.dagenTotOpzegdag) -
        (b.dagenTotOpzegdag == null ? 99999 : b.dagenTotOpzegdag)).slice(0, 50),
      opzegdagVoorbij, binnenkortOpzeggen, zonderEinddatum: zonderEinddatum.length,
      verlopen: rijen.filter(r => r.stand === 'verlopen').length,
      let: 'Wat verlopen is blijft staan: bij een geschil is juist de oude tekst het bewijs. Aanmaken, tekenen en opzeggen gaat in RTG Werk OS.'
    };
  }

  return { CONTRACTEN_WAARSCHUW_DAGEN: WAARSCHUW_DAGEN, contracten, ondernemingWerkruimte };
};

/* De opvolgregels voor het dagbeeld. Twee, en in deze volgorde: een gemiste
   opzegdag is al gebeurd en kost een jaar; een naderende is nog te halen. */
function contractenOpvolging(c) {
  if (!c || c.stand !== 'gekoppeld') return [];
  const uit = [];
  if (c.opzegdagVoorbij.length) {
    const eerste = c.opzegdagVoorbij[0];
    uit.push({ id: 'opzegdag-voorbij', aantal: c.opzegdagVoorbij.length,
      kop: c.opzegdagVoorbij.length + ' contract' + (c.opzegdagVoorbij.length === 1 ? '' : 'en') +
        ' is de opzegdag voorbij',
      waarom: 'Dit verlengt stilzwijgend' + (eerste.titel ? ' (' + eerste.titel + ')' : '') +
        '. Opzeggen kan pas weer aan het eind van de nieuwe termijn.' });
  }
  if (c.binnenkortOpzeggen.length) {
    const eerste = c.binnenkortOpzeggen[0];
    uit.push({ id: 'opzegdag-nadert', aantal: c.binnenkortOpzeggen.length,
      kop: c.binnenkortOpzeggen.length + ' contract' + (c.binnenkortOpzeggen.length === 1 ? '' : 'en') +
        ' nadert de laatste opzegdag',
      waarom: (eerste.titel ? eerste.titel + ': nog ' : 'Nog ') + eerste.dagenTotOpzegdag +
        ' dagen om te beslissen. Daarna loopt hij door.' });
  }
  return uit;
}

module.exports.contractenOpvolging = contractenOpvolging;
module.exports.WAARSCHUW_DAGEN = WAARSCHUW_DAGEN;
