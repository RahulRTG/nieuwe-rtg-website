/* RTG School: het lesprogramma naast de officiele eisen (leerstof-officieel.js).

   Per eis staat er apart wat er WEL is en wat er MIST. Er komt met opzet geen
   percentage uit: "94% rekenen" telt een les, een toets en een ongecontroleerde
   koppeling bij elkaar op en ziet er dan uit als naleving. Hier staat hoeveel
   eisen welke stand hebben, en bij elk gat om welk leerdoel het gaat.

   Dit leest lesprogramma's en geen leerlingen. */
const { DOELEN } = require('./leerstof-bibliotheek');
const { jaarlijst, activiteiten } = require('./leerplan');
const { oefenbaar } = require('./leerstof-fabric');
const { overstapNaar } = require('./leerplan-overstap');
const { KOPPELING, juridischVan, uitgavenVoor, rtgDoelen, voorSchool, verschil } = require('./leerstof-officieel');

/* Wat alleen een mens kan vaststellen. Het staat in elk antwoord, zodat een
   lijst zonder gaten niet als een goedkeuring leest. */
const NIET_BEKEKEN = 'of de koppeling tussen eis en leerdoel klopt (nog niet overal door een vakspecialist bekeken)';
const NIET_VASTGESTELD = ['of een toets de eis inhoudelijk goed meet', 'of het lesmateriaal vakinhoudelijk juist en actueel is',
  'of leerlingen het beheersen', 'of de school aan de wet voldoet'];

/* `klassen` is een klas of de hele school; `dag` bepaalt of een gebruiksrecht
   nog loopt. Een klas hoeft alleen te geven wat in haar eigen jaar hoort. */
const VAKKEN = ['taal', 'rekenen'];
/* `keuze` is het vak en eventueel welke uitgave: een school die nog niet over is
   naar de reeks van 2026 kijkt naar de oude. Onbekend valt terug op de nieuwste.
   `nakijkStand` geeft het oordeel van vakspecialisten. Een afgekeurde koppeling is
   nooit "aangeboden", en een afgekeurde les van RTG telt niet als les. */
const OPEN = () => ({ stand: 'open', op: null, redenen: [] });
function officieel(klassen, dag, uitgave, keuze, nakijkStand = OPEN) {
  const wil = keuze || {}, reeks = uitgavenVoor('po', VAKKEN.includes(wil.vak) ? wil.vak : 'rekenen');
  const u = uitgave || reeks.find(x => x.id === wil.uitgave) || reeks.at(-1);
  const jaren = new Set(klassen.flatMap(k => jaarlijst(k.fase) || []));
  if (!u || !u.eisen.some(e => (rtgDoelen(e) || []).some(d => jaren.has(d))))
    return { error: 'Voor deze klas staan er nog geen officiële eisen in RTG. Nu alleen Nederlands en rekenen en wiskunde in het basisonderwijs.' };

  const per = {}, vervallen = [];
  const bij = (d) => (per[d] = per[d] || { rtg: 0, docent: 0, extern: 0, opdracht: 0, toets: 0 });
  for (const k of klassen) for (const a of activiteiten(k, dag)) {
    if (a.vervallen) { vervallen.push({ titel: a.titel, onderdeel: a.onderdeel, doel: DOELEN[a.doelen[0]].naam, waarom: a.vervallen }); continue; }
    if (a.zichtbaar) for (const d of a.doelen) bij(d)[a.soort === 'les' ? a.maker : a.soort]++;
  }
  const eisen = u.eisen.map(e => {
    const alle = rtgDoelen(e), hier = (alle || []).filter(d => jaren.has(d));
    const doelen = hier.map(id => {
      const t = Object.assign({}, bij(id)), mist = [], nagekeken = nakijkStand('doel:' + id);
      if (nagekeken.stand === 'afgekeurd') t.rtg = 0;
      if (!(t.rtg + t.docent + t.extern)) mist.push('les');
      if (!oefenbaar(DOELEN[id])) { if (!t.opdracht) mist.push('opdracht'); } else {
        if (!t.opdracht) mist.push('oefening');
        if (!t.toets) mist.push('toets');
      }
      return { id, naam: DOELEN[id].naam, metOpdracht: !oefenbaar(DOELEN[id]), materiaal: { rtg: t.rtg, docent: t.docent, extern: t.extern }, nagekeken, mist };
    });
    const nagekeken = nakijkStand('eis:' + e.id);
    const mist = (x) => doelen.some(d => d.mist.includes(x));
    const stand = !alle ? 'niet-bekeken' : voorSchool(e) ? 'voor-school' : !alle.length ? 'geen-leerdoel' : !hier.length ? 'ander-jaar'
      : nagekeken.stand === 'afgekeurd' ? 'koppeling-afgekeurd' : mist('les') ? 'les-ontbreekt' : mist('toets') ? 'toets-ontbreekt'
      : mist('opdracht') ? 'opdracht-ontbreekt' : mist('oefening') ? 'oefening-ontbreekt' : 'aangeboden';
    return { id: e.id, code: e.code, kort: e.kort, tekst: e.tekst, gaatOm: e.gaatOm || [], domein: e.domein, stand, nagekeken, doelen };
  });
  // kijkt u naar de oude reeks, dan staat erbij wat overgaan naar de nieuwste vraagt
  const nieuwste = reeks.at(-1), overstap = uitgave || u === nieuwste ? null
    : overstapNaar(klassen, dag, u, nieuwste, officieel(klassen, dag, nieuwste, wil, nakijkStand));
  const telling = {}, akkoord = eisen.filter(e => e.nagekeken.stand === 'akkoord').length, alles = akkoord === eisen.length;
  for (const e of eisen) telling[e.stand] = (telling[e.stand] || 0) + 1;
  return { vak: u.vak, vakken: VAKKEN, uitgaven: reeks.map(x => ({ id: x.id, jaar: String(juridischVan(x).sinds || '').slice(0, 4) })), uitgave: { id: u.id, naam: u.naam, uitgever: u.uitgever, bron: u.bron, vastlegging: u.vastlegging, gepubliceerd: u.gepubliceerd },
    juridisch: juridischVan(u), koppeling: { stand: alles ? 'nagekeken' : KOPPELING.stand, door: alles ? 'vakspecialisten' : KOPPELING.door, op: KOPPELING.op, akkoord, van: eisen.length },
    telling, eisen, vervallen, overstap, nietVastgesteld: (alles ? [] : [NIET_BEKEKEN]).concat(NIET_VASTGESTELD) };
}

/* Een nieuwe uitgave: welke activiteiten moet een mens nakijken? Een nieuwe eis
   raakt nog niets; die staat er apart bij, want dat is juist het gat. */
function uitgaveRaakt(klassen, oud, nieuw, dag) {
  const v = verschil(oud, nieuw), stukken = [];
  for (const e of v.gewijzigd.concat(v.vervallen)) {
    const doelen = rtgDoelen(e) || [];
    for (const k of klassen) for (const a of activiteiten(k, dag))
      if (a.doelen.some(d => doelen.includes(d))) stukken.push({ eis: e.code, soort: a.soort, id: a.id, titel: a.titel });
  }
  return { van: v.van, naar: v.naar, nieuw: v.nieuw.map(e => e.code), gewijzigd: v.gewijzigd.map(e => e.code),
    vervallen: v.vervallen.map(e => e.code), nakijken: stukken };
}

module.exports = { officieel, uitgaveRaakt, NIET_VASTGESTELD };
