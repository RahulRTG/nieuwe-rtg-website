/* EEN REGEL ERBIJ, ZONDER HET HELE LOGBOEK MEE TE NEMEN (alleen op PostgreSQL, alleen in een open verzoek).

   Een verzoek werkt op een eigen kopie van elke collectie die het beschrijft. Voor het handelingsspoor betekende dat
   bij ELK geslaagd verzoek een kopie van het hele spoor, voor een regel. Hier houdt het verzoek alleen zijn regels vast;
   de opslag schakelt ze onder het rijslot aan de keten (../pg/spoorstand.js), met dezelfde tekst als uitkomst.

   WIE HET LOGBOEK IN DATZELFDE VERZOEK OOK LEEST OF ZELF BESCHRIJFT, merkt er niets van: dan gaan de wachtende regels
   eerst in de gewone werkkopie (`giet`, vanuit ./verzoekcontext.js) en loopt alles zoals het altijd liep.

   ALLEEN VOOR EEN LOGBOEK DAT ER AL IS. De allereerste regel op een lege database gaat de gewone weg. */
'use strict';

const keten = require('../lib/keten');
const { commandHash } = require('../lib/zegelketen');

const GRENS = Object.freeze({ handelingLog: 50000, apiSpoor: 5000 });   // de ringen: lib/handelingsspoor.js, kern/command/journaal.js
const heeft = (ctx, sleutel) => !!(ctx && ctx.aanhang && ctx.aanhang.has(sleutel));

/* Is het logboek er al, in de vorm die de opslag kent? */
const VORM = {
  handelingLog: (v) => Array.isArray(v),
  apiSpoor: (v) => !!v && Array.isArray(v.commandJournaal) && Number.isSafeInteger(v.commandJournaalTotaal)
};
/* Een regel in een gewone werkkopie, precies zoals de schrijver zelf het zou doen. */
const BIJ = {
  handelingLog: (v, kern) => { keten.noteerIn(v, kern, GRENS.handelingLog); },
  apiSpoor: (v, kern) => {
    const l = v.commandJournaal, regel = { ...kern, vorig: l.length ? l[l.length - 1].zegel : null };
    l.push({ ...regel, zegel: commandHash(regel) }); v.commandJournaalTotaal += 1;
    if (l.length > GRENS.apiSpoor) l.splice(0, l.length - GRENS.apiSpoor);
  }
};

function kan(ctx, sleutel) {
  if (!ctx || !ctx.open || ctx.stroom || ctx.verzoekGecommit || !Object.hasOwn(GRENS, sleutel)) return false;
  if (!ctx.bron) void require('./state').db.data;   // de eerste blik kiest de stand waarop het verzoek werkt
  return !!ctx.bron && Object.hasOwn(ctx.bron, sleutel) && VORM[sleutel](ctx.bron[sleutel]) &&
    !ctx.vakken.has(sleutel) && !(ctx.eerder && ctx.eerder.has(sleutel));
}

/* Geeft false als het gewone pad nodig is. `basis` is het logboek zoals het verzoek het kende. */
function zet(ctx, sleutel, kern) {
  if (!kan(ctx, sleutel)) return false;
  if (!ctx.aanhang) ctx.aanhang = new Map();
  if (!ctx.aanhang.has(sleutel)) ctx.aanhang.set(sleutel, { basis: ctx.bron[sleutel], kernen: [] });
  ctx.aanhang.get(sleutel).kernen.push(kern);
  return true;
}

/* De wachtende regels in een verse werkkopie, oudste eerst. */
function giet(ctx, vak) {
  if (!heeft(ctx, vak.sleutel)) return vak;
  const { kernen } = ctx.aanhang.get(vak.sleutel);
  ctx.aanhang.delete(vak.sleutel);
  for (const kern of kernen) BIJ[vak.sleutel](vak.waarde, kern);
  return vak;
}

const wachtend = (ctx, sleutel) => (heeft(ctx, sleutel) ? ctx.aanhang.get(sleutel).kernen : []);
const wijziging = (ctx, sleutel, kernen) => ({ sleutel, basisBestaat: true, waardeBestaat: true, aanhang: kernen.slice(),
  basis: heeft(ctx, sleutel) ? ctx.aanhang.get(sleutel).basis : ctx.bron[sleutel] });
const wijzigingen = (ctx) => (ctx.aanhang ? [...ctx.aanhang.keys()].map((s) => wijziging(ctx, s, wachtend(ctx, s))) : []);

/* Na een vroege commit: precies de regels die daarin meegingen zijn klaar. Wat er tijdens de commit bijkwam, blijft. */
function klaar(ctx, sleutel, kernen) {
  if (!heeft(ctx, sleutel)) return;
  const bak = ctx.aanhang.get(sleutel);
  bak.kernen = bak.kernen.filter((k) => !kernen.includes(k));
  if (!bak.kernen.length) ctx.aanhang.delete(sleutel);
}

module.exports = { kan, zet, giet, heeft, wachtend, wijziging, wijzigingen, klaar, GRENS };
