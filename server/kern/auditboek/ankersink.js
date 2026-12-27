/* ============================================================================
   DE BESTEMMINGEN van een anker -- plekken BUITEN de PostgreSQL-trustgrens.

   Een anker in dezelfde database is een tweede regel om te wijzigen (zie
   lib/keten-anker.js). Daarom schrijft het auditboek zijn anker naar een
   `sink`: iets waar de beheerder van de database niet bij kan. Twee soorten:

     mapSink   een map die als write-once bestemming is gemount (een offsite
               share, een WORM-volume, een object-lock mount). Elk anker is een
               EIGEN bestand dat met `wx` wordt aangemaakt en daarna alleen-lezen
               is: een tweede schrijfpoging voor hetzelfde volgnummer faalt,
               tenzij de bytes identiek zijn.
     httpSink  een HTTPS-dienst met POST (toevoegen) en GET (alles teruglezen),
               bedoeld voor een transparantielogboek of object-lock-opslag. De
               lijn draagt een vast token, dus: een hybride sleuteluitwisseling of
               geen verbinding (RTG_TLS_INTERN_VOORKEUR noemt een sink die dat nog
               niet kan).

   WAT DEZE LAAG NIET KAN. Ze kan niet vaststellen dat een map echt ver van de
   database ligt of dat de dienst echt niets kan overschrijven. Dat is een
   inrichtingsvraag; AUDITBOEK.md zegt welke eigenschappen de eigenaar moet
   garanderen. Wel dwingt de verificatie af dat het ANKER zelf niet te vervalsen
   valt (handtekening met een sleutel die niet in de database staat) en dat een
   sink die iets kwijtraakt wordt gezien (twee sinks vergelijken elkaar).
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const { kanoniek } = require('./regel');
const { intern } = require('../../lib/haal');

const BESTAND = /^anker-(\d{12})\.json$/;
const naam = nr => 'anker-' + String(nr).padStart(12, '0') + '.json';

function mapSink(dir) {
  return {
    soort: 'map', naam: 'map:' + path.basename(dir),
    async append(v) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o750 });
      const doel = path.join(dir, naam(v.ankerNr));
      const bytes = kanoniek(v) + '\n';
      let fd;
      try { fd = fs.openSync(doel, 'wx', 0o444); }
      catch (e) {
        if (e.code !== 'EEXIST') throw e;
        if (fs.readFileSync(doel, 'utf8') === bytes) return 'bestond-al:' + naam(v.ankerNr);
        throw Object.assign(new Error('anker ' + v.ankerNr + ' bestaat al met andere inhoud'), { code: 'ANKER_BOTSING' });
      }
      try { fs.writeSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      try { const d = fs.openSync(dir, 'r'); try { fs.fsyncSync(d); } finally { fs.closeSync(d); } } catch (e) { /* map-fsync is best-effort */ }
      return naam(v.ankerNr);
    },
    /* Zou append() hier een bestand kunnen maken? append() maakt de map zelf aan, dus een
       map die er nog niet is telt zoals de eerste map erboven die er wel is. */
    schrijfbaar() {
      for (let d = path.resolve(dir); ; d = path.dirname(d)) {
        try { fs.accessSync(d, fs.constants.W_OK | fs.constants.X_OK); return true; }
        catch (e) { if (e.code !== 'ENOENT') return false; }
      }
    },
    async list() {
      let namen;
      try { namen = fs.readdirSync(dir); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
      return namen.filter(n => BESTAND.test(n)).sort().map(n => {
        const v = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
        if (naam(v.ankerNr) !== n) throw Object.assign(new Error('bestandsnaam wijkt af van inhoud: ' + n), { code: 'ANKER_ONGELDIG' });
        return v;
      });
    }
  };
}

function httpSink(url, { token: ruw, timeoutMs = 5000, lijstMs = 600000 } = {}) {
  if (!/^https:\/\//.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(url))
    throw new Error('Een anker-sink gaat alleen over https (of loopback voor een toets).');
  // Uit een geheimenbestand komt vaak een regeleinde mee; dat hoort niet bij het token.
  const token = String(ruw || '').trim();
  const kop = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) };
  /* De limiet loopt door als de koppen er zijn: maakAnker() wacht op het hele antwoord met
     het ankerslot in de hand. Een token dat niet in een kop past, zou letterlijk in de
     foutmelding van Headers komen. */
  const vraag = async (opties, signal = AbortSignal.timeout(timeoutMs)) => {
    if (/[^\x20-\x7e]/.test(token)) throw new Error('RTG_AUDIT_ANKER_TOKEN bevat een teken dat niet in een kop past');
    return intern(url, { ...opties, headers: kop, signal });
  };
  return {
    soort: 'http', naam: 'http:' + new URL(url).host,
    async append(v) {
      const r = await vraag({ method: 'POST', body: kanoniek(v) });
      if (r.status !== 200 && r.status !== 201) throw new Error('anker-sink antwoordde ' + r.status);
      const j = await r.json().catch(() => ({}));
      if (typeof j.ontvangst !== 'string' || !j.ontvangst) throw new Error('anker-sink gaf geen ontvangstbewijs');
      return j.ontvangst;
    },
    async list() {
      /* De lijst groeit elk kwartier, dus hier telt de stilte en niet de duur: wie blijft
         sturen mag doorgaan, tot `lijstMs`. Geteld in tikken, want tijdens een lange
         berekening hier komt er ook niets binnen, en dat is dan maar een tik. */
      const stop = new AbortController();
      let stil = 0;
      const klok = setInterval(() => { if (++stil > 5) stop.abort(new Error('anker-sink stuurde ' + timeoutMs + ' ms lang niets')); }, timeoutMs / 5);
      const stukken = [];
      let status;
      try {
        const r = await vraag({ method: 'GET' }, AbortSignal.any([stop.signal, AbortSignal.timeout(lijstMs)]));
        status = r.status;
        if (status === 200) for await (const deel of r.body) { stil = 0; stukken.push(deel); }
        else if (r.body) await r.body.cancel();
      } catch (e) { throw stop.signal.aborted ? stop.signal.reason : e; } finally { clearInterval(klok); }
      if (status !== 200) throw new Error('anker-sink antwoordde ' + status);
      const j = JSON.parse(Buffer.concat(stukken).toString('utf8'));
      if (!Array.isArray(j.verklaringen)) throw new Error('anker-sink gaf geen lijst');
      return j.verklaringen;
    }
  };
}

/* Alleen voor toetsen: een sink in het geheugen die een storing kan spelen. */
function geheugenSink(naamTekst = 'geheugen') {
  const opslag = new Map();
  const s = { soort: 'geheugen', naam: naamTekst, kapot: false, opslag,
    async append(v) {
      if (s.kapot) throw new Error('sink onbeschikbaar');
      const b = kanoniek(v), oud = opslag.get(v.ankerNr);
      if (oud && oud !== b) throw Object.assign(new Error('anker bestaat al'), { code: 'ANKER_BOTSING' });
      opslag.set(v.ankerNr, b); return 'mem:' + v.ankerNr;
    },
    async list() { if (s.kapot) throw new Error('sink onbeschikbaar'); return [...opslag.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => JSON.parse(b)); }
  };
  return s;
}

/* Sinks uit de omgeving. Geen enkele = leeg; de aanroeper beslist wat dat betekent. */
const delen = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
const sinksUitOmgeving = (env = process.env) => [...delen(env.RTG_AUDIT_ANKER_DIRS).map(d => mapSink(d)),
  ...delen(env.RTG_AUDIT_ANKER_URLS).map(u => httpSink(u, { token: env.RTG_AUDIT_ANKER_TOKEN || '' }))];
const aantalInOmgeving = (env = process.env) => delen(env.RTG_AUDIT_ANKER_DIRS).length + delen(env.RTG_AUDIT_ANKER_URLS).length;

module.exports = { mapSink, httpSink, geheugenSink, sinksUitOmgeving, aantalInOmgeving, naam };
