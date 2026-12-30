/* De live PostgreSQL-waarheidsgrens: requestcommit vóór antwoord, een echte
   write-health toestand en volledige resync vóór verkeer weer open gaat. */
'use strict';

const context = require('./verzoekcontext');
const houdVast = require('./antwoordbuffer');
const herkans = require('./herkans');
const volgorde = require('./volgorde');
const uitkomst = require('./verzoekuitkomst');
const { naAntwoord } = require('../lib/antwoord-einde');
const { naWeigering } = require('./blijvend');
const { antwoordGegeven } = require('./terugdraaien');
/* Fout -> antwoord + serverlog: ./opslagfout.js (raakt geen toestand hier). */
const { namenVan } = require('./opslagfout');

module.exports = function maakPostgresVerzoeken(o) {
  const { store, db, state, motor, slot, extern, basisKlaar } = o;
  let gezond = false, reden = 'PostgreSQL wordt geladen', herstel = null;
  let timer = null, poging = 0;
  /* Onderdrukte gevolgen van de al gesloten poort (zie ongezond). */
  let gevolgen = 0;
  /* Hoeveel er heringelezen moet worden voor de poort open mag (./resync.js):
     onze eigen achtergrondmutatie hoeft niet de hele kast opnieuw te lezen. */
  const resync = require('./resync')({ state, extern });
  const stromen = new Set();
  const actief = () => store === 'postgres';
  const vrij = p => p === '/api/health' || p === '/api/ready' ||
    String(p || '').startsWith('/api/techniek') || String(p || '').startsWith('/api/cluster');

  function stand() {
    return Object.assign({ writeHealthy: !actief() || gezond, reden: gezond ? null : reden, gevolgen }, resync.stand(),
      actief() ? { tweedeKans: herkans.stand() } : {});
  }

  function sluitStromen() {
    for (const res of stromen) {
      try { res.destroy(Object.assign(new Error('PostgreSQL-write-health gesloten.'), { code: 'PG_ONGEZOND' })); } catch (e) {}
    }
    stromen.clear();
  }

  function planHerstel() {
    if (!actief() || (basisKlaar && !basisKlaar()) || herstel || timer) return;
    const ms = Math.min(5000, 100 * Math.pow(2, Math.min(poging, 6)));
    timer = setTimeout(() => { timer = null; herstelNu().catch(() => {}); }, ms);
    if (timer.unref) timer.unref();
  }

  /* EEN GESLOTEN POORT IS GEEN NIEUWE STORING. Staat hij dicht, dan weigeren
     collectie-postgres.js en openStroom met PG_ONGEZOND -- GEVOLGEN van de
     sluiting, die hier als verse melding binnenkwamen. Gemeten 9 sep 2026 op 100M
     leden: 45 van de 89 sluitingen droegen die echo, 44 terwijl de poort al dicht
     stond. De schade is dat `reden` de oorzaak kwijtraakt.
     DE GRENS LOOPT LANGS `gezond` EN NIET LANGS DE CODE: komt PG_ONGEZOND binnen
     terwijl de poort OPEN staat, dan is het wel een oorzaak en sluit hij gewoon.
     Er gaat hier dus nooit een poort open. */
  function ongezond(err, bron) {
    if (!actief()) return;
    if (!gezond && err && err.code === 'PG_ONGEZOND') { gevolgen++; return; }
    /* Alleen onze eigen achtergrondmutatie laat het beeld intact. */
    if (bron !== 'achtergrond') resync.eisZwaar();
    gezond = false;
    reden = String((bron ? bron + ': ' : '') + ((err && err.message) || err || 'opslagfout')).slice(0, 240);
    sluitStromen(); planHerstel();
  }

  async function herstelNu() {
    if (!actief()) return true;
    if (herstel) return herstel;
    herstel = slot(async () => {
      const p = motor();
      if (!p) throw new Error('PostgreSQL-motor ontbreekt.');
      do await resync.herstel(p); while (resync.achtergrondOpen());   // en hierna in een adem open
      gezond = true; reden = null; poging = 0; gevolgen = 0;
      context.voltooiAchtergrond();
      return true;
    });
    try { return await herstel; }
    catch (e) {
      gezond = false; reden = 'resync: ' + String(e.message || e).slice(0, 220);
      resync.eisZwaar();   // half toegepast is niet te vertrouwen
      poging++; planHerstel(); throw e;
    } finally { herstel = null; if (!gezond) planHerstel(); }
  }

  function gestart() { if (actief()) { gezond = true; reden = null; poging = 0; gevolgen = 0; if (resync.achtergrondOpen()) ongezond(null, 'opstartmutatie'); } }
  function achtergrondSave() {
    /* Voor ready is een save() startdata en geen runtime-incident. */
    if (!actief() || !motor() || (basisKlaar && !basisKlaar())) return false;
    resync.meldAchtergrond();
    ongezond(new Error('mutatie buiten requestcontext'), 'achtergrond');
    return true;
  }

  /* De commit zelf (collecties + deelnemers): ./verzoekcommit.js. */
  const commits = require('./verzoekcommit')({ motor, slot, state,
    gezond: () => gezond, reden: () => reden, ongezond });
  require('./achtergrondverzoek').koppel({ commits, actief });
  if (actief()) { herkans.koppel({ commits, gezond: () => gezond }); require('./buitenshuis')(); }

  function middleware() {
    if (!actief()) return (_req, _res, next) => next();
    return function postgresWaarheid(req, res, next) {
      const eisGezond = () => { if (!gezond && !vrij(req.path))
        throw Object.assign(new Error(reden || 'PostgreSQL is niet schrijfgezond.'), { code: 'PG_ONGEZOND' }); };
      volgorde.komtAan(req, res);   // wie van dezelfde afzender later kwam, gaat voor (./volgorde.js)
      const r = { req, res, ctx: context.nieuw(req), eindigt: false };
      const buffer = r.buffer = houdVast(r, { eisGezond, stromen });
      /* Client weg: alleen een open stroom stopt; de rest loopt door. */
      const ruim = () => { stromen.delete(res); if (!res.finished && r.ctx.stroom) context.sluit(r.ctx); };
      res.on('close', ruim); naAntwoord(res, () => stromen.delete(res));
      const { status } = res;   // een laat antwoord uit een vorige ronde verandert de status niet
      if (typeof status === 'function') res.status = code => (herkans.vanEerder(r) ? res : status(code));
      res.end = (...args) => {
        if (r.eindigt || herkans.vanEerder(r)) return res;
        r.eindigt = true;
        const ctx = r.ctx;
        // de uitkomst valt een keer, na de laatste ronde: wie erop wacht, staat in ./verzoekuitkomst.js
        Promise.resolve().then(() => context.voer(ctx, () => rondAf(r, args, eisGezond)))
          .then(() => { uitkomst.meld(req, ctx.verzoekGecommit === true); volgorde.klaar(req); return herkans.gelukt(r); },
            e => herkans.mislukt(r, e, () => { uitkomst.meld(req, false); volgorde.klaar(req); return commits.fout(req, res, buffer.end, buffer.herstel, ctx, e); }));
        return res;
      };
      context.voer(r.ctx, next);
    };
  }

  async function rondAf(r, args, eisGezond) {
    const { ctx } = r, status = r.res.statusCode || 200;
    antwoordGegeven(ctx);
    if (ctx.hardeFout) throw ctx.hardeFout;
    eisGezond(); herkans.keur(r, status);
    /* Een redirect kan de succesvolle uitkomst van een mutatie zijn (onder
       meer de SSO-callbacks), dus niet alleen 2xx telt. 4xx/5xx is een rollback
       zonder na-commithaak; alleen wat BIJ die weigering hoort blijft staan. */
    const succes = ctx.werkStaat || (status >= 200 && status < 400);
    if (succes) {
      /* WELKE collecties muteerden hoort in de fout te staan. */
      const stil = context.onbevestigdeWijzigingen(ctx);
      if (stil.length && !ctx.opslaan)
        throw Object.assign(new Error('save() ontbreekt na een mutatie van: ' + namenVan(stil)),
          { code: 'PG_SAVE_ONTBREEKT' });
      await context.draaiVoorCommit(ctx);
      const stil2 = context.onbevestigdeWijzigingen(ctx);
      if (stil2.length && !ctx.opslaan)
        throw Object.assign(new Error('Een voor-commithaak muteerde zonder save(): ' + namenVan(stil2)),
          { code: 'PG_SAVE_ONTBREEKT' });
      if (commits.teCommitten(ctx)) await commits.commit(ctx);
      /* Het spoor van dit verzoek staat vast; een vroege commit uit een
         na-commiteffect hoeft het niet meer mee te nemen (db/verzoekspoor.js). */
      ctx.verzoekGecommit = true;
      context.draaiNaCommit(ctx);
    } else await naWeigering(ctx);
    context.sluit(ctx);
    return r.buffer.verstuur(args);
  }

  function stop() {
    if (timer) clearTimeout(timer);
    timer = null; sluitStromen(); context.annuleerAchtergrond();
  }

  return { middleware, gestart, ongezond, achtergrondSave, achtergrondOpen: resync.achtergrondOpen, herstelNu,
    klaar: () => !actief() || gezond, stand, stop };
};
