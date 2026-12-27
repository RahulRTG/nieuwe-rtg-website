/* ============================================================================
   DE MELDINGENLAAG: wie krijgt waarvan bericht, en langs welke weg.

   Hoort bij ./diensten.js. Daar staat de infrastructuur (bus, sse, geo,
   ledengids); hier staat het BELEID -- welke meldingen er zijn, wie ze krijgt,
   en dat een lid ze kan uitzetten.

   Twee regels die hier hun eigen plek hebben: een lid dat een soort melding
   heeft uitgezet krijgt hem ook niet als push, en een verlopen push-abonnement
   (404 of 410) wordt meteen opgeruimd en niet eeuwig herhaald.

   De naad is nagemeten met scripts/blokscan.js: veertien namen erdoor, zes
   terug, nul draden.
   ========================================================================== */
'use strict';
const verraad = require('../lib/verraad');
const verzoekcontext = require('../db/verzoekcontext');
const meldingsprojectie = require('./meldingsprojectie');

module.exports = function maakMeldingen(deps) {
  const {
    DEMO, GIDS_SEED_TIERS, PERSONAS, accounts, bewerkCollectie, bus, crypto, db, eigenaar,
    ensureSupplierDefaults, save, sessions, tokenHash, webpush, nextSseId
  } = deps;
  const lidWeg = require('../kern/lidweg')(accounts);
  // Deze bestaande opslagdeur blijft de enige eigenaar van de abonnementen.
  // De bezorger krijgt alleen lezen en verlopen endpoint verwijderen mee.
  const { sendPush, sendPushToUser } = require('./push')({ webpush,
    gebruikers: {
      lees: id => db.data.pushSubsUser[id] || [],
      verwijder(id, endpoint) {
        db.data.pushSubsUser[id] = (db.data.pushSubsUser[id] || []).filter(s => s.endpoint !== endpoint);
        save();
      }
    },
    passen: {
      lees: tier => db.data.pushSubs[tier] || [],
      verwijder(tier, endpoint) {
        db.data.pushSubs[tier] = (db.data.pushSubs[tier] || []).filter(s => s.endpoint !== endpoint);
        save();
      }
    }
  });
/* DE PASSEN ZIJN DE ENIGE BROADCAST-DOELEN. Een lid-SLEUTEL ('user-<id>') is in
   productie nooit een van deze waarden; een persoonlijke melding die per ongeluk
   een pas als bestemming kreeg, mag daarom nooit als tier-broadcast de deur uit.
   In DEMO valt de sleutel van een persona wél samen met zijn pas (één persona
   per pas, dus geen cross-member-lek) -- die blijft dus persoonlijk bezorgd. */
const BROADCAST_TIERS = new Set(['rtg', 'lifestyle', 'business', 'guest']);
function initRealtime() {
  /* accounts gaat mee omdat de opruiming van testzaken buiten Magnaat Test ook
     het personeel van die zaken uit de identiteitskluis moet halen. */
  require('../kern/initdata')({ db, save, crypto, sessions, tokenHash, ensureSupplierDefaults, webpush, DEMO, PERSONAS, GIDS_SEED_TIERS, accounts });
}

// stuur een sync-signaal naar één of meer tiers (open schermen herladen data)
function broadcastSync(tiers, scope) {
  // alleen de naam van een scherm: geen inhoud, dus intern en geen persoonsgegeven
  bus.publish('sse', { doel: 'tier', match: [...tiers], event: 'sync', data: { scope },
    envelop: { classificatie: 'intern' } });
}

/* notificeer EEN BESTEMMING: opslaan, naar open schermen sturen én web-push.
   De bestemming is normaal de SLEUTEL van een lid ('user-<id>'); dan is het een
   persoonlijke melding. Een pas als bestemming is in productie geen geldige
   persoonlijke bestemming (zie BROADCAST_TIERS) -- wie werkelijk alle leden van
   een pas wil bereiken, gebruikt notify.broadcast(). */
function notify(dest, note) {
  return meld(dest, note, save);
}
/* EXPLICIETE BROADCAST naar alle leden van een pas. De enige weg waarlangs een
   melding in de gedeelde tier-bak terechtkomt met `broadcast: true`, en dus de
   enige die meldingenVan aan iedereen van die pas toont. Bestaat opzettelijk
   als aparte functie: een broadcast is een BESLUIT, geen bijwerking van een
   verkeerd meegegeven bestemming. */
notify.broadcast = (tier, note) => meld(tier, note, save, { broadcast: true });
notify.wisFluister = require('./meldingenwissen')({ db, DEMO, gedeeldePassen: BROADCAST_TIERS });
/* Alleen voor callers die hun domeinmutatie al zelf hebben bewaard. De gewone
   ingang behoudt de brede save, zodat bestaande impliciete writes niet vervallen. */
notify.alleenMelding = (dest, note) => meld(dest, note,
  () => save.sleutels ? save.sleutels(['notifications']) : save());
/* ALS DE HANDELING AL VASTLIGT. Een gewone melding gaat pas met het antwoord de
   opslag in, en botst zij daar, dan mislukt het hele antwoord: het lid leest "laad
   opnieuw" terwijl zijn wijziging al staat. Deze berichten hebben hun eigen
   vastlegging, samen in een keer, en gaan daarna meteen de deur uit. Lukt het niet,
   dan gooit hij; wie hem aanroept beslist wat dat betekent.
   Lag er in dit verzoek al een gewone melding klaar, dan gaan deze daarmee mee: een
   eigen vastlegging zou die eerste stil weggooien (db/verzoekcontext, eigenCommit). */
notify.vast = async lijst => {
  const post = lijst.map(([dest, note]) => maak(dest, note)).filter(m => m.dest), ctx = verzoekcontext.huidige();
  if (!post.length) return;
  if (ctx && ctx.open && ctx.vakken.has('notifications')) { for (const m of post) leg(db.data.notifications, m); save(); post.forEach(bezorg); return; }
  await bewerkCollectie('notifications', bak => { for (const m of post) leg(bak, m); });
  verzoekcontext.zonder(() => post.forEach(bezorg));
};
/* EEN STAPEL [bestemming, melding] IN EEN TRANSACTIE, voor een klok: save() buiten een
   verzoek zet met PostgreSQL het hele platform even op slot (db/postgres-verzoeken.js). */
notify.stapel = async (stapel) => {
  const klaar = stapel.map(([dest, note]) => maak(dest, note)).filter(m => m.dest);
  if (klaar.length) await bewerkCollectie('notifications', bak => { for (const m of klaar) leg(bak, m); });
  klaar.forEach(bezorg);
  return klaar.length;
};
function meld(dest, note, bewaar, opties) {
  const m = maak(dest, note, opties);
  if (!m.dest) return m.n;
  leg(db.data.notifications, m);
  bewaar();
  bezorg(m);
  return m.n;
}
function leg(bak, { dest, n }) { bak[dest] = [n, ...(bak[dest] || [])].slice(0, 40); }
/* Van een melding die (nog) nergens heen gaat is `dest` leeg. */
function maak(dest, note, opties) {
  /* DE TWEEDE HELFT VAN DE CRASHGRENS `na-commit-voor-bericht`, en dat er twee
     helften zijn is zelf de vondst. ./meldaan.js draagt dezelfde injectie; de
     eerste ronde zette hem alleen daar, en op /api/supplier/facturen/maak sloeg
     hij nooit toe -- die route meldt via DEZE schrijver
     (kern/facturatie/seinen.js roept `notify(f.koper.key, ...)`).

     Er zijn dus twee wegen naar db.data.notifications, en een injectie in een
     ervan meet de helft terwijl zij de hele grens belooft. Dat de twee wegen
     bestaan is een bekende naad (zie de kop van ./meldaan.js); die samenvoegen
     is een eigen opdracht en geen bijvangst van de crash-as. Tot die er is,
     hangt de haak op ALLEBEI -- liever twee eerlijke seams dan een grens die
     stil de helft mist. */
  if (verraad.sla('sterf-voor-bericht')) {
    try { process.kill(process.pid, 'SIGKILL'); } catch (e) { process.abort(); }
  }
  /* EEN MELDING IS EEN OBJECT ({ title, body, ... }), NOOIT EEN LOSSE TEKST.
     Acht plekken gaven hier een tekst mee; `...note` spreidde die in losse
     letters ({0:'K',1:'l',...}), zodat de melding leeg aankwam -- en een ervan
     schreef in een bak 'kantoor' die geen enkele lezer heeft. Besluit van
     4 oktober 2026: weigeren in plaats van omzetten, zodat elke aanroeper zelf
     kiest of hij op een pas of op een lid meldt (zie ./meldaan.js).
     test/notify-vorm.test.js houdt ook de bron schoon. */
  if (!note || typeof note !== 'object' || Array.isArray(note))
    throw new TypeError('notify() verwacht een melding als object ({ title, body }), geen ' + (Array.isArray(note) ? 'lijst' : typeof note) + '.');
  const n = { id: crypto.randomBytes(4).toString('hex'), read: false, at: new Date().toISOString(), ...meldingsprojectie(note) };
  dest = (dest == null) ? dest : String(dest);
  if (!dest || lidWeg(dest)) return { n };   // geen bestemming, of een gewist lid
  // meldingsvoorkeuren (kern/ervaring.js): een uitgezette scope wordt niet
  // opgeslagen en niet gepusht; zonder voorkeur staat alles aan
  const vk = (db.data.meldingVoorkeur || {})[dest];
  if (n.scope && vk && vk[n.scope] === false) return { n };

  const naarTier = BROADCAST_TIERS.has(dest);
  const broadcast = !!(opties && opties.broadcast) && naarTier;

  /* FAIL-CLOSED: een pas als bestemming ZONDER expliciete broadcast is in
     productie een persoonlijke melding die per ongeluk naar een pas ging. Hem
     in de gedeelde tier-bak leggen of per tier uitzenden zou hem aan alle leden
     van die pas tonen -- precies de lek die blocker 2 sluit. We bewaren en
     bezorgen hem dan niet (de aanroeper hoort de ledensleutel mee te geven).
     In DEMO valt de sleutel van een persona samen met zijn pas; daar is het wél
     de bedoelde persoon en geen gedeelde bak, dus die weg blijft open. */
  if (naarTier && !broadcast && !DEMO) return { n };

  // Zorgmeldingen zijn uitsluitend persoonlijk, nooit een pas-broadcast.
  if (broadcast && n.scope === 'care') return { n };
  if (broadcast) n.broadcast = true;   // alleen zetten als het er is: geen `broadcast: undefined` in de vorm
  return { dest, n, broadcast };
}
function bezorg({ dest, n, broadcast }) {
  if (broadcast) {
    // bewuste broadcast naar alle leden van een pas
    bus.publish('sse', { doel: 'tier', match: [dest], event: 'notify', data: n,
      envelop: { classificatie: 'intern' } });
    sendPush(dest, n);
  } else {
    /* PERSOONLIJK: naar precies één sessiesleutel (in demo valt die samen met de
       pas). Zelfde weg als sseToCustomer: doel 'key', met een buffer-id. */
    bus.publish('sse', { doel: 'key', match: dest, event: 'notify', data: n,
      id: nextSseId ? nextSseId() : undefined, envelop: { classificatie: 'persoonsgegeven' } });
    try { sendPush(dest, n); } catch (e) { /* push mag een melding niet tegenhouden */ }
    const m = /^user-(.+)$/.exec(dest);
    if (m) { try { sendPushToUser(m[1], n); } catch (e) {} }
  }
}

/* Beveiligingsmeldingen (inbraakdetectie) voor het technische bord. Een kritieke
   melding gaat meteen naar de eigenaar: web-push op zijn telefoon en een e-mail. */
function eigenaarAccount() {
  // Hetzelfde adres als de boardroom- en kantoorpoort gebruiken (kern/eigenaar.js).
  // Stond hier eerder een eigen voorbeeldadres, waardoor de meldingen bij een
  // ander account uitkwamen dan de poort als eigenaar herkende.
  try { return accounts.findByLogin(eigenaar.eigenaarEmail()); } catch (e) { return null; }
}

  return {
    broadcastSync, eigenaarAccount, initRealtime, notify, sendPush, sendPushToUser
  };
};
