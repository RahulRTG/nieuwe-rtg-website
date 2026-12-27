/* De live PostgreSQL-waarheidsgrens: requestcommit vóór antwoord, een echte
   write-health toestand en volledige resync vóór verkeer weer open gaat. */
'use strict';

const context = require('./verzoekcontext');
const { naAntwoord } = require('../lib/antwoord-einde');
/* Fout -> antwoord + serverlog: ./opslagfout.js (raakt geen toestand hier). */
const { foutAntwoord, namenVan } = require('./opslagfout');

module.exports = function maakPostgresVerzoeken(o) {
  const { store, db, state, motor, slot, topUp, extern, basisKlaar } = o;
  let gezond = false, reden = 'PostgreSQL wordt geladen', herstel = null;
  let timer = null, poging = 0, achtergrondOpen = false;
  /* Onderdrukte gevolgen van de al gesloten poort (zie ongezond). */
  let gevolgen = 0;
  /* Hoeveel er heringelezen moet worden voor de poort open mag (./resync.js):
     onze eigen achtergrondmutatie hoeft niet de hele kast opnieuw te lezen. */
  const resync = require('./resync')({ state, topUp, extern });
  const stromen = new Set();
  const actief = () => store === 'postgres';
  const vrij = p => p === '/api/health' || p === '/api/ready' ||
    String(p || '').startsWith('/api/techniek') || String(p || '').startsWith('/api/cluster');

  function stand() {
    return Object.assign({ writeHealthy: !actief() || gezond, reden: gezond ? null : reden, gevolgen }, resync.stand());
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
      /* Geen HTTP-bevestiging, maar wel als één collectiebundel gecommit. */
      if (achtergrondOpen) {
        const w = p.openstaandeWijzigingen(state.getRuweData());
        if (w.length) await p.commitVerzoek(state.getRuweData(), w);
        achtergrondOpen = false;
      }
      await resync.voer(p);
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

  function gestart() { if (actief()) { gezond = true; reden = null; poging = 0; gevolgen = 0; if (achtergrondOpen) ongezond(null, 'opstartmutatie'); } }
  function achtergrondSave() {
    /* Pre-ready is de motor al verbonden voor de startupmigraties; een timer/save
       is dan startdata en geen runtime-incident. */
    if (!actief() || !motor() || (basisKlaar && !basisKlaar())) return false;
    achtergrondOpen = true;
    context.beginAchtergrond();
    ongezond(new Error('mutatie buiten requestcontext'), 'achtergrond');
    return true;
  }

  /* De commit zelf (collecties + deelnemers): ./verzoekcommit.js. */
  const commits = require('./verzoekcommit')({ motor, slot, state,
    gezond: () => gezond, reden: () => reden, ongezond });
  require('./achtergrondverzoek').koppel({ commits, actief });

  function middleware() {
    if (!actief()) return (_req, _res, next) => next();
    return function postgresWaarheid(req, res, next) {
      const ctx = context.nieuw(req);
      const echtEnd = res.end.bind(res);
      const echtWrite = typeof res.write === 'function' ? res.write.bind(res) : null;
      const echtWriteHead = typeof res.writeHead === 'function' ? res.writeHead.bind(res) : null;
      const echtFlush = typeof res.flushHeaders === 'function' ? res.flushHeaders.bind(res) : null;
      const gebufferd = [];
      let eindigt = false;
      let hersteld = false;
      const herstel = () => {
        if (hersteld) return;
        hersteld = true; res.end = echtEnd;
        if (echtWrite) res.write = echtWrite;
        if (echtWriteHead) res.writeHead = echtWriteHead;
        if (echtFlush) res.flushHeaders = echtFlush;
      };
      const stroomMagOpen = () => (req.method === 'GET' || req.method === 'HEAD') &&
        !ctx.opslaan && !ctx.voorCommit.length && !context.heeftDeelnemers(ctx) &&
        !context.onbevestigdeWijzigingen(ctx).length;
      const openStroom = (soort, args) => {
        if (!stroomMagOpen()) return false;
        if (!gezond && !vrij(req.path)) throw Object.assign(
          new Error(reden || 'PostgreSQL is niet schrijfgezond.'), { code: 'PG_ONGEZOND' });
        ctx.stroom = true; stromen.add(res); herstel();
        if (soort === 'flush') echtFlush(); else echtWrite(...args);
        return true;
      };
      if (echtWriteHead) res.writeHead = (status, arg2, arg3) => {
        res.statusCode = status;
        const koppen = typeof arg2 === 'string' ? arg3 : arg2;
        if (typeof arg2 === 'string') res.statusMessage = arg2;
        if (Array.isArray(koppen)) {
          for (let i = 0; i + 1 < koppen.length; i += 2) res.setHeader(koppen[i], koppen[i + 1]);
        } else if (koppen) for (const k of Object.keys(koppen)) res.setHeader(k, koppen[k]);
        return res;
      };
      if (echtFlush) res.flushHeaders = () => {
        if (openStroom('flush')) return;
        /* flushHeaders is geen cosmetische hint: de aanroeper verklaart dat
           vanaf dit punt een langlevend antwoord begint. Wanneer eerdere
           middleware in hetzelfde GET-verzoek toch een opslagmutatie heeft
           klaargezet, kan die stroom nooit veilig tot de latere end()/COMMIT
           wachten. Stil bufferen zou de client onbeperkt laten hangen. */
        if (req.method === 'GET' || req.method === 'HEAD') {
          const e = new Error('Een antwoordstroom kan niet openen na een onbevestigde opslagmutatie.');
          e.code = 'PG_STREAM_MUTATIE';
          throw e;
        }
        /* Een gewone muterende response mag flushHeaders aanroepen, maar de
           echte kop blijft tot de latere requestcommit gebufferd. */
        ctx.koppenGevraagd = true;
      };
      if (echtWrite) res.write = (...a) => {
        if (openStroom('write', a)) return true;
        gebufferd.push(a); return true;
      };
      /* Haakt de client af, dan eindigt hier alleen een open stroom; de rest loopt door tot zijn end(). */
      const ruim = () => { stromen.delete(res); if (!res.finished && ctx.stroom) context.sluit(ctx); };
      res.on('close', ruim); naAntwoord(res, () => stromen.delete(res));
      res.end = (...args) => {
        if (eindigt) return res;
        eindigt = true;
        Promise.resolve().then(() => context.voer(ctx, async () => {
          const status = res.statusCode || 200;
          if (ctx.hardeFout) throw ctx.hardeFout;
          if (!vrij(req.path) && !gezond)
            throw Object.assign(new Error(reden || 'PostgreSQL is niet schrijfgezond.'), { code: 'PG_ONGEZOND' });
          /* Een redirect kan de succesvolle uitkomst van een mutatie zijn
             (onder meer de SSO-callbacks). De opslagbeslissing volgt daarom
             het verzoekresultaat, niet alleen de 2xx-familie. 4xx/5xx blijven
             een rollback/discard en voeren ook geen na-commithaak uit. */
          const succes = status >= 200 && status < 400;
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
          }
          context.sluit(ctx);
          herstel();
          for (const a of gebufferd) echtWrite(...a);
          return echtEnd(...args);
        })).catch(e => foutAntwoord(req, res, echtEnd, herstel, ctx, e));
        return res;
      };
      context.voer(ctx, next);
    };
  }

  function stop() {
    if (timer) clearTimeout(timer);
    timer = null; sluitStromen(); context.annuleerAchtergrond();
  }

  return { middleware, gestart, ongezond, achtergrondSave, herstelNu,
    klaar: () => !actief() || gezond, stand, stop };
};
