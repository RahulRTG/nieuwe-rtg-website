/* WAT EEN WEIGERING NALAAT.

   Op PostgreSQL bewaart een verzoek dat met een weigering eindigt (4xx of 5xx) niets: half
   werk hoort niet te blijven staan. Maar sommige regels horen juist BIJ die weigering. Een
   foute inlog hoort in het inlogspoor, een reeks foute inlogs op het veiligheidsbord, en een
   bron die daarop in quarantaine gaat moet daar ook blijven. SQLite en JSON kennen die grens
   niet: daar staat iets zodra save() klaar is. Hier moet de code het dus zeggen.

   Drie vormen, en twee verklaringen. Slaagt het verzoek, dan liggen ze gewoon met het verzoek
   vast. Eindigt het in een weigering, dan krijgen ze een eigen vastlegging op de verse stand,
   VOOR het antwoord weggaat: wie meteen opnieuw klopt, treft het al aan.

   - `blijvend(fn)` draait fn nu, en na een weigering nog een keer (de eerste is dan weg).
     Voor kale wijzigingen: een spoorregel, een gebruikte uitdaging, een vrijgegeven plek.
   - `bijWeigering(fn)` draait fn alleen na een weigering. Voor een regel die het verzoek zelf al schreef en
     waarvan het de uitslag las, zoals het spoor van een machtiging.
   - `aanHetEind(fn)` draait fn een keer, als het verzoek zijn antwoord al heeft. Voor een
     melding die ook iets BUITEN de opslag doet: die hoort niet twee keer de deur uit.
   - `werkStaat()` zegt dat dit verzoek zijn werk AF heeft, al is het antwoord een 4xx: de
     bestelling staat, alleen het tijdslot is vol. Dan ligt alles vast alsof het slaagde.
     Alleen voor een route die dat in haar antwoord ook zegt.
   - `nuVast(bewerkCollectie, vorm, keur, stap, mee)` legt wat dit verzoek in DIE collecties al veranderde meteen
     vast, met zijn spoor. `keur` ziet de stand onder het slot en mag met een fout nee zeggen. Voor wat zeker moet staan voordat er buiten het huis iets gebeurt:
     een betaling voordat de bank wordt gebeld. Het blijft staan, wat het antwoord ook wordt.
     Lees je rij daarna opnieuw: wat je van ervoor vasthoudt, gaat pas aan het eind mee. `stap` is de
     sleutel van die stap, als dezelfde stap nog eens zetten niets verandert (./vroegestap.js), en `mee`
     noemt collecties waarvan het werk van dit verzoek er als spoor in meegaat (./verzoekspoor.js).

   Buiten een verzoek, en op de andere opslagen, draait fn meteen en een keer. Botst of faalt
   de commit van het verzoek zelf, dan is er niets gebeurd en doet de klant het opnieuw; dan
   blijft hier ook niets staan.

   WEIGERINGEN DIE TEGELIJK KOMEN DELEN EEN VASTLEGGING. Zonder dat zou een reeks foute
   inlogs op een rij staan wachten, of met zichzelf botsen en juist tijdens een aanval
   regels kwijtraken.

   WAT ER NIET IN HOORT: een teller die een slot dichtdoet. Twee gokken tegelijk moeten dan
   allebei tellen voordat er een derde binnenkomt, en dat kan alleen een eigen transactie
   (bewerkCollectie), zoals bij de code van de telefoon in ../routes/auth/herstelcode.js.

   Reken een tijdstip of naam vooraf uit, en lees de rijen BINNEN fn uit db.data: een object
   dat je van buiten meeneemt, hoort bij het verzoek dat niet doorging. */
'use strict';
const context = require('./verzoekcontext');
const { voer } = require('./achtergrondverzoek');
const { losVanVerzoek } = require('../lib/losvanverzoek');

function bijWeigering(fn) {
  const ctx = context.huidige();
  if (!ctx || !ctx.open) return false;
  (ctx.blijft || (ctx.blijft = [])).push(fn);
  return true;
}
function blijvend(fn) { bijWeigering(fn); return fn(); }
function aanHetEind(fn) {
  if (!context.haakVoorCommit(fn)) return fn();
  bijWeigering(fn);
  return undefined;
}
function werkStaat() { const ctx = context.huidige(); if (ctx && ctx.open) ctx.werkStaat = true; }
function nuVast(bewerkCollectie, vorm, keur, stap, mee) {
  const ctx = context.huidige();
  return ctx && ctx.open && bewerkCollectie
    ? bewerkCollectie(vorm, kast => { if (keur) keur(kast); }, { nuVast: true, stap, mee }) : undefined;
}

const klaag = e => console.error('[weigering] wat hierbij hoort is niet vastgelegd:', (e && e.message) || e);
let volgende = null, lopend = Promise.resolve();   // de beurt die nog moet beginnen, en die nu loopt

function neemOp(werk) {
  if (!volgende) {
    const beurt = volgende = { werk: [] };
    beurt.klaar = losVanVerzoek(() => lopend.then(async () => {
      volgende = null;
      try { await voer(async () => { for (const fn of beurt.werk) { try { await fn(); } catch (e) { klaag(e); } } }); }
      catch (e) {
        /* Blijft de beurt botsen met een andere server, dan hoort niemand met een ander mee te
           verdwijnen: ieder zijn eigen vastlegging. */
        if (!e || e.code !== 'PG_REQUEST_CONFLICT') throw e;
        for (const fn of beurt.werk) await voer(fn).catch(klaag);
      }
    }).catch(klaag));
    lopend = beurt.klaar;
  }
  volgende.werk.push(...werk);
  return volgende.klaar;
}

/* Door ./postgres-verzoeken.js, vlak voor het antwoord van een geweigerd verzoek. Wacht tot
   het vaststaat, en gooit nooit: de weigering zelf gaat altijd door. */
async function naWeigering(ctx) {
  const werk = ctx.blijft; ctx.blijft = null;
  if (werk) await neemOp(werk);
}

module.exports = { blijvend, bijWeigering, aanHetEind, werkStaat, nuVast, naWeigering };
