/* WAT EEN VERZOEK IN HET GEHEUGEN VAN DE SERVER VERANDERT, naast wat het opslaat.

   Een verzoek dat niet doorgaat is uit de opslag vanzelf weg: het werkte op een kopie. Het geheugen
   van het proces kent dat niet. Een gesprek dat een vraag verder is, een code die op is, een tarief
   dat al op de tabel staat: dat blijft zo, ook als er niets is vastgelegd.

   Er zijn drie soorten, en het verschil telt:
   - `alsNietVast(fn)`: dit geheugen VOLGT de opslag (de tarieventabel, een wachttijd). Legt het verzoek
     niets vast, geweigerd, gebotst of door een storing, dan draait fn. `zetVolgend` doet het voor een stempel.
   - `houdRij(kaart, sleutel)` en `bijNieuweRonde(fn)`: dit geheugen hoort bij de POGING (een eenmalige
     code, de stap in een gesprek, een teller). Een geweigerde code blijft op. Alleen als de server het
     verzoek zelf opnieuw begint (./herkans.js) krijgt die nieuwe ronde terug wat de vorige had. Kwam een
     ander verzoek intussen aan dezelfde rij, dan kan dat niet meer, en begint er geen nieuwe ronde.
   - `pasAlsVast(fn)`: wat niet terug te draaien is (een bestand van de schijf) gebeurt pas als het vaststaat.

   Buiten een verzoek, en op een opslag zonder verzoekcommit, doen ze niets: daar vervalt geen ronde. */
'use strict';

const { isDeepStrictEqual } = require('node:util');
const context = require('./verzoekcontext');

function draai(lijst) {   // de laatste eerst: zo komt elke waarde terug op wat zij was
  while (lijst.length) {
    try { lijst.pop()(); } catch (e) { console.error('[terugdraaien] het geheugen van de server bleef achter:', (e && e.message) || e); }
  }
}

/* `ctx.geheugen` wordt gesloten door sluit() in ./verzoekcontext.js: het ene einde van elk verzoek. */
function bak() {
  const ctx = context.huidige();
  if (!ctx || !ctx.open) return null;
  if (ctx.geheugen) return ctx.geheugen;
  const b = ctx.geheugen = { vast: false, volgt: [], poging: [], einde: [], eisen: [], gehouden: new Map(),
    sluit() { draai(b.einde); if (!b.vast) draai(b.volgt); } };
  context.haakNaCommit(() => { b.vast = true; });
  return b;
}
const meld = soort => fn => { const b = bak(); if (b) b[soort].push(fn); return !!b; };
const alsNietVast = meld('volgt'), bijNieuweRonde = meld('poging');

/* Buiten een verzoek valt er niets af te wachten: dan meteen. Gaat het verzoek niet door, dan komt fn niet. */
function pasAlsVast(fn) { if (!context.haakNaCommit(() => context.zonder(fn))) fn(); }

/* Een losse kopie van gewone gegevens. Een Buffer, een datum of een belofte blijft wie hij is. */
function kopie(v) {
  if (Array.isArray(v)) return v.map(kopie);
  if (!v || typeof v !== 'object') return v;
  const vorm = Object.getPrototypeOf(v);
  if (vorm !== Object.prototype && vorm !== null) return v;
  const uit = Object.create(vorm);
  for (const k of Object.keys(v)) Object.defineProperty(uit, k, { value: kopie(v[k]), writable: true, enumerable: true, configurable: true });
  return uit;
}

function zetTerug(kaart, sleutel, er, was) { if (er) kaart.set(sleutel, was); else kaart.delete(sleutel); }

/* Een rij uit een kaart van dit proces, zoals zij nu is. Aanroepen VOOR de rij verandert. Zette een
   ander er intussen iets anders neer (een verse code op dezelfde plek), dan geldt dat. Met `volgt` komt
   de rij ook terug als het verzoek niet doorgaat: een upload is pas op als de post er staat. */
function houdRij(kaart, sleutel, { volgt = false } = {}) {
  const b = bak();
  if (!b) return false;
  if (!b.gehouden.has(kaart)) b.gehouden.set(kaart, new Set());
  if (b.gehouden.get(kaart).has(sleutel)) return true;   // de oudste stand telt
  b.gehouden.get(kaart).add(sleutel);
  const er = kaart.has(sleutel), was = er ? kopie(kaart.get(sleutel)) : undefined;
  let na, stand;
  const ongemoeid = () => kaart.get(sleutel) === na && isDeepStrictEqual(na, stand);
  b.einde.push(() => { na = kaart.get(sleutel); stand = kopie(na); });
  if (!volgt) b.eisen.push(ongemoeid);
  b[volgt ? 'volgt' : 'poging'].push(() => { if (ongemoeid()) zetTerug(kaart, sleutel, er, was); });
  return true;
}

/* Een stempel (de laatste keer dat iemand iets meldde): het telt pas als er ook iets is vastgelegd. */
function zetVolgend(kaart, sleutel, waarde) {
  const er = kaart.has(sleutel), was = kaart.get(sleutel);
  kaart.set(sleutel, waarde);
  return alsNietVast(() => { if (kaart.get(sleutel) === waarde) zetTerug(kaart, sleutel, er, was); });
}

/* De route gaf haar antwoord (./postgres-verzoeken.js): zo liet zij het achter. Vanaf hier komen er anderen langs. */
function antwoordGegeven(ctx) { if (ctx.geheugen) draai(ctx.geheugen.einde); }

/* Voor ./herkans.js. Wat voor het terugpunt gebeurde draait maar een keer, en blijft dus staan. */
function vanafHier(ctx) { const b = ctx.geheugen; if (b) { b.poging.length = 0; b.einde.length = 0; b.eisen.length = 0; b.gehouden.clear(); } }
const volgtAl = ctx => !!(ctx.geheugen && ctx.geheugen.volgt.length);
const kanTerug = ctx => !ctx.geheugen || ctx.geheugen.eisen.every(f => f());
function nieuweRonde(ctx) { if (ctx.geheugen) draai(ctx.geheugen.poging); }

module.exports = { alsNietVast, bijNieuweRonde, houdRij, zetVolgend, pasAlsVast, kopie,
  antwoordGegeven, vanafHier, volgtAl, kanTerug, nieuweRonde };
