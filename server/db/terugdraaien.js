/* WAT EEN VERZOEK IN HET GEHEUGEN VAN DE SERVER VERANDERT, naast wat het opslaat.

   Een verzoek dat niet doorgaat is uit de opslag vanzelf weg: het werkte op een kopie. Het geheugen
   van het proces kent dat niet. Een gesprek dat een vraag verder is, een code die op is, een tarief
   dat al op de tabel staat: dat blijft zo, ook als er niets is vastgelegd.

   Er zijn vier soorten, en het verschil telt:
   - `alsNietVast(fn)`: dit geheugen VOLGT de opslag (de tarieventabel, een wachttijd). Legt het verzoek
     niets vast, geweigerd, gebotst of door een storing, dan draait fn. `zetVolgend` doet het voor een stempel.
   - `houdRij(kaart, sleutel)` en `bijNieuweRonde(fn)`: dit geheugen hoort bij de POGING (een eenmalige
     code, de stap in een gesprek, een teller). Een geweigerde code blijft op. Alleen als de server het
     verzoek zelf opnieuw begint (./herkans.js) krijgt die nieuwe ronde terug wat de vorige had. Kwam een
     ander verzoek intussen aan dezelfde rij, dan kan dat niet meer, en begint er geen nieuwe ronde.
   - `eenTel(kaart, sleutel, tel)`: een rem telt verzoeken, en een nieuwe ronde is hetzelfde verzoek.
   - `pasAlsVast(fn)`: wat niet terug te draaien is (een bestand van de schijf) gebeurt pas als het vaststaat.

   WEET NIEMAND OF HET VASTLIGT (de lijn viel weg na de COMMIT), dan blijft staan wat niet over te doen is:
   `alsZekerNiet` en `houdRij` met `volgt`. Een bestand te veel is rommel, een bestand te weinig is een foto weg.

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
    sluit() { draai(b.einde); if (!b.vast) draai(ctx.onbeslist ? b.volgt.filter(f => !f.zeker) : b.volgt); } };
  context.haakNaCommit(() => { b.vast = true; });
  return b;
}
const meld = soort => fn => { const b = bak(); if (b) b[soort].push(fn); return !!b; };
const alsNietVast = meld('volgt'), bijNieuweRonde = meld('poging');

const alsZekerNiet = fn => alsNietVast(Object.assign(() => fn(), { zeker: true }));

/* Voor de vastleggingen (../pg/): de COMMIT was onderweg en er kwam een fout terug. Zegt de database zelf nee, dan
   is het nee. Viel de lijn weg of ging de database uit, dan weet niemand het. */
const ZELF_NEE = /^(?!08|57|E)[0-9A-Z]{5}$/;   // EPIPE is geen antwoord van de database
function commitFout(e, verstuurd) {
  const ctx = verstuurd && !ZELF_NEE.test(String((e && e.code) || '')) && context.huidige();
  if (ctx) ctx.onbeslist = true;
}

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
  let na, zoals;
  const ongemoeid = () => kaart.get(sleutel) === na && isDeepStrictEqual(na, zoals);
  b.einde.push(() => { na = kaart.get(sleutel); zoals = kopie(na); });
  if (!volgt) b.eisen.push(ongemoeid);
  const terug = () => { if (ongemoeid()) zetTerug(kaart, sleutel, er, was); };
  b[volgt ? 'volgt' : 'poging'].push(Object.assign(terug, { zeker: volgt }));
  return true;
}

/* Een stempel (de laatste keer dat iemand iets meldde): het telt pas als er ook iets is vastgelegd. */
function zetVolgend(kaart, sleutel, waarde) {
  const er = kaart.has(sleutel), was = kaart.get(sleutel);
  kaart.set(sleutel, waarde);
  return alsNietVast(() => { if (kaart.get(sleutel) === waarde) zetTerug(kaart, sleutel, er, was); });
}

/* EEN VERZOEK TELT EEN KEER. Een rem laat bijvoorbeeld dertig verzoeken per minuut door. Begint de server een verzoek
   zelf opnieuw, dan stelt de nieuwe ronde haar dezelfde vragen in dezelfde volgorde, en krijgt op elke vraag het
   antwoord dat de vorige ronde kreeg, zonder nog eens te tellen. Binnen een ronde telt elke vraag gewoon: twee keer
   vragen is twee keer. `kaart` is het object waarin de rem telt, `sleutel` de emmer, `tel` doet het werk. Wie eerst
   kijkt of de rem dicht is en daarna telt, zet ze er allebei in: anders ziet de nieuwe ronde de telling van de vorige.

   Terugdraaien (houdRij) kan hier niet: aan een emmer per adres of voor het hele huis komt altijd wel een ander. */
const geteld = new WeakMap();   // req -> per rem en emmer de antwoorden, op volgorde
const kaartIn = (m, k) => { if (!m.has(k)) m.set(k, new Map()); return m.get(k); };
function eenTel(kaart, sleutel, tel) {
  const ctx = context.huidige();
  if (!ctx || !ctx.open || !ctx.req) return tel();
  if (!geteld.has(ctx.req)) geteld.set(ctx.req, new Map());
  const eerder = kaartIn(geteld.get(ctx.req), kaart), nu = kaartIn(ctx.geteld || (ctx.geteld = new Map()), kaart);
  const al = eerder.get(sleutel) || [], n = nu.get(sleutel) || 0;
  nu.set(sleutel, n + 1);
  if (n >= al.length) eerder.set(sleutel, [...al, tel()]);
  return eerder.get(sleutel)[n];
}

/* De route gaf haar antwoord (./postgres-verzoeken.js): zo liet zij het achter. Vanaf hier komen er anderen langs. */
function antwoordGegeven(ctx) { if (ctx.geheugen) draai(ctx.geheugen.einde); }

/* Voor ./herkans.js. Wat voor het terugpunt gebeurde draait maar een keer, en blijft dus staan. */
function vanafHier(ctx) { geteld.delete(ctx.req); ctx.geteld = null; const b = ctx.geheugen; if (b) { b.poging.length = 0; b.einde.length = 0; b.eisen.length = 0; b.gehouden.clear(); } }
const volgtAl = ctx => !!(ctx.geheugen && ctx.geheugen.volgt.length);
const kanTerug = ctx => !ctx.geheugen || ctx.geheugen.eisen.every(f => f());
function nieuweRonde(ctx) { if (ctx.geheugen) draai(ctx.geheugen.poging); }

module.exports = { alsNietVast, alsZekerNiet, commitFout, bijNieuweRonde, houdRij, zetVolgend, eenTel, pasAlsVast, kopie,
  antwoordGegeven, vanafHier, volgtAl, kanTerug, nieuweRonde };
