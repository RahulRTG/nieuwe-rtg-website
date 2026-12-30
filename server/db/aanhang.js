/* EEN REGEL ERBIJ, ZONDER HET HELE LOGBOEK MEE TE NEMEN (alleen op PostgreSQL, alleen in een open verzoek).

   Een verzoek werkt op een eigen kopie van elke collectie die het beschrijft. Voor het handelingsspoor betekende dat
   bij ELK geslaagd verzoek een kopie van het hele spoor, voor een regel. Hier houdt het verzoek alleen zijn regels vast;
   de opslag schakelt ze onder het rijslot aan de keten (../pg/spoorstand.js), met dezelfde tekst als uitkomst.

   WIE HET LOGBOEK IN DATZELFDE VERZOEK OOK LEEST OF ZELF BESCHRIJFT, merkt er niets van: dan gaan de wachtende regels
   eerst in de gewone werkkopie (`giet`, vanuit ./verzoekcontext.js) en loopt alles zoals het altijd liep.

   ALLEEN VOOR EEN LOGBOEK DAT ER AL IS. De allereerste regel op een lege database gaat de gewone weg. */
'use strict';

const keten = require('../lib/keten');

const GRENS = Object.freeze({ handelingLog: 50000 });   // de ring, gelijk aan lib/handelingsspoor.js
const heeft = (ctx, sleutel) => !!(ctx && ctx.aanhang && ctx.aanhang.has(sleutel));

function kan(ctx, sleutel) {
  return !!(ctx && ctx.open && !ctx.stroom && !ctx.verzoekGecommit && Object.hasOwn(GRENS, sleutel) &&
    ctx.bron && Object.hasOwn(ctx.bron, sleutel) && Array.isArray(ctx.bron[sleutel]) &&
    !ctx.vakken.has(sleutel) && !(ctx.eerder && ctx.eerder.has(sleutel)));
}

/* Geeft false als het gewone pad nodig is. */
function zet(ctx, sleutel, kern) {
  if (ctx && ctx.open && !ctx.bron) void require('./state').db.data;   // de eerste blik kiest de stand waarop het verzoek werkt
  if (!kan(ctx, sleutel)) return false;
  if (!ctx.aanhang) ctx.aanhang = new Map();
  if (!ctx.aanhang.has(sleutel)) ctx.aanhang.set(sleutel, []);
  ctx.aanhang.get(sleutel).push(kern);
  return true;
}

/* De wachtende regels in een verse werkkopie, oudste eerst. */
function giet(ctx, vak) {
  if (!heeft(ctx, vak.sleutel)) return vak;
  const kernen = ctx.aanhang.get(vak.sleutel);
  ctx.aanhang.delete(vak.sleutel);
  for (const kern of kernen) keten.noteerIn(vak.waarde, kern, GRENS[vak.sleutel]);
  return vak;
}

const wijziging = (sleutel, kernen) => ({ sleutel, basisBestaat: true, waardeBestaat: true, aanhang: kernen.slice() });
const wijzigingen = (ctx) => (ctx.aanhang ? [...ctx.aanhang].filter(([, k]) => k.length).map(([s, k]) => wijziging(s, k)) : []);

/* Na een vroege commit: precies de regels die daarin meegingen zijn klaar. Wat er tijdens de commit bijkwam, blijft. */
function klaar(ctx, sleutel, kernen) {
  if (!heeft(ctx, sleutel)) return;
  const over = ctx.aanhang.get(sleutel).filter((k) => !kernen.includes(k));
  if (over.length) ctx.aanhang.set(sleutel, over); else ctx.aanhang.delete(sleutel);
}

module.exports = { kan, zet, giet, heeft, wijziging, wijzigingen, klaar, GRENS };
