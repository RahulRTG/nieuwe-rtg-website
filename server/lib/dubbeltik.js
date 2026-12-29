/* ============================================================================
   DE DUBBELTIK -- een herhaald schrijfverzoek doet het werk één keer.

   Deze transportlaag deelt antwoorden binnen één proces. Geld houdt zijn
   duurzame domeinontvangst. Diner hervat dezelfde kast na zijn actuele deur,
   achter idem-poort; ook een wachtende herhaling hercontroleert toegang.

   DRIE GRENZEN, EN ZE STAAN HIER OMDAT ZE ANDERS ONZICHTBAAR ZIJN.

   1. ALLEEN MET EEN SLEUTEL van de aanroeper (`idem` of `idempotentieSleutel`
      in het lijf, of de kop `Idempotency-Key`). Zonder sleutel verandert er
      niets, en dat is met opzet: twee identieke verzoeken zonder sleutel MOGEN
      twee notities zijn. Wie dat blind samenvouwt, breekt "voeg tweemaal
      hetzelfde toe" voor iedereen.

   2. IN HET GEHEUGEN VAN ÉÉN PROCES. Na een herstart is de kast leeg, en
      instance B kent de sleutel van instance A niet. Voor geld is dat niet goed
      genoeg -- daarom blijft idem.js daar staan, mét duurzame commit. Voor "maak
      een agenda-item" is het de juiste maat: het venster van een dubbeltik is
      seconden.

   3. EEN ANDER LIJF ONDER DEZELFDE SLEUTEL WORDT DOORGELATEN, niet geweigerd.
      Verleidelijk om daar 409 op te geven (idem.js doet dat), maar die laag weet
      WELKE velden het verzoek bepalen; deze niet. Een geldroute mag een andere
      omschrijving bij dezelfde betaling krijgen, en een 409 daarop zou werkende
      apps breken. Doorlaten is hier precies wat er vandaag ook gebeurt.

   WAT ER NIET WORDT BEWAARD: alles wat geen 2xx is (een mislukte poging hoort
   herhaalbaar te zijn), een 2xx die toch een 503 werd (./eindstatus.js) en
   alles wat niet via res.json gaat. Zie
   server/opzet/poortwachters.js voor waarom deze laag NA de compressie hangt --
   dat kostte negentien stil onbeschermde routes.
   ========================================================================== */
'use strict';

const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');
const klok = require('./klok');
const { naAntwoord } = require('./antwoord-einde');
const { bewaarBijEind } = require('./eindstatus');   // N11: pas bij de eindstatus
/* De kast met zijn drie grenzen (tijd, aantal, bytes) staat in
   ./dubbeltikkast.js: dat is geheugenbeheer en niet verzoekafhandeling, en het
   is daar los te toetsen zonder server. */
const { maakKast } = require('./dubbeltikkast');

const SCHRIJFT = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/* De sleutelvelden gaan NIET mee in de afdruk: ze zijn de sleutel, niet het
   verzoek. Zonder deze uitzondering zou elke afdruk per definitie kloppen en
   zou punt 3 hierboven nooit afgaan. */
const SLEUTELVELDEN = new Set(['idem', 'idempotentieSleutel', 'idempotencyKey']);

function canoniek(waarde) {
  const orden = (v) => {
    if (Array.isArray(v)) return v.map(orden);
    if (v && typeof v === 'object') {
      const uit = {};
      for (const k of Object.keys(v).sort()) if (!SLEUTELVELDEN.has(k) && v[k] !== undefined) uit[k] = orden(v[k]);
      return uit;
    }
    return v;
  };
  try { return JSON.stringify(orden(waarde)); } catch (e) { return ''; }
}

const hash = (tekst) => crypto.createHash('sha256').update(String(tekst)).digest('hex').slice(0, 32);

function sleutelUit(req) {
  const lijf = req.body && typeof req.body === 'object' ? req.body : {};
  const ruw = lijf.idem || lijf.idempotentieSleutel || lijf.idempotencyKey || req.get('idempotency-key');
  if (!ruw || typeof ruw !== 'string') return null;
  const s = ruw.trim();
  /* Een sleutel van één teken is geen sleutel maar een botsing die staat te
     wachten: twee gebruikers die allebei "1" sturen. De ondergrens is laag
     gehouden omdat bestaande apps korte prefixen gebruiken ('bv-<ref>'). */
  return s.length >= 6 && s.length <= 200 ? s : null;
}

/* WIE de herhaling stuurt hoort in de sleutel. Deze laag draait VOOR de
   inlogcontrole, dus er is nog geen account -- wel de aangeboden legitimatie.
   Die gaat er gehasht in: twee leden die dezelfde sleutel kiezen krijgen zo
   nooit elkaars antwoord te zien, en er staat geen token in het geheugen. */
function wieHash(req) {
  const kop = req.get('authorization') || '';
  const koek = req.get('cookie') || '';
  if (kop || koek) return hash(kop + '|' + koek);
  return hash('ip|' + (req.ip || ''));
}

function maakDubbeltik(opties) {
  const o = opties || {};
  const nu = o.nu || klok.nu;
  const overslaan = o.overslaan || (() => false);
  const log = o.log || null;

  const kast = maakKast({ ttlMs: o.ttlMs, max: o.max, maxBytes: o.maxBytes, nu });
  const gemist = new Set();  // paden die al een keer door de finish-haak gemeld zijn
  const staat = { gezien: 0, herhaald: 0, doorgelaten: 0, bewaard: 0, gemist: 0 };

  function wek(rij, uitslag) {
    const wachters = rij.wachters;
    rij.wachters = [];
    for (const w of wachters) { try { w(uitslag); } catch (e) { /* een wachter mag de rest niet meenemen */ } }
  }

  function herhaal(res, rij) {
    staat.herhaald++;
    res.set('x-rtg-herhaald', '1');
    const data = rij.data;
    /* `herhaald: true` is het merk waaraan zowel een client als de idemproef
       ziet dat de server de herhaling zelf herkende -- een mededeling, geen
       gevolgtrekking uit een vergelijking. Bij een lijst kan dat merk niet in
       het lijf; dan doet de kop het werk. */
    if (data && typeof data === 'object' && !Array.isArray(data)) return res.status(rij.status).json(Object.assign({}, data, { herhaald: true }));
    return res.status(rij.status).json(data);
  }

  function middleware() {
    return function dubbeltik(req, res, next, toegang = null) {
      if (!SCHRIJFT.has(req.method)) return next();
      const ontvangst = require('./ontvangst-operatiepad');
      if (!toegang && ontvangst(req.path)) {
        if (ontvangst.naGastToegang(req.path)) {
          // Behoud de montagevolgorde: eerst idem-poort, dan dezezelfde kast.
          const ervoor = req.idemNaToegang;
          req.idemNaToegang = (controle, vervolg) => {
            if (typeof controle !== 'function') throw new TypeError('Actuele toegangscontrole vereist.');
            const daarna = () => dubbeltik(req, res, vervolg, controle);
            return ervoor ? ervoor(controle, daarna) : daarna();
          };
        }
        return next();
      }
      if (overslaan(req)) return next();
      const mag = () => { try { return !toegang || toegang() === true; } catch (_) { return false; } };
      const geweigerd = () => res.status(403).json({ code: 'toegang-veranderd',
        error: 'Je toegang is gewijzigd. Open deze handeling opnieuw.' });
      if (!mag()) return geweigerd();
      const sleutel = sleutelUit(req);
      if (!sleutel) return next();

      const id = wieHash(req) + ':' + hash(req.method + ' ' + req.path + ' ' + sleutel);
      const afdruk = hash(canoniek(req.body));
      staat.gezien++;

      const bestaand = kast.haal(id);
      if (bestaand) {
        if (bestaand.afdruk !== afdruk) { staat.doorgelaten++; return next(); }   // grens 3
        if (bestaand.klaar) return herhaal(res, bestaand);
        /* IN VLUCHT. Het eerste verzoek is nog bezig; het tweede wacht op diens
           uitslag. Zonder dit venster passen twee gelijktijdige verzoeken er
           allebei doorheen -- precies waar een dubbeltik uit bestaat. */
        return bestaand.wachters.push(AsyncLocalStorage.bind((uitslag) => {   // in zijn EIGEN verzoek
          if (!mag()) return geweigerd();
          if (uitslag && uitslag.klaar) return herhaal(res, uitslag);
          dubbeltik(req, res, next, toegang);   // de eerste mislukte; weer door de poort, er kunnen er meer wachten
        }));
      }

      const rij = kast.zet(id, { afdruk, klaar: false, status: 200, data: null, at: nu(), wachters: [] });

      const echteJson = res.json.bind(res);
      res.json = (data) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const bewaar = () => {
            rij.status = res.statusCode; rij.data = data; rij.klaar = true; rij.at = nu();
            staat.bewaard++;
            wek(rij, rij);
          };
          bewaarBijEind(res, bewaar);
        }   // geen 2xx: de rij valt vrij als dit antwoord echt vertrekt (hieronder)
        return echteJson(data);
      };
      // na een eerste keer kan er al een nieuw verzoek op deze plek staan: alleen de eigen rij gaat weg
      const laatVrij = () => { if (kast.haal(id) === rij) kast.verwijder(id); wek(rij, null); };
      /* Geen 2xx, geen JSON-antwoord (download, redirect, stream) of een verbinding
         die afbreekt: dan is er niets om te herhalen, en een rij die voor eeuwig
         "in vlucht" staat zou elke volgende poging laten hangen. */
      naAntwoord(res, () => {
        if (rij.klaar) { kast.meet(id, res.getHeader && res.getHeader('content-length')); return; }
        laatVrij();
        /* EN ALS ER WEL EEN GESLAAGD ANTWOORD WAS, ZEG HET DAN. Dit is de fout
           die deze laag bijna stil om zeep hielp: jsonGzip() verving res.json NA
           de dubbeltik en stuurde grote antwoorden via res.send, zodat er niets
           te bewaren viel -- alleen bij antwoorden boven de kilobyte, alleen bij
           clients die compressie vragen. Een beschermlaag die onder die
           voorwaarden stil afhaakt, is erger dan geen beschermlaag. Dus: één
           melding per pad, niet per verzoek, want een storm helpt niemand. */
        if (res.statusCode >= 200 && res.statusCode < 300 && !gemist.has(req.path)) {
          gemist.add(req.path);
          staat.gemist++;
          const zin = '[dubbeltik] ' + req.method + ' ' + req.path + ' gaf een geslaagd antwoord buiten res.json om; ' +
            'deze route is NIET tegen dubbeltik beschermd. Staat er een nieuwe res.json-wikkel na de dubbeltik?';
          if (log && typeof log.warn === 'function') log.warn(zin); else console.warn(zin);
        }
      });
      res.on('close', () => { if (!rij.klaar) laatVrij(); });
      next();
    };
  }

  return { middleware, staat: () => Object.assign({}, kast.stand(), staat), veeg: kast.veeg, kast };
}

module.exports = { maakDubbeltik, canoniek, sleutelUit, SCHRIJFT };
