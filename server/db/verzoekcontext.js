/* Request-lokale copy-on-write werkkopie. save() markeert alleen; de responspoort
   bevestigt later asynchroon en publiceert pas na COMMIT. */
'use strict';

const { AsyncLocalStorage } = require('async_hooks');
/* Dit bestand is de LEVENSLOOP van een verzoek; hoe een object er onderweg
   uitziet staat in ./verzoekwikkel.js. De twee haken gaan als functie mee: geen
   kring. */
const wijziging = require('./verzoekwijziging');
const aanhang = require('./aanhang');
const { losWaarde, objectProxy, stamVan } = require('./verzoekwikkel')({ vakVoor, bijStam: wijziging.bijStam, eisMutatieOpen });
const deelnemers = require('./deelnemers');
const lezingen = require('./verzoeklezingen');
const winkel = new AsyncLocalStorage();
const heeft = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
let achtergrondEffecten = null;

function eisMutatieOpen(ctx) {
  if (!ctx.stroom) return;
  const e = new Error('Na het openen van een antwoordstroom mag geen opslagmutatie meer beginnen.');
  e.code = 'PG_STREAM_MUTATIE'; throw e;
}

function nieuw(req) {
  return {
    req: req || null, open: true, opslaan: false, stroom: false,
    bron: null, wortel: null, vakken: new Map(), proxies: new Map(), handlers: new Map(),
    voorCommit: [], naCommit: [], deelnemers: new Map(), eerder: null
  };
}

function huidige() { return winkel.getStore() || null; }
function voer(ctx, fn) { return winkel.run(ctx, fn); }
function zonder(fn) { return winkel.exit(fn); }
/* Een bestaande autoritatieve DB-primitive toont bewust de ruwe projecties en
   slikt de save() van zijn synchrone domeinbewerker: diezelfde primitive commit
   ze al. Zo ontstaat geen tweede requestcommit en geen achtergrondalarm.
   `naCommit`: wat op die commit wacht. */
function eigenWerk(fn, naCommit) { return winkel.run({ open: false, eigenOpslag: true, naCommit }, fn); }

function bewaarLezing(sleutel) {
  const ctx = huidige();
  if (!ctx || !ctx.open || !ctx.bron) throw new Error('Geen open verzoekbasis voor deze beslisbron.');
  eisMutatieOpen(ctx);
  lezingen.bewaar(ctx, vakVoor(ctx, sleutel));
}

function vakVoor(ctx, sleutel) {
  if (ctx.vakken.has(sleutel)) return ctx.vakken.get(sleutel);
  const bestaat = heeft(ctx.bron, sleutel);
  const vak = wijziging.maakVak(sleutel, bestaat, bestaat ? ctx.bron[sleutel] : undefined);
  ctx.vakken.set(sleutel, vak);
  return aanhang.giet(ctx, vak);
}

function wortelVoor(ctx, bron) {
  if (ctx.wortel && ctx.bron === bron) return ctx.wortel;
  ctx.bron = bron;
  const handler = { __proto__: null, // erft geen val
    get(_t, p) {
      if (typeof p !== 'string') return Reflect.get(bron, p);
      const vak = aanhang.heeft(ctx, p) ? vakVoor(ctx, p) : ctx.vakken.get(p);
      if (vak) {
        if (!vak.bestaat) return undefined;
        if (vak.waarde && typeof vak.waarde === 'object') {
          const oud = vak.terug.get(vak.waarde);
          return oud ? objectProxy(ctx, p, oud, vak.origineel) : vak.waarde;
        }
        return vak.waarde;
      }
      const v = bron[p];
      return v && typeof v === 'object' ? objectProxy(ctx, p, v, v) : v;
    },
    set(_t, p, v) {
      if (typeof p !== 'string') return Reflect.set(bron, p, v);
      eisMutatieOpen(ctx);
      /* Een lijst die de handler al had, in haar geheel teruggezet (`lijst.filter(...)`): komt zij uit een
         oudere versie, dan is die de basis. Anders haalde dit stil weg wat een ander intussen toevoegde. */
      const stam = stamVan(v, p), vak = stam ? wijziging.bijStam(ctx, p, stam) : vakVoor(ctx, p);
      vak.waarde = losWaarde(v); vak.bestaat = true;
      return true;
    },
    // Object.freeze zou door de wikkel heen de GEDEELDE stand bevriezen; zo gooit het bij wie het doet.
    preventExtensions() { return false; },
    // Een descriptor met eigen value op een tekstsleutel landt in het vak (als set), niet op de gedeelde bron.
    // Al het andere gaat naar de bron, met een descriptor zonder prototype.
    defineProperty(_t, p, d) {
      return typeof p === 'string' && Object.hasOwn(d, 'value') ? handler.set(_t, p, d.value) : Reflect.defineProperty(bron, p, { __proto__: null, ...d });
    },
    deleteProperty(_t, p) {
      if (typeof p !== 'string') return false;
      eisMutatieOpen(ctx);
      const vak = vakVoor(ctx, p); vak.waarde = undefined; vak.bestaat = false;
      return true;
    },
    ownKeys() {
      const s = new Set(Reflect.ownKeys(bron));
      for (const [k, v] of ctx.vakken) v.bestaat ? s.add(k) : s.delete(k);
      return [...s];
    },
    has(_t, p) {
      const v = typeof p === 'string' && ctx.vakken.get(p);
      return v ? v.bestaat : Reflect.has(bron, p);
    },
    getOwnPropertyDescriptor(_t, p) {
      const v = typeof p === 'string' && ctx.vakken.get(p);
      if (v) return v.bestaat ? { value: v.waarde, writable: true, enumerable: true, configurable: true } : undefined;
      return Reflect.getOwnPropertyDescriptor(bron, p);
    }
  };
  ctx.wortel = new Proxy(bron, handler);
  return ctx.wortel;
}

function dataVoor(bron) {
  const ctx = huidige();
  return ctx && ctx.open && bron && typeof bron === 'object' ? wortelVoor(ctx, bron) : bron;
}

function zetWortel(waarde) {
  const ctx = huidige();
  if (!ctx || !ctx.open || !waarde || typeof waarde !== 'object') return false;
  eisMutatieOpen(ctx);
  const sleutels = new Set([...Object.keys(ctx.bron || {}), ...Object.keys(waarde)]);
  for (const k of sleutels) {
    const vak = vakVoor(ctx, k);
    vak.bestaat = heeft(waarde, k); vak.waarde = vak.bestaat ? waarde[k] : undefined;
  }
  return true;
}

function noteerSave() {
  const ctx = huidige();
  if (ctx && ctx.eigenOpslag) return true;
  if (!ctx || !ctx.open) return false;
  if (ctx.stroom) {
    const e = new Error('Een streaming antwoord mag geen normale opslagmutatie starten.');
    e.code = 'PG_STREAM_MUTATIE'; throw e;
  }
  ctx.opslaan = true;
  return true;
}

function haakVoorCommit(fn) {
  const ctx = huidige();
  if (!ctx || !ctx.open || typeof fn !== 'function') return false;
  ctx.voorCommit.push(fn); return true;
}
function haakNaCommit(fn) {
  const ctx = huidige();
  if (ctx && (ctx.open || ctx.eigenOpslag) && !ctx.stroom && ctx.naCommit && typeof fn === 'function') { ctx.naCommit.push(fn); return true; }
  if (achtergrondEffecten && typeof fn === 'function') { achtergrondEffecten.push(fn); return true; }
  return false;
}

async function draaiVoorCommit(ctx) {
  while (ctx.voorCommit.length) await voer(ctx, ctx.voorCommit.shift()); // een haak mag er een bij hangen
}
function meldEffectFout(e) {
  console.error('[requestcommit] best-effort na-commiteffect mislukt:', String(e && e.message || e));
}
/* Alleen best-effort projecties/berichten horen hier. Een kritisch gevolg moet
   vóór COMMIT deelnemen of als duurzame outbox in die commit staan. */
function draaiNaCommit(ctx) {
  for (const fn of ctx.naCommit.splice(0)) {
    try {
      const uit = fn();
      if (uit && typeof uit.then === 'function') Promise.resolve(uit).catch(meldEffectFout);
    } catch (e) { meldEffectFout(e); }
  }
}

/* De vroege collectiepoort heeft de actuele waarde al gepubliceerd. Laat de
   oude werkkopie los en bouw een volgende mutatie vanaf die commit.
   Sluit de sleutel niet blijvend uit: betaalwaarheid muteert dezelfde collectie
   na een vroege startcontrole, en die status moet vóór het antwoord vaststaan.
   `spoor`: wat het verzoek er zelf al had staan, en wat het nu in handen heeft (./verzoekwijziging.js). */
function eigenCommit(sleutels, spoor) {
  const ctx = huidige();
  if (ctx && ctx.open) wijziging.laatLos(ctx, [].concat(sleutels || []).map(String), spoor);
}

function beginAchtergrond() {
  if (!achtergrondEffecten) achtergrondEffecten = [];
}
function voltooiAchtergrond() {
  const lijst = achtergrondEffecten || [];
  achtergrondEffecten = null;
  for (const fn of lijst) { try { fn(); } catch (e) {} }
}
function annuleerAchtergrond() { achtergrondEffecten = null; }

/* Opslag buiten de kv-collecties die in DEZELFDE commit moet landen (de
   accountcache): ./deelnemers.js. Een streaming antwoord heeft geen commit
   meer voor zich, dus daar mag niemand zich nog aanmelden. */
function registreerDeelnemer(naam, d) {
  const ctx = huidige();
  if (!ctx || !ctx.open) return false;
  eisMutatieOpen(ctx);
  return deelnemers.registreer(ctx, naam, d);
}
function deelnemersMetWerk(ctx) {
  return ctx && ctx.deelnemers ? deelnemers.metWerk([...ctx.deelnemers.values()]) : [];
}
function heeftDeelnemers(ctx) { return !!(ctx && ctx.deelnemers && ctx.deelnemers.size); }

/* sluit() is de enige plek waar een verzoek eindigt: geslaagd, gezakt of als
   verbroken stroom. Een deelnemer die nog 'open' staat gaat terug; een in
   'toepassen' is van de lopende commit. `geheugen`: ./terugdraaien.js. */
function sluit(ctx) {
  if (!ctx) return;
  ctx.open = false;
  if (ctx.voorCommit) ctx.voorCommit.length = 0;
  if (ctx.naCommit) ctx.naCommit.length = 0;
  if (ctx.deelnemers && ctx.deelnemers.size) deelnemers.annuleer([...ctx.deelnemers.values()], false);
  if (ctx.geheugen) ctx.geheugen.sluit();
}

module.exports = { nieuw, huidige, voer, zonder, eigenWerk, dataVoor, zetWortel, noteerSave, bewaarLezing,
  haakVoorCommit, haakNaCommit, draaiVoorCommit, draaiNaCommit, wijzigingen: wijziging.wijzigingen,
  onbevestigdeWijzigingen: wijziging.onbevestigdeWijzigingen, eigenCommit, beginAchtergrond, voltooiAchtergrond,
  annuleerAchtergrond, sluit, registreerDeelnemer, deelnemersMetWerk, heeftDeelnemers };
