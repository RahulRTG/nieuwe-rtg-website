'use strict';
const vorm = require('./audit-vorm');
/* EEN TOEVOEGING IN DE BUNDEL KOPIEERT HET JOURNAAL NIET.

   Het voorlopige beeld van een append werd gebouwd door de HELE projectie
   door de lijstproxy te lezen ([...rijen]): elke rij een proxy-get, elke
   gesloten pagina van 128 rijen opnieuw ontpakt (inflateRawSync + JSON.parse)
   zodra hij buiten de cache van vier pagina's viel. Bij een handelingLog van
   een paar duizend regels is dat tientallen pagina's per toevoeging, en elke
   kritieke schrijfhandeling doet er minstens een. Gemeten in De Beproeving van
   18 oktober 2026: 12,6 s van de 410 s wandklok zat in deze functie, 7,4 s
   daarvan in het ontpakken van pagina's -- synchroon, op de lus, midden in
   het verzoek.

   Het beeld na de toevoeging is dezelfde projectie als voor, plus een rij in
   de staart. Precies dat is wat projectie.volgende() al doet voor leesBinnen():
   de gesloten pagina's worden gedeeld, alleen de staart krijgt de nieuwe rij,
   en de retentie (spec.max) loopt via hetzelfde minimum. De kop (voor
   op.maak) wordt vanaf de nieuwste kant gezocht in plaats van na een volledige
   kopie en omkering: dezelfde rij, zonder de rest te lezen. De rij zelf komt
   als JSON-tekst in de staart, zoals een gecommitte rij -- pasToe() bewaart
   hem via vorm.kopie() toch al als JSON-kopie.

   Wat hetzelfde blijft: view() binnen de bundel toont de nieuwe rij op dezelfde
   plek, een tweede append in dezelfde bundel ziet de eerste als kop, een
   rewrite werkt op een echte kopie, en na de commit wist naCommit() het
   voorlopige beeld. Wanneer er geen snapshot naast het basisbeeld staat (een
   append na een rewrite in dezelfde bundel, of een rij die niet als JSON kan),
   loopt de oude volledige kopie zoals voorheen.

   WAAROM DE BUNDEL HIER WOONT EN NIET IN audit-sqlite.js: de rijopslag kent
   alleen gecommitte rijen (open, leesBinnen, pasToe). Het voorlopige beeld
   binnen een doos -- auditOps, auditViews, de snelle toevoeging en de
   volledige kopie als terugval -- is een eigen begrip dat pas na de commit
   (naCommit) met de opslag samenkomt. stage() staat daarom hier, naast zijn
   snelle pad.

   OP WELK BEELD DE SNELLE TOEVOEGING BOUWT: dat van de lezing die de bundel
   ziet (basis), uit de herkomst van ./audit-stukken.js, en niet uit de doos
   of de cache. Heeft die lezing geen herkomst (een volledige kopie, of een
   lezing van elders), dan de volledige kopie. */
/* ZONDER push OF unshift. Een index-setter ERBIJ op Array.prototype kreeg met
   push de op of de nieuwe rij, en met unshift de oudste rij: hij kon er een
   andere voor in de plaats leggen. De op komt er nu met defineProperty bij;
   het voorlopige beeld van de volledige kopie is een nieuwe lijst. */
const erbij = (l, v) => { Object.defineProperty(l, l.length, { __proto__: null, value: v, writable: true, enumerable: true, configurable: true }); };
module.exports = ({ projectie, view, publiceerResultaat }) => {
  // Het nummer op plek i, oudste eerst. Waar het beeld in zijn eerste pagina
  // begint, zegt de projectie; een beeld van elders weigert zij.
  function nrOpIndex(beeld, i) {
    i += projectie.beginVan(beeld);
    for (const p of beeld.paginas) { if (i < p.nummers.length) return p.nummers[i]; i -= p.nummers.length; }
    return beeld.staart && i < beeld.staart.nummers.length ? beeld.staart.nummers[i] : null;
  }
  function stageAppend(doos, op, basis) {
    const beeld = projectie.van(basis)?.beeld;
    if (!beeld) return null;
    const spec = vorm.eis(op.naam), rijenBasis = vorm.rijen(op.naam, basis), n = rijenBasis.length;
    let top = null;
    if (spec.omgekeerd) { for (let i = 0; i < n; i++) { const r = rijenBasis[i]; if (!op.kopTest || op.kopTest(r)) { top = r; break; } } }
    else { for (let i = n - 1; i >= 0; i--) { const r = rijenBasis[i]; if (!op.kopTest || op.kopTest(r)) { top = r; break; } } }
    const totaalBasis = vorm.totaal(op.naam, basis);
    const resultaat = op.maak(top || null, totaalBasis);
    if (resultaat && typeof resultaat.then === 'function') throw new Error('Auditbewerker moet synchroon zijn.');
    let tekst;
    try { tekst = JSON.stringify(resultaat); } catch (e) { tekst = undefined; }
    if (typeof tekst !== 'string') return null;
    const laatste = beeld.staart ? beeld.staart.nummers.at(-1)
      : (beeld.paginas.length ? beeld.paginas.at(-1).nummers.at(-1) : 0);
    const nr = laatste + 1;
    const teVeel = beeld.lengte + 1 - spec.max;
    const minimum = teVeel > 0 ? (teVeel > beeld.lengte ? nr : nrOpIndex(beeld, teVeel))
      : (beeld.lengte ? nrOpIndex(beeld, 0) : nr);
    const beeldNieuw = projectie.volgende(beeld, [{ nr, tekst }], minimum);
    const waarde = vorm.pak(op.naam, projectie.lijst(beeldNieuw, spec.omgekeerd), totaalBasis + 1, vorm.extra(op.naam, basis));
    return { waarde, resultaat, beeld: beeldNieuw };
  }
  /* LOS GEWIKKELD. De snelle toevoeging hieronder (licht) en leesBinnen in
     ./audit-sqlite.js wikkelen het journaalobject van een lezing, lijst in
     ./audit-stukken.js haar lijst, met vorm.alleenLezen(x, 1): dezelfde vallen,
     maar zonder ingang in gezien. Zo'n ingang (doel naar wikkel naar doel) is
     een kring die alleen een grote GC opruimt: elke lezing bleef tot de
     volgende grote GC staan en ging naar de oude generatie. De volledige kopie
     onderaan gaat nog via gezien. Wat dat scheelt, is gemeten (GC per noteer)
     en niet getoetst. */
  function stage(doos, op) {
    if (!doos.auditOps) { doos.auditOps = []; doos.auditViews = new Map(); }
    const basis = doos.auditViews.get(op.naam) || view(op.naam);
    const licht = op.type === 'append' ? stageAppend(doos, op, basis) : null;
    if (licht) {
      publiceerResultaat(op.resultaat, licht.resultaat);
      erbij(doos.auditOps, op); doos.auditViews.set(op.naam, projectie.merk(vorm.alleenLezen(licht.waarde, 1), licht.beeld));
      return op.resultaat;
    }
    let waarde, resultaat;
    if (op.type === 'append') {
      const rijen = [...vorm.rijen(op.naam, basis)], spec = vorm.eis(op.naam), n = vorm.totaal(op.naam, basis);
      const top = (spec.omgekeerd ? rijen : [...rijen].reverse()).find(r => !op.kopTest || op.kopTest(r));
      resultaat = op.maak(top || null, n);
      const lijst = spec.omgekeerd ? [resultaat, ...rijen].slice(0, spec.max) : [...rijen, resultaat].slice(-spec.max);
      waarde = vorm.pak(op.naam, lijst, spec.omgekeerd ? n : n + 1, vorm.extra(op.naam, basis));
    } else { waarde = vorm.kopie(basis); resultaat = op.werk(waarde); }
    if (resultaat && typeof resultaat.then === 'function') throw new Error('Auditbewerker moet synchroon zijn.');
    publiceerResultaat(op.resultaat, resultaat);
    // een volledige kopie heeft geen herkomst: een volgende append in deze bundel kopieert ook
    erbij(doos.auditOps, op); doos.auditViews.set(op.naam, vorm.alleenLezen(waarde));
    return op.resultaat;
  }
  return (doos, op) => {
    const uit = stage(doos, op);
    // Ook een pure auditbundel heeft verklaarde collecties. De duurzame
    // afsluiting krijgt die namen; een werkelijk lege scope blijft ongeldig.
    // De rijeigenaar schrijft de inhoud, niet de gewone KV-planner.
    if (!doos.sleutels) doos.sleutels = new Set();
    doos.sleutels.add(op.naam);
    return uit;
  };
};
