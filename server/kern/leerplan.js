/* RTG School: het leerplan nagekeken -- wat vraagt een einddoel, en wat zit er
   werkelijk in de lessen van deze klas?

   Twee vragen, allebei afgeleid en nergens opgeslagen:
   1. keur   welke leerdoelen zijn nodig, welke komen aan bod, welke ontbreken,
             en staat iets voor de voorkennis die het nodig heeft?
   2. raakt  verandert er iets aan een leerdoel, welke lessen, opdrachten en
             toetsen moet een mens dan nakijken?

   DE MAATSTAF IS DE LEERLIJN VAN RTG, en niets anders: niet de kerndoelen van
   een land en niet het examen. Dat staat in elk antwoord. Een lijst die "niets
   ontbreekt" zegt, zegt dat dus over deze leerlijn.

   ALLEEN UITKOMSTEN OVER HET LESPROGRAMMA. Geen leerling, geen beheersing en
   geen percentage: hoe goed een klas het doet is een andere vraag.

   Een organisatie die zelf opleidt heeft haar eigen impactvraag in
   ./leerhuis/graaf.js; die gaat over rollen en bevoegdheden. */
const { DOELEN, PER_GROEP, PER_FASE } = require('./leerstof-bibliotheek');
const { pad } = require('./leerstof-fabric');
const { gebruikDicht } = require('./lesroute');

/* De leerlijn van het jaar waarin deze klas zit, of null als die er niet is. */
function jaarlijst(fase) {
  const po = /^po-g(\d)$/.exec(String(fase || ''));
  return (po ? PER_GROEP[po[1]] : Object.hasOwn(PER_FASE, String(fase)) && PER_FASE[fase]) || null;
}

/* Alles in deze klas dat over een leerdoel gaat. Een concept telt niet mee: dat
   ziet geen leerling. Een opdracht of toets telt een keer, ook als hij in drie
   modules staat. Van een les staat erbij van wie het materiaal is: van RTG, van
   de docent zelf of van buiten. Mag extern materiaal niet meer gebruikt worden,
   dan is het `vervallen` en telt het nergens als aanbod. */
function activiteiten(k, dag) {
  const uit = [];
  for (const m of k.modules || []) for (const s of m.stukken) {
    const doel = s.soort === 'doel' ? s.ref : s.doel, dicht = gebruikDicht(s, dag);
    if (doel) uit.push({ soort: 'les', id: m.id, titel: m.titel, onderdeel: s.titel, zichtbaar: !!m.zichtbaar && !dicht, vervallen: dicht,
      maker: s.soort === 'doel' ? 'rtg' : s.soort === 'link' || (s.gebruik && s.gebruik.grond !== 'eigen-werk') ? 'extern' : 'docent', doelen: [doel] });
  }
  for (const o of k.opdrachten || []) if (o.doel) uit.push({ soort: 'opdracht', id: o.id, titel: o.titel, zichtbaar: true, doelen: [o.doel] });
  for (const t of k.toetsen || []) uit.push({ soort: 'toets', id: t.id, titel: t.naam, zichtbaar: true, doelen: t.doelen || [] });
  return uit;
}

const kort = (id) => ({ id, naam: DOELEN[id].naam, vak: DOELEN[id].vak });

/* Staat een les voor de les met zijn voorkennis? De volgorde van de lijst is de
   volgorde waarin de klas ze ziet. Voorkennis die nergens wordt gegeven, staat
   al bij `ontbreekt` en hier niet nog eens. */
function volgordefouten(k) {
  const eerst = {};
  const lessen = (k.modules || []).filter(m => m.zichtbaar);
  lessen.forEach((m, i) => { for (const s of m.stukken) { const d = s.soort === 'doel' ? s.ref : s.doel; if (d && !(d in eerst)) eerst[d] = i; } });
  const fout = [];
  for (const id of Object.keys(eerst)) for (const v of (DOELEN[id] && DOELEN[id].vereist) || [])
    if (v in eerst && eerst[v] > eerst[id])
      fout.push({ doel: kort(id), les: lessen[eerst[id]].titel, voorkennis: kort(v), staatIn: lessen[eerst[v]].titel });
  return fout;
}

/* `einddoelen` leeg betekent: de hele leerlijn van dit jaar. */
function keur(k, einddoelen, dag) {
  const jaar = jaarlijst(k.fase);
  if (!jaar) return { error: 'Voor deze klas is er geen leerlijn om tegen na te kijken.' };
  const eind = einddoelen && einddoelen.length ? [...new Set(einddoelen)] : jaar;
  if (eind.some(id => !Object.hasOwn(DOELEN, id))) return { error: 'Een van deze einddoelen staat niet in de leerlijn.' };

  const nodigVoor = {};
  for (const e of eind) for (const stap of pad(e, null, DOELEN)) (nodigVoor[stap.id] = nodigVoor[stap.id] || []).push(e);
  const les = new Set(), getoetst = new Set();
  for (const a of activiteiten(k, dag)) if (a.zichtbaar) for (const d of a.doelen) (a.soort === 'les' ? les : getoetst).add(d);

  const uit = { einddoelen: eind.length, aanBod: [], ontbreekt: [], nietGetoetst: [], voorkennis: [], volgorde: volgordefouten(k) };
  for (const id of Object.keys(nodigVoor)) {
    const rij = Object.assign(kort(id), { nodigVoor: nodigVoor[id].filter(e => e !== id).map(e => DOELEN[e].naam) });
    if (les.has(id) || getoetst.has(id)) {
      uit.aanBod.push(rij);
      if (!getoetst.has(id)) uit.nietGetoetst.push(rij);
    } else if (jaar.includes(id) || eind.includes(id)) uit.ontbreekt.push(rij);
    else uit.voorkennis.push(rij);   // hoort bij een eerder jaar: verondersteld, niet vergeten
  }
  return uit;
}

function raakt(k, doelId) {
  if (!Object.hasOwn(DOELEN, doelId)) return { error: 'Dit leerdoel staat niet in de leerlijn.' };
  const verder = Object.keys(DOELEN).filter(id => id !== doelId && pad(id, null, DOELEN).some(s => s.id === doelId));
  const stukken = [];
  for (const a of activiteiten(k)) {
    const direct = a.doelen.includes(doelId), via = a.doelen.filter(d => verder.includes(d));
    if (direct || via.length) stukken.push({ soort: a.soort, id: a.id, titel: a.titel, concept: !a.zichtbaar && !a.vervallen, vervallen: a.vervallen || null,
      waarom: direct ? 'gaat over dit leerdoel' : 'bouwt erop voort met ' + via.map(d => DOELEN[d].naam).join(', ') });
  }
  return { doel: kort(doelId), bouwtVoort: verder.map(kort), stukken };
}

module.exports = { jaarlijst, activiteiten, keur, raakt };
