/* School (deelmodule): de regels van een eigen leerlijn of cursus. Hoort bij
   ./leerlijn.js; hier wordt alleen gelezen en gerekend, niets bewaard.

   Een leerlijn is een rij blokken. Een blok zegt wat een leerling erna kan
   (leerdoelen uit de leerlijn van RTG, of eigen doelen in woorden), hoeveel
   weken het duurt en welke lessen erin zitten.

   EIGEN DOELEN METEN WIJ NIET. RTG kent er geen oefeningen of toetsvragen bij,
   en zegt dat; of een leerling ze haalt, beoordeelt de school. */
'use strict';
const { createHash } = require('node:crypto');
const { DOELEN } = require('../kern/leerstof');
const { gebruikDicht } = require('../kern/lesroute');
const { eisGrondslag } = require('../kern/leerstof-officieel');
const { FASEN } = require('../kern/onderwijs-ladder');

const SOORTEN = ['leerlijn', 'cursus'];
const MAX = { lijnen: 60, blokken: 30, lessen: 80, doelen: 40, eigen: 10, versies: 10, tekens: 400000 };

const zelfde = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lessenIn = (blokken) => blokken.flatMap(x => x.lessen);

/* De hele opzet uit een oproep: { opzet } of { error }. Lessen komen er alleen
   via ./leerlijn.js in; hier kan de maker ze verplaatsen of eruit halen. */
function leesOpzet(d, lijn, { schoon, rid }) {
  const naam = schoon(d.naam, 100);
  if (!naam) return { error: 'Geef de leerlijn of cursus een naam.' };
  const soort = String(d.soort || 'leerlijn');
  if (!SOORTEN.includes(soort)) return { error: 'Kies: leerlijn of cursus.' };
  const rij = Array.isArray(d.blokken) ? d.blokken : [];
  if (rij.length > MAX.blokken) return { error: 'Een leerlijn heeft hoogstens ' + MAX.blokken + ' blokken. Maak er twee van.' };
  const oud = lijn ? lijn.opzet.blokken : [], gezien = new Set(), blokken = [];
  for (const x of rij) {
    const titel = schoon(x && x.titel, 100);
    if (!titel) return { error: 'Geef elk blok een titel.' };
    const weken = x.weken === '' || x.weken == null ? null : Number(x.weken);
    if (weken !== null && !(Number.isInteger(weken) && weken >= 1 && weken <= 52)) return { error: titel + ': kies 1 tot 52 weken, of laat het leeg.' };
    const doelen = [...new Set((Array.isArray(x.doelen) ? x.doelen : []).map(String))];
    if (doelen.some(id => !Object.hasOwn(DOELEN, id))) return { error: titel + ': een van deze leerdoelen staat niet in de leerlijn van RTG.' };
    const eigen = [...new Set((Array.isArray(x.eigen) ? x.eigen : []).map(t => schoon(t, 200)).filter(Boolean))];
    if (doelen.length > MAX.doelen || eigen.length > MAX.eigen) return { error: titel + ': hoogstens ' + MAX.doelen + ' leerdoelen en ' + MAX.eigen + ' eigen doelen per blok.' };
    const lessen = (Array.isArray(x.lessen) ? x.lessen : []).map(String);
    for (const id of lessen) {
      if (!lijn || !lessenIn(oud).includes(id)) return { error: titel + ': een van deze lessen zit niet in de leerlijn.' };
      if (gezien.has(id)) return { error: titel + ': dezelfde les staat er twee keer in.' };
      gezien.add(id);
    }
    const bekend = oud.find(y => y.id === x.id && !blokken.some(z => z.id === y.id));
    blokken.push({ id: bekend ? bekend.id : rid(4), titel, tekst: schoon(x.tekst, 600), weken, doelen, eigen, lessen });
  }
  return { opzet: { naam, soort, voor: schoon(d.voor, 80), vak: schoon(d.vak, 40), eind: schoon(d.eind, 600), blokken } };
}

const doelenVanLes = (les) => les.stukken.map(s => s.soort === 'doel' ? s.ref : s.doel)
  .concat((les.opdrachten || []).map(o => o.doel)).filter(id => id && Object.hasOwn(DOELEN, id));

/* Wat een mens moet nakijken voor hij dit vaststelt. Geen percentage en geen
   goedkeuring: een lijst zonder punten zegt niet dat de lessen goed zijn. */
function nakijk(opzet, lessen, dag) {
  const uit = [], waar = {}, gegeven = new Set(), namen = (ids) => ids.map(id => DOELEN[id].naam).join(', ');
  opzet.blokken.forEach((x, i) => { for (const d of x.doelen) if (!(d in waar)) waar[d] = i; });
  for (const id of lessenIn(opzet.blokken)) for (const d of doelenVanLes(lessen[id])) gegeven.add(d);
  opzet.blokken.forEach((x, i) => {
    if (!x.lessen.length) uit.push({ soort: 'geen-les', blok: x.id, tekst: x.titel + ' heeft nog geen les.' });
    const mist = x.doelen.filter(d => !gegeven.has(d));
    if (x.lessen.length && mist.length) uit.push({ soort: 'doel-zonder-les', blok: x.id, tekst: x.titel + ': geen les gaat over ' + namen(mist) + '.' });
    for (const d of x.doelen) for (const v of DOELEN[d].vereist || []) if (waar[v] > i)
      uit.push({ soort: 'volgorde', blok: x.id, tekst: DOELEN[d].naam + ' staat in ' + x.titel + ', maar de voorkennis ' + DOELEN[v].naam + ' komt pas in ' + opzet.blokken[waar[v]].titel + '.' });
    for (const id of x.lessen) for (const s of lessen[id].stukken) { const dicht = gebruikDicht(s, dag); if (dicht) uit.push({ soort: 'recht', blok: x.id, tekst: lessen[id].titel + ', ' + s.titel + ': ' + dicht }); }
  });
  const alle = Object.keys(waar), g = eisGrondslag(alle);
  return { punten: uit,
    verondersteld: [...new Set(alle.flatMap(d => DOELEN[d].vereist || []))].filter(v => !(v in waar)).map(v => DOELEN[v].naam),
    kerndoelen: g ? { uitgave: g.uitgave, eisen: g.eisen } : null,
    eigen: opzet.blokken.reduce((n, x) => n + x.eigen.length, 0) };
}

/* Wat er in een les staat, in een merk: zo is een tweede keer hetzelfde sturen
   geen tweede les, en een verbeterde les wel een nieuwe. */
const merkVan = (les) => createHash('sha256').update(JSON.stringify([les.titel, les.intro || '',
  les.stukken.map(s => Object.assign({}, s, { id: 0, ref: s.soort === 'opdracht' ? 0 : s.ref })),
  les.opdrachten.map(o => Object.assign({}, o, { id: 0, at: 0, grondslag: 0 }))])).digest('hex').slice(0, 24);

const huidig = (lijn) => lijn.versies[lijn.versies.length - 1] || null;
function standVan(lijn) {
  const v = huidig(lijn);
  return lijn.gesloten ? 'gesloten' : !v ? 'concept' : zelfde(v.opzet, lijn.opzet) ? 'vastgesteld' : 'gewijzigd';
}

/* Lessen waar geen enkele bewaarde versie meer naar wijst, gaan weg. */
function ruimOp(lijn) {
  const nodig = new Set(lessenIn(lijn.opzet.blokken).concat(lijn.versies.flatMap(v => lessenIn(v.opzet.blokken))));
  for (const id of Object.keys(lijn.lessen)) if (!nodig.has(id)) delete lijn.lessen[id];
}

const jaarVan = (d) => (d.groep != null ? 'Groep ' + d.groep : (FASEN.find(f => f.id === d.fase) || {}).naam || d.fase || '');
const doelenKeuze = () => Object.values(DOELEN).map(d => ({ id: d.id, naam: d.naam, vak: d.vak, jaar: jaarVan(d) }));

module.exports = { MAX, zelfde, lessenIn, leesOpzet, nakijk, merkVan, huidig, standVan, ruimOp, doelenKeuze };
