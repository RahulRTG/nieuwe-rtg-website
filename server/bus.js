/* Realtime-bus: verbindt de live-verbindingen (SSE) van losse domeinprocessen.

   Zonder REDIS_URL is dit een in-proces bus: publish roept de abonnee meteen
   aan, precies zoals de server het altijd al deed (een proces, gedeeld
   geheugen). Met REDIS_URL lopen de events via Redis pub/sub, zodat een snap,
   belsignaal of melding ook een gebruiker bereikt die met een ander
   domeinproces verbonden is. De domeincode verandert hier niet van: alleen de
   kern kiest welke bus hij gebruikt.

   Elk bericht wordt precies een keer per proces afgeleverd: publish stuurt naar
   het transport (EventEmitter of Redis), dat aan de abonnee levert.
   Bij Redis ontvangt ook het publicerende proces zijn eigen bericht terug, dus
   we leveren nooit apart lokaal af.

   DE ENVELOP (kern/envelop.js) staat NAAST het bericht en niet eromheen: een
   abonnee leest `doel`, `event` en `data` zoals altijd. Een omhullend bericht
   had elke abonnee tegelijk moeten veranderen, en dat gebeurt half.

   DE KETEN LOOPT DOOR, DE REST NIET. Een abonnee draait binnen de envelop van
   het bericht dat hij afhandelt (publiceert hij zelf, dan erft dat de keten),
   en verder in de NULCONTEXT (Fase 2, PR 6, invariant I12): geen handeling,
   geen verzoekframe, geen kostendrager en geen AI-sessie van de publiceerder.
   Over Redis was dat al zo; in proces is `emit` synchroon en droeg de abonnee
   stil de contexten van het verzoek dat publiceerde. Gaat het maken van de
   envelop mis (een actor die een echte naam blijkt), dan gaat het bericht
   ZONDER envelop de deur uit met een waarschuwing -- nooit ten koste van de
   levering. */
const { EventEmitter } = require('events');
const envelop = require('./kern/envelop');
const verzoekcontext = require('./db/verzoekcontext');
const { losVanVerzoek } = require('./lib/losvanverzoek');

/* Gewone, best-effort projectieberichten gaan in een PG-request pas na COMMIT.
   Verlies vraagt client-resync, niet autorisatie. Kritieke intrekkingen kiezen
   bewust `publishDirect`/de duurzame Redis-outbox. */
function naCommit(werk) {
  if (verzoekcontext.haakNaCommit(werk)) return true;
  return werk();
}

const { stempel, inKeten } = require('./bus-envelop')({ envelop, losVanVerzoek });

function maakBus() {
  const url = process.env.REDIS_URL;
  if (url) {
    try {
      const redis = require('./redis');
      const pub = redis.createClient({ url });
      const sub = redis.createClient({ url });
      let klaar = false;
      let pubKlaar = false;
      let subKlaar = false;
      let overvol = false;
      const MAX_WACHT = Math.min(5000, Math.max(10, Number(process.env.RTG_BUS_WACHTRIJ_MAX) || 1000));
      const standWachters = new Set();
      const pubWachtrij = [];      // publishes voor de verbinding klaar is
      const subWachtrij = [];      // subscribes voor de verbinding klaar is
      const stand = () => ({ soort: 'redis', gereed: klaar });
      const meldStand = () => {
        for (const fn of [...standWachters]) { try { fn(stand()); } catch (e) {} }
      };
      const zetKlaar = waarde => {
        const volgend = !!waarde && !overvol;
        if (klaar === volgend) return;
        klaar = volgend; meldStand();
      };
      const wacht = (rij) => {
        if (overvol) return false;
        if (pubWachtrij.length >= MAX_WACHT) {
          overvol = true;
          pubWachtrij.length = 0;       // geen oude gebeurtenissen alsnog loslaten
          zetKlaar(false);
          console.error('[bus] redis-wachtrij vol; bus blijft fail-closed tot procesherstart');
          return false;
        }
        pubWachtrij.push(rij);
        return true;
      };
      const stuur = (kanaal, bericht) => pub.publish(kanaal, JSON.stringify(bericht)).catch(e => {
        zetKlaar(false); wacht([kanaal, bericht]);
        console.warn('[bus] redis publish:', e.message);
      });
      const leegPublicaties = () => {
        if (!klaar || !pubWachtrij.length) return;
        for (const [kanaal, bericht] of pubWachtrij.splice(0)) stuur(kanaal, bericht);
      };
      const hersteld = () => {
        if (pubKlaar && subKlaar && !overvol) { zetKlaar(true); leegPublicaties(); }
      };
      pub.on('ready', () => { pubKlaar = true; hersteld(); });
      sub.on('ready', async () => {
        subKlaar = false;
        try {
          for (const [k, fn] of subWachtrij.splice(0))
            await sub.subscribe(k, m => { try { fn(JSON.parse(m)); } catch (e) {} });
          subKlaar = true; hersteld();
        } catch (e) { subKlaar = false; zetKlaar(false); console.warn('[bus] redis subscribe:', e.message); }
      });
      pub.on('close', () => { pubKlaar = false; zetKlaar(false); });
      sub.on('close', () => { subKlaar = false; zetKlaar(false); });
      pub.on('error', e => { zetKlaar(false); console.warn('[bus] redis pub:', e.message); });
      sub.on('error', e => { zetKlaar(false); console.warn('[bus] redis sub:', e.message); });
      pub.connect().catch(e => console.warn('[bus] redis pub verbinden mislukt:', e.message));
      sub.connect().catch(e => console.warn('[bus] redis sub verbinden mislukt:', e.message));
      console.log('[bus] realtime via Redis:', require('./log-redactie').urlZonderGeheim(url));
      const publiceer = (kanaal, bericht) => {
        const b = stempel(kanaal, bericht);
        return klaar ? stuur(kanaal, b) : wacht([kanaal, b]);
      };
      return {
        soort: 'redis',
        gereed: () => klaar,
        onStand(fn) {
          if (typeof fn !== 'function') return () => {};
          standWachters.add(fn); fn(stand());
          return () => standWachters.delete(fn);
        },
        publish: (kanaal, bericht) => naCommit(() => publiceer(kanaal, bericht)),
        publishDirect: publiceer,
        subscribe(kanaal, fn) {
          const g = inKeten(fn);
          if (klaar) sub.subscribe(kanaal, m => { try { g(JSON.parse(m)); } catch (e) {} })
            .catch(() => { subWachtrij.push([kanaal, g]); subKlaar = false; zetKlaar(false); });
          else subWachtrij.push([kanaal, g]);
        },
        async herhaal(voorvoegsel) {
          if (!klaar) throw new Error('redis-bus niet gereed');
          const uit = []; let cursor = '0';
          do {
            const antwoord = await pub.scan(cursor, String(voorvoegsel) + '*', 200);
            cursor = String(antwoord && antwoord[0] || '0');
            for (const sleutel of (antwoord && antwoord[1]) || []) {
              const tekst = await pub.get(sleutel);
              if (tekst) { try { uit.push(JSON.parse(tekst)); } catch (e) {} }
            }
          } while (cursor !== '0');
          return uit;
        },
        async lees(sleutels) {
          if (!klaar || overvol) throw new Error('redis-bus niet gereed');
          if (!Array.isArray(sleutels) || !sleutels.length || sleutels.length > 2 ||
              sleutels.some(k => typeof k !== 'string' || !k)) throw new Error('ongeldige gerichte Redis-lezing');
          const rijen = await pub.eval('return redis.call("MGET", unpack(KEYS))', sleutels, []);
          if (!klaar || !Array.isArray(rijen) || rijen.length !== sleutels.length)
            throw new Error('gerichte Redis-lezing onvolledig');
          return rijen.map(r => {
            if (r === null) return null; // Redis-nil: de sleutel bestaat niet.
            const waarde = JSON.parse(r);
            if (!waarde || typeof waarde !== 'object' || Array.isArray(waarde))
              throw new Error('ongeldig gericht Redis-record');
            return waarde;
          });
        },
        async bewaar(kanaal, sleutel, bericht, ttlMs) {
          if (!klaar || overvol) throw new Error('redis-bus niet gereed');
          return require('./bus-bewaren')(pub, kanaal, sleutel, stempel(kanaal, bericht), ttlMs);
        }
      };
    } catch (e) {
      /* REDIS_URL betekent dat dit proces deel van een cluster wil zijn. Een
         stille in-procesbus zou dan gezonde readiness veinzen terwijl geen
         enkele intrekking een buur bereikt. Houd exact die stand gesloten. */
      console.error('[bus] redisconfiguratie ongeldig; bus blijft gesloten:', e.message);
      return {
        soort: 'redis', gereed: () => false,
        onStand(fn) { if (typeof fn === 'function') fn({ soort: 'redis', gereed: false }); return () => {}; },
        publish() { return false; }, publishDirect() { return false; }, subscribe() {},
        herhaal: async () => { throw e; }, bewaar: async () => { throw e; }
      };
    }
  }
  const em = new EventEmitter();
  em.setMaxListeners(0);
  const publiceer = (kanaal, bericht) => em.emit(kanaal, stempel(kanaal, bericht));
  return {
    soort: 'in-proces',
    gereed: () => true,
    onStand(fn) { if (typeof fn === 'function') fn({ soort: 'in-proces', gereed: true }); return () => {}; },
    publish: (kanaal, bericht) => naCommit(() => publiceer(kanaal, bericht)),
    publishDirect: publiceer,
    subscribe: (kanaal, fn) => em.on(kanaal, inKeten(fn))
  };
}

module.exports = { maakBus };
